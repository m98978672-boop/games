package com.antiblock.app.vpn;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.VpnService;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import android.system.StructPollfd;
import android.util.Log;

import com.antiblock.app.EventLog;
import com.antiblock.app.R;
import com.antiblock.app.data.Prefs;
import com.antiblock.app.data.Store;
import com.antiblock.app.logic.MethodLogic;
import com.antiblock.app.logic.Tasks;
import com.antiblock.app.logic.TunnelLogic;
import com.antiblock.app.logic.TunRouter;
import com.antiblock.app.logic.VlessLogic;

import java.io.IOException;
import java.io.InterruptedIOException;
import java.net.InetAddress;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Встроенный VPN: обход «белых списков» без ключей и без сторонних клиентов.
 *
 * Приложение само скачивает списки узлов для белых сетей, проверяет их и
 * поднимает туннель: весь трафик телефона идёт через выбранный узел.
 * Если узел перестал отвечать — приложение молча переключается на следующий.
 *
 * Схема работы:
 *   1. Кандидаты: кэш и встроенный снимок списков, затем свежие списки из сети.
 *   2. Проверка: TLS → (WebSocket) → VLESS → HTTP-запрос через узел.
 *   3. TUN-интерфейс: пакеты приложений разбирает {@link TunRouter}.
 *   4. DNS: {@link TunnelDns} пересылает запросы через узел.
 *
 * Один запуск — один поток-владелец ({@link #owner}). Всё, что делает сессия
 * (читает TUN, пишет в него, меняет узел), сверяется с владельцем: если
 * пользователь быстро выключил и снова включил обход, старая сессия не должна
 * трогать туннель новой.
 */
public final class AntiblockVpnService extends VpnService {

    public static final String ACTION_START = "com.antiblock.app.vpn.START";
    public static final String ACTION_STOP = "com.antiblock.app.vpn.STOP";
    public static final String ACTION_SWITCH = "com.antiblock.app.vpn.SWITCH";

    public static final int PHASE_IDLE = 0;
    public static final int PHASE_SEARCH = 1;
    public static final int PHASE_CONNECTING = 2;
    public static final int PHASE_CONNECTED = 3;
    public static final int PHASE_FAILED = 4;

    /** Состояние туннеля для экрана. */
    public static final class State {
        public final int phase;
        public final String text;
        public final String node;
        public final long up;
        public final long down;
        public final int candidates;

        State(int phase, String text, String node, long up, long down, int candidates) {
            this.phase = phase;
            this.text = text;
            this.node = node;
            this.up = up;
            this.down = down;
            this.candidates = candidates;
        }
    }

    /** Слушатель состояния: вызывается в главном потоке. */
    public interface Listener {
        void onTunnelState(State state);
    }

    private static final String TAG = "AntiblockVpn";
    private static final String CHANNEL = "antiblock_vpn";
    private static final int NOTIFICATION = 4101;
    private static final String VPN_ADDRESS = "10.111.222.1";
    private static final String VPN_ADDRESS6 = "fd00:1111:2222::1";
    private static final String VPN_DNS = "10.111.222.2";
    private static final int MTU = 1280;
    /** Сколько неудачных соединений подряд считаем «узел умер». */
    private static final int FAILOVER = 4;
    /** Сколько кандидатов проверяем из кэша и из сети. */
    private static final int PROBE_CACHED = 10;
    private static final int PROBE_LIVE = 18;
    private static final int PROBE_THREADS = 6;
    private static final long PROBE_BUDGET_MS = 26_000L;
    /** Через сколько перепроверяем списки, если все узлы отказали. */
    private static final long REFRESH_MS = 60_000L;
    /** Как долго ждём пакет от системы, прежде чем проверить, не пора ли остановиться. */
    private static final int POLL_MS = 250;
    private static final String PROBE_HOST = "ya.ru";

    private static final Object LISTENERS_LOCK = new Object();
    private static final List<Listener> LISTENERS = new ArrayList<Listener>();
    private static volatile State state = new State(PHASE_IDLE, "VPN выключен", "", 0, 0, 0);
    private static volatile boolean running;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Object goodLock = new Object();
    private final Object tunLock = new Object();
    private volatile boolean stopping;
    private volatile boolean switchRequested;
    /** Поток текущей сессии. */
    private volatile Thread owner;
    private List<Good> good = new ArrayList<Good>();
    private int cursor;
    private volatile ParcelFileDescriptor tun;
    private volatile TunRouter router;
    private volatile TunnelDns dns;

    /** Текущее состояние. */
    public static State state() {
        return state;
    }

    /** Включён ли туннель (или включается). */
    public static boolean isRunning() {
        return running;
    }

    public static void addListener(Listener listener) {
        synchronized (LISTENERS_LOCK) {
            if (!LISTENERS.contains(listener)) LISTENERS.add(listener);
        }
        listener.onTunnelState(state);
    }

    public static void removeListener(Listener listener) {
        synchronized (LISTENERS_LOCK) {
            LISTENERS.remove(listener);
        }
    }

    private void publish(int phase, String text, String node, long up, long down, int candidates) {
        final State next = new State(phase, text, node, up, down, candidates);
        state = next;
        final List<Listener> snapshot;
        synchronized (LISTENERS_LOCK) {
            snapshot = new ArrayList<Listener>(LISTENERS);
        }
        if (snapshot.isEmpty()) return;
        main.post(new Runnable() {
            @Override
            public void run() {
                for (Listener listener : snapshot) {
                    try {
                        listener.onTunnelState(next);
                    } catch (RuntimeException e) {
                        Log.w(TAG, "слушатель состояния упал: " + e);
                    }
                }
            }
        });
    }

    // ─── Запуск и остановка ────────────────────────────────────────────────

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stop("VPN выключен");
            return START_NOT_STICKY;
        }
        if (running) {
            if (ACTION_SWITCH.equals(action)) switchRequested = true;
            return START_NOT_STICKY;
        }
        if (action != null && !ACTION_START.equals(action)) return START_NOT_STICKY;
        running = true;
        stopping = false;
        switchRequested = false;
        if (!foreground("Запускаю обход…")) return START_NOT_STICKY;
        publish(PHASE_SEARCH, "Ищу узлы для обхода…", "", 0, 0, 0);
        Thread worker = new Thread(new Runnable() {
            @Override
            public void run() {
                run();
            }
        }, "vpn-main");
        owner = worker;
        worker.start();
        return START_NOT_STICKY;
    }

    @Override
    public void onRevoke() {
        stop("VPN отключён системой");
        super.onRevoke();
    }

    @Override
    public void onDestroy() {
        stop("VPN выключен");
        super.onDestroy();
    }

    /** Выйти на передний план; false — система не дала, туннель не поднять. */
    private boolean foreground(String text) {
        try {
            startForeground(NOTIFICATION, notification(text));
            return true;
        } catch (RuntimeException e) {
            // Android 12+ не даёт запускать сервис из фона, Android 14 требует
            // тип сервиса и разрешение на него — без этого VPN работать не будет.
            Log.w(TAG, "tunnel start failed: " + e);
            EventLog.error("Встроенный VPN", "система не разрешила VPN-сервис: " + e);
            running = false;
            stopping = true;
            publish(PHASE_FAILED, "Система не разрешила VPN-сервис: " + e, "", 0, 0, 0);
            stopSelf();
            return false;
        }
    }

    private void stop(String why) {
        if (stopping) return;
        stopping = true;
        running = false;
        closeTunnel();
        try {
            stopForeground(true);
        } catch (RuntimeException e) {
            Log.w(TAG, "stopForeground: " + e);
        }
        publish(PHASE_IDLE, why, "", 0, 0, 0);
        stopSelf();
    }

    private void fail(String why) {
        Log.w(TAG, "tunnel failed: " + why);
        EventLog.error("Встроенный VPN", why);
        stopping = true;
        running = false;
        closeTunnel();
        try {
            stopForeground(true);
        } catch (RuntimeException e) {
            Log.w(TAG, "stopForeground: " + e);
        }
        publish(PHASE_FAILED, why, "", 0, 0, 0);
        stopSelf();
    }

    /**
     * Закрыть туннель. Пишущие потоки сверяются с {@link #tun} под
     * {@link #tunLock}, поэтому запись не может начаться после закрытия.
     */
    private void closeTunnel() {
        TunRouter r;
        TunnelDns d;
        ParcelFileDescriptor t;
        synchronized (tunLock) {
            r = router;
            router = null;
            d = dns;
            dns = null;
            t = tun;
            tun = null;
        }
        if (r != null) r.close();
        if (d != null) d.close();
        if (t != null) {
            try {
                t.close();
            } catch (IOException e) {
                Log.w(TAG, "закрытие TUN: " + e);
            }
        }
    }

    // ─── Основная работа ───────────────────────────────────────────────────

    private void run() {
        final Thread me = Thread.currentThread();
        Tasks.setSleeper(new Tasks.Sleeper() {
            @Override
            public void pause(long ms) {
                try {
                    Thread.sleep(ms);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
        });
        long op = EventLog.begin("Встроенный VPN");
        try {
            Store store = new Store(getApplicationContext());
            MethodLogic.Relay relay = Prefs.load(store).relay();
            final VlessDialer dialer = new VlessDialer(new VlessDialer.Protector() {
                @Override
                public boolean protect(Socket socket) {
                    return AntiblockVpnService.this.protect(socket);
                }
            });

            // 1. Узлы, которые уже есть на телефоне.
            NodePool.Result cached = NodePool.cached(store);
            List<Good> found = new ArrayList<Good>();
            if (!cached.targets.isEmpty()) {
                publish(PHASE_SEARCH, "Проверяю узлы (" + cached.targets.size() + ")…", "", 0, 0,
                        cached.targets.size());
                found = probe(cached.targets, PROBE_CACHED, dialer);
                if (found.isEmpty()) NodePool.markSeedBad(store);
            }
            // 2. Свежие списки из сети.
            if (found.isEmpty() && !stopping && owner == me) {
                publish(PHASE_SEARCH, "Скачиваю списки узлов для белых списков…", "", 0, 0, 0);
                NodePool.Result live = NodePool.fetch(store, relay);
                if (!live.targets.isEmpty()) {
                    publish(PHASE_SEARCH, "Проверяю узлы (" + live.targets.size() + ")…", "", 0, 0,
                            live.targets.size());
                    found = probe(live.targets, PROBE_LIVE, dialer);
                }
            }
            if (stopping || owner != me) {
                EventLog.end(op, EventLog.WARN, "остановлено до подключения");
                return;
            }
            if (found.isEmpty()) {
                fail("Не нашёл рабочий узел. Проверь интернет и попробуй ещё раз.");
                EventLog.end(op, EventLog.ERROR, "рабочего узла нет");
                return;
            }
            setGood(found);
            Good first = found.get(0);
            dialer.select(first.target.node, first.ip);
            publish(PHASE_CONNECTING, "Поднимаю туннель…", first.target.node.name, 0, 0, found.size());
            Log.i(TAG, "tunnel node " + first.target.node.name + " via " + first.target.source
                    + " in " + first.ms + " ms, candidates=" + found.size());

            // 3. TUN-интерфейс.
            final ParcelFileDescriptor descriptor = establish();
            if (descriptor == null) {
                fail("Не удалось создать туннель — попробуй ещё раз.");
                EventLog.end(op, EventLog.ERROR, "TUN не создан");
                return;
            }
            if (stopping || owner != me) {
                closeQuietly(descriptor);
                EventLog.end(op, EventLog.WARN, "остановлено до подключения");
                return;
            }
            synchronized (tunLock) {
                tun = descriptor;
            }
            TunRouter.Link link = new TunRouter.Link() {
                @Override
                public void send(byte[] packet, int length) {
                    // Не блокируемся надолго: запись в TUN может подождать, а
                    // остановка не должна зависеть от пишущего потока.
                    if (tun != descriptor) return;
                    try {
                        Os.write(descriptor.getFileDescriptor(), packet, 0, length);
                    } catch (ErrnoException e) {
                        Log.w(TAG, "запись в TUN: " + e);
                    } catch (InterruptedIOException e) {
                        Thread.currentThread().interrupt();
                    } catch (RuntimeException e) {
                        Log.w(TAG, "запись в TUN: " + e);
                    }
                }
            };
            TunnelDns tunnelDns = new TunnelDns(dialer, link, TunnelLogic.ipInt(VPN_DNS));
            TunRouter tunRouter = new TunRouter(link, dialer, tunnelDns, MTU);
            dns = tunnelDns;
            router = tunRouter;
            publish(PHASE_CONNECTED, "Обход включён", first.target.node.name, 0, 0, found.size());
            notify("Обход включён · " + first.target.node.name);
            EventLog.end(op, EventLog.INFO, "узел: " + first.target.node.name + " · " + first.ms + " мс");

            Thread supervisor = new Thread(new Runnable() {
                @Override
                public void run() {
                    supervise(me, dialer);
                }
            }, "vpn-supervisor");
            supervisor.setDaemon(true);
            supervisor.start();

            // 4. Пакеты от приложений. Ждём их через poll: закрытие TUN не
            // будит зависший read, а с poll мы проверяем флаг остановки.
            StructPollfd pfd = new StructPollfd();
            pfd.fd = descriptor.getFileDescriptor();
            pfd.events = (short) OsConstants.POLLIN;
            StructPollfd[] pfds = new StructPollfd[] { pfd };
            byte[] buffer = new byte[MTU + 256];
            while (!stopping && owner == me) {
                try {
                    pfd.revents = 0;
                    if (Os.poll(pfds, POLL_MS) <= 0) continue;
                } catch (ErrnoException e) {
                    if (stopping || owner != me) break;
                    Log.w(TAG, "ожидание пакета: " + e);
                    Tasks.pause(50);
                    continue;
                }
                if ((pfd.revents & OsConstants.POLLNVAL) != 0) break;
                if ((pfd.revents & (OsConstants.POLLIN | OsConstants.POLLERR | OsConstants.POLLHUP)) == 0) {
                    continue;
                }
                int n;
                synchronized (tunLock) {
                    if (stopping || owner != me || tun != descriptor) break;
                    try {
                        n = Os.read(descriptor.getFileDescriptor(), buffer, 0, buffer.length);
                    } catch (ErrnoException e) {
                        Log.w(TAG, "чтение TUN: " + e);
                        break;
                    } catch (InterruptedIOException e) {
                        continue;
                    }
                }
                if (n <= 0) continue;
                try {
                    tunRouter.handle(buffer, n);
                } catch (RuntimeException e) {
                    Log.w(TAG, "пакет не разобран: " + e);
                }
            }
            if (!stopping && owner == me) stop("Туннель закрыт");
            EventLog.end(op, EventLog.WARN, "туннель остановлен");
        } catch (Throwable t) {
            Log.e(TAG, "tunnel crashed: " + t, t);
            EventLog.end(op, EventLog.ERROR, "сбой: " + t);
            if (!stopping && owner == me) fail("Сбой встроенного VPN: " + t);
        }
    }

    /** Следит за узлом: уборка соединений, смена узла, счётчики. */
    private void supervise(Thread me, VlessDialer dialer) {
        long lastStats = 0;
        long lastRefresh = 0;
        while (!stopping && owner == me) {
            Tasks.pause(2000);
            if (stopping || owner != me) return;
            TunRouter r = router;
            if (r == null) return;
            long now = System.currentTimeMillis();
            try {
                r.sweep(now);
            } catch (RuntimeException e) {
                Log.w(TAG, "уборка: " + e);
            }
            if (now - lastStats > 4000) {
                lastStats = now;
                publish(state.phase, state.text, state.node, r.bytesUp(), r.bytesDown(), state.candidates);
            }
            boolean dead = dialer.failures() >= FAILOVER;
            if (!dead && !switchRequested) continue;
            switchRequested = false;
            int next = nextIndex();
            if (next < 0) {
                // Перебрали все узлы — обновляем списки, но не чаще раза в минуту.
                if (now - lastRefresh < REFRESH_MS) continue;
                lastRefresh = now;
                publish(PHASE_SEARCH, "Обновляю списки узлов…", state.node, r.bytesUp(), r.bytesDown(),
                        state.candidates);
                List<Good> fresh = refresh(dialer);
                if (fresh.isEmpty()) continue;
                setGood(fresh);
                next = 0;
            }
            Good g;
            synchronized (goodLock) {
                g = good.get(next);
            }
            dialer.select(g.target.node, g.ip);
            Log.i(TAG, "tunnel switch " + g.target.node.name + " via " + g.target.source);
            EventLog.info("Встроенный VPN", "смена узла: " + g.target.node.name);
            publish(PHASE_CONNECTED, "Обход включён", g.target.node.name, r.bytesUp(), r.bytesDown(),
                    state.candidates);
            notify("Обход включён · " + g.target.node.name);
        }
    }

    /** Следующий узел по кругу; -1 — список пройден целиком. */
    private int nextIndex() {
        synchronized (goodLock) {
            if (good.isEmpty()) return -1;
            if (cursor + 1 >= good.size()) return -1;
            cursor++;
            return cursor;
        }
    }

    private void setGood(List<Good> found) {
        synchronized (goodLock) {
            good = found;
            cursor = 0;
        }
    }

    /** Заново скачать списки и проверить узлы (туннель при этом остаётся включённым). */
    private List<Good> refresh(VlessDialer dialer) {
        try {
            Store store = new Store(getApplicationContext());
            NodePool.resetSeed(store);
            NodePool.Result live = NodePool.fetch(store, Prefs.load(store).relay());
            if (live.targets.isEmpty()) return new ArrayList<Good>();
            return probe(live.targets, PROBE_LIVE, dialer);
        } catch (RuntimeException e) {
            Log.w(TAG, "обновление списков: " + e);
            return new ArrayList<Good>();
        }
    }

    /** Проверить кандидатов параллельно; в ответе — рабочие, быстрые первыми. */
    private List<Good> probe(List<NodePool.Target> targets, int max, final VlessDialer dialer) {
        int count = Math.min(max, targets.size());
        if (count <= 0) return new ArrayList<Good>();
        final List<Good> out = Collections.synchronizedList(new ArrayList<Good>());
        Tasks.Latch latch = new Tasks.Latch(count);
        ExecutorService pool = Executors.newFixedThreadPool(Math.min(PROBE_THREADS, count));
        for (int i = 0; i < count; i++) {
            final NodePool.Target target = targets.get(i);
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        Good g = check(target, dialer);
                        if (g != null) out.add(g);
                    } catch (RuntimeException e) {
                        Log.w(TAG, "проверка узла: " + e);
                    } finally {
                        latch.done();
                    }
                }
            });
        }
        latch.await(PROBE_BUDGET_MS);
        pool.shutdownNow();
        List<Good> sorted = new ArrayList<Good>(out);
        Collections.sort(sorted);
        Log.i(TAG, "tunnel probe ok=" + sorted.size() + " of=" + count);
        return sorted;
    }

    /** Один кандидат: открыть поток через узел и получить ответ HTTP. */
    private Good check(NodePool.Target target, VlessDialer dialer) {
        VlessLogic.Node n = target.node;
        String ip = n.ip ? n.address : resolve(n.address);
        if (ip == null) return null;
        long started = System.currentTimeMillis();
        TunRouter.Pipe pipe = null;
        try {
            pipe = dialer.open(n, ip, PROBE_HOST, 80);
            byte[] request = TunnelLogic.utf8("GET / HTTP/1.1\r\nHost: " + PROBE_HOST
                    + "\r\nUser-Agent: Mozilla/5.0\r\nConnection: close\r\n\r\n");
            pipe.write(request, 0, request.length);
            byte[] buf = new byte[16];
            int got = pipe.read(buf);
            if (got < 4) return null;
            if (buf[0] != 'H' || buf[1] != 'T' || buf[2] != 'T' || buf[3] != 'P') return null;
            return new Good(target, ip, System.currentTimeMillis() - started);
        } catch (IOException e) {
            return null;
        } catch (RuntimeException e) {
            return null;
        } finally {
            if (pipe != null) pipe.close();
        }
    }

    private static String resolve(String host) {
        try {
            InetAddress[] all = InetAddress.getAllByName(host);
            return all.length > 0 ? all[0].getHostAddress() : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static void closeQuietly(ParcelFileDescriptor descriptor) {
        try {
            descriptor.close();
        } catch (IOException e) {
            // уже закрыт
        }
    }

    /** TUN-интерфейс: весь трафик IPv4 и IPv6, DNS — виртуальный адрес. */
    private ParcelFileDescriptor establish() {
        try {
            Builder builder = new Builder();
            builder.setMtu(MTU);
            builder.addAddress(VPN_ADDRESS, 32);
            builder.addRoute("0.0.0.0", 0);
            try {
                builder.addAddress(VPN_ADDRESS6, 128);
                builder.addRoute("::", 0);
            } catch (IllegalArgumentException e) {
                Log.w(TAG, "IPv6 в туннеле недоступен: " + e);
            }
            builder.addDnsServer(VPN_DNS);
            builder.setSession("Антиблок");
            try {
                // Само приложение ходит в сеть напрямую: списки узлов и обновления.
                builder.addDisallowedApplication(getPackageName());
            } catch (PackageManager.NameNotFoundException e) {
                Log.w(TAG, "исключение приложения из туннеля: " + e);
            }
            return builder.establish();
        } catch (IllegalStateException e) {
            Log.w(TAG, "establish: " + e);
            return null;
        } catch (SecurityException e) {
            Log.w(TAG, "establish: " + e);
            return null;
        }
    }

    // ─── Уведомление ───────────────────────────────────────────────────────

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Встроенный VPN",
                NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Состояние обхода белых списков");
        channel.setShowBadge(false);
        nm.createNotificationChannel(channel);
    }

    private Notification notification(String text) {
        Intent stop = new Intent(this, AntiblockVpnService.class).setAction(ACTION_STOP);
        PendingIntent pending = PendingIntent.getService(this, 1, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        builder.setContentTitle("Антиблок · обход белых списков")
                .setContentText(text)
                .setSmallIcon(R.drawable.ic_vpn)
                .setOngoing(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(pending)
                .addAction(new Notification.Action.Builder(null, "Выключить", pending).build());
        return builder.build();
    }

    private void notify(String text) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIFICATION, notification(text));
        } catch (RuntimeException e) {
            Log.w(TAG, "уведомление: " + e);
        }
    }

    /** Рабочий узел: кандидат, его IP и сколько миллисекунд заняла проверка. */
    private static final class Good implements Comparable<Good> {
        final NodePool.Target target;
        final String ip;
        final long ms;

        Good(NodePool.Target target, String ip, long ms) {
            this.target = target;
            this.ip = ip;
            this.ms = ms;
        }

        @Override
        public int compareTo(Good other) {
            return Long.compare(ms, other.ms);
        }
    }
}
