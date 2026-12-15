package com.antiblock.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.antiblock.app.data.Prefs;
import com.antiblock.app.data.Store;
import com.antiblock.app.logic.Catalog;
import com.antiblock.app.logic.DiagLogic;
import com.antiblock.app.logic.Fastest;
import com.antiblock.app.logic.InstanceLogic;
import com.antiblock.app.logic.LinkLogic;
import com.antiblock.app.logic.MethodLogic;
import com.antiblock.app.logic.OpenLogic;
import com.antiblock.app.logic.PlayerLogic;
import com.antiblock.app.logic.ProbeCache;
import com.antiblock.app.logic.SubsLogic;
import com.antiblock.app.logic.Tasks;
import com.antiblock.app.logic.VlessLogic;
import com.antiblock.app.logic.VpnLogic;
import com.antiblock.app.logic.WhiteListLogic;
import com.antiblock.app.model.LinkTarget;
import com.antiblock.app.model.Method;
import com.antiblock.app.model.Service;
import com.antiblock.app.net.Http;
import com.antiblock.app.util.Json;
import com.antiblock.app.util.Urls;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Движок приложения: сеть, кэш и запуск способов. Экраны только показывают
 * результат — вся работа идёт здесь, в фоновых потоках, а ответ приходит в
 * главный поток через {@link Done}.
 *
 * Никакого WebView: адреса открывает система (браузер или установленное
 * приложение), видео играет встроенный плеер.
 */
public final class Engine {

    private static final String TAG = "Antiblock";

    static {
        installSleeper();
    }

    /**
     * Пауза для ожиданий логики. Логика сама не спит (так её можно гонять
     * тестами без потоков), паузу ставит платформа. Самопроверка на время
     * подменяет её своей и снимает — поэтому после неё ставим заново.
     */
    public static void installSleeper() {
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
    }

    /** Ответ для экрана — всегда в главном потоке. */
    public interface Done<T> {
        void on(T value);
    }

    /** Зеркала страницы: имя и адрес. */
    public static final String[][] MIRRORS = {
            { "GitHub Pages — основной адрес", Catalog.SITE_ROOT + "antiblock/" },
            { "jsDelivr (CDN)", "https://cdn.jsdelivr.net/gh/m98978672-boop/games@main/antiblock/index.html" },
            { "jsDelivr через Fastly", "https://fastly.jsdelivr.net/gh/m98978672-boop/games@main/antiblock/index.html" },
            { "jsDelivr через Gcore", "https://gcore.jsdelivr.net/gh/m98978672-boop/games@main/antiblock/index.html" },
            { "Statically (CDN)", "https://cdn.statically.io/gh/m98978672-boop/games@main/antiblock/index.html" },
    };

    private static final String K_INSTANCES = "instances";
    private static final String K_PROXIES = "proxies";
    private static final String K_FASTEST = "fastest";
    private static final String K_CUSTOM = "custom";
    private static final String K_VPN = "vpn_import";
    private static final String K_PLAYER = "player_src";
    private static final long INSTANCES_TTL_MS = 12L * 3600L * 1000L;
    private static final long PROXIES_TTL_MS = 6L * 3600L * 1000L;
    /** Сколько миллисекунд ответ проверки VPN считается свежим. */
    private static final long VPN_TTL_MS = 15_000L;

    private final Activity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    /** Пул замеров и сетевых запросов логики. */
    private final ExecutorService io = Executors.newFixedThreadPool(6);
    /** Пользовательские задачи (открыть, проверить, диагностика): не занимают пул замеров. */
    private final ExecutorService work = Executors.newCachedThreadPool();
    private final Tasks.Pool pool = new Tasks.Pool() {
        @Override
        public void execute(Runnable task) {
            io.execute(task);
        }
    };

    public final Store store;
    public final Prefs prefs;
    public final ProbeCache cache = new ProbeCache();
    /** Прошлые победители по сервисам и ссылкам. */
    public final Map<String, Fastest> fastest =
            java.util.Collections.synchronizedMap(new LinkedHashMap<String, Fastest>());

    private final List<Service> custom = new ArrayList<Service>();
    private volatile String assetBase;
    private volatile InstanceLogic.Instances instances;
    private volatile List<MethodLogic.Proxy> autoProxies;
    private volatile SubsLogic.Channel bestChannel;
    private volatile int bestNodes;
    private volatile VpnState lastVpn;
    private volatile long vpnTs;
    private volatile boolean subsChecked;
    private boolean released;

    /** Слушатель обновления точек в списках (ставит экран). */
    private OpenLogic.TimedListener timedListener;

    public Engine(Activity activity) {
        this.activity = activity;
        store = new Store(activity);
        prefs = Prefs.load(store);
        loadFastest();
        loadCustom();
    }

    public void setTimedListener(OpenLogic.TimedListener listener) {
        timedListener = listener;
    }

    public void release() {
        released = true;
        io.shutdownNow();
        work.shutdownNow();
    }

    // ─── Фоновые задачи ────────────────────────────────────────────────────

    /** Выполнить работу в фоне и отдать результат в главный поток. */
    public <T> void submit(final Callable<T> job, final Done<T> done) {
        work.execute(new Runnable() {
            @Override
            public void run() {
                T value;
                try {
                    value = job.call();
                } catch (Exception e) {
                    Log.w(TAG, "задача упала: " + e, e);
                    EventLog.error("Движок", "задача упала: " + e);
                    value = null;
                }
                final T result = value;
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        if (!released && done != null) done.on(result);
                    }
                });
            }
        });
    }

    /** Выполнить в главном потоке (для Progress.stage из фона). */
    public void post(Runnable task) {
        main.post(new Runnable() {
            @Override
            public void run() {
                if (!released) task.run();
            }
        });
    }

    private static Json.Value parse(String text) {
        return text == null ? null : Json.parseOrNull(text);
    }

    private static String str(Json.Value v) {
        return v != null && v.isString() ? v.asString("") : "";
    }

    private static double num(Json.Value v) {
        return v != null && v.isNumber() ? v.asNumber(0.0) : 0.0;
    }

    // ─── Каталог и способы ─────────────────────────────────────────────────

    public List<Service> services() {
        List<Service> all = new ArrayList<Service>(Catalog.services());
        all.addAll(custom);
        return all;
    }

    public Service service(String id) {
        for (Service s : services()) {
            if (s.id.equals(id)) return s;
        }
        return null;
    }

    /** Способы сервиса: свои прокси, приложение, живые инстансы, ретранслятор. */
    public List<Method> methodsFor(Service svc) {
        InstanceLogic.Instances inst = instances;
        return MethodLogic.forService(svc, autoProxies,
                prefs.proxies,
                inst != null ? inst.inv : Catalog.INVIDIOUS_FALLBACK,
                inst != null ? inst.piped : Catalog.PIPED_FALLBACK,
                prefs.relay(), "android");
    }

    /** Окружение для разбора ссылок. */
    public LinkLogic.Env linkEnv() {
        LinkLogic.Env env = new LinkLogic.Env();
        InstanceLogic.Instances inst = instances;
        env.invidious = inst != null ? inst.inv : Catalog.INVIDIOUS_FALLBACK;
        env.piped = inst != null ? inst.piped : Catalog.PIPED_FALLBACK;
        MethodLogic.Relay relay = prefs.relay();
        env.relayEnabled = relay.enabled;
        env.relayBase = relay.base;
        env.relayKey = relay.key;
        return env;
    }

    public List<MethodLogic.Proxy> autoProxies() {
        return autoProxies != null ? autoProxies : MethodLogic.seedProxies();
    }

    public InstanceLogic.Instances instances() {
        return instances;
    }

    public int customCount() {
        return custom.size();
    }

    /** Добавить свой сервис. */
    public Service addCustom(String name, String icon, List<String> urls) {
        String id = "custom-" + Long.toString(System.currentTimeMillis(), 36);
        Service s = Service.custom(id, name, icon, urls);
        custom.add(s);
        saveCustom();
        return s;
    }

    public void removeCustom(String id) {
        for (int i = 0; i < custom.size(); i++) {
            if (custom.get(i).id.equals(id)) {
                custom.remove(i);
                break;
            }
        }
        saveCustom();
    }

    private void loadCustom() {
        Json.Value v = parse(store.read(K_CUSTOM));
        if (v == null || !v.isArray()) return;
        for (Json.Value item : v.items()) {
            if (item == null || !item.isObject()) continue;
            String name = str(item.get("name"));
            Json.Value urls = item.get("urls");
            if (name.isEmpty() || urls == null || !urls.isArray()) continue;
            List<String> list = new ArrayList<String>();
            for (Json.Value u : urls.items()) {
                String url = str(u);
                if (url.startsWith("http://") || url.startsWith("https://")) list.add(url);
            }
            if (list.isEmpty()) continue;
            custom.add(Service.custom(str(item.get("id")), name, str(item.get("icon")), list));
        }
    }

    private void saveCustom() {
        Json.Value arr = Json.array();
        for (Service s : custom) {
            Json.Value urls = Json.array();
            for (Method m : s.methods) urls.add(m.url);
            arr.add(Json.object().put("id", s.id).put("name", s.name).put("icon", s.icon).put("urls", urls));
        }
        store.write(K_CUSTOM, Json.stringify(arr));
    }

    private void loadFastest() {
        Json.Value v = parse(store.read(K_FASTEST));
        if (v == null || !v.isObject()) return;
        for (String key : v.keys()) {
            Json.Value f = v.get(key);
            if (f == null || !f.isObject()) continue;
            fastest.put(key, new Fastest(str(f.get("url")), str(f.get("label")), (long) num(f.get("ts"))));
        }
    }

    private void saveFastest() {
        Json.Value v = Json.object();
        synchronized (fastest) {
            for (String key : fastest.keySet()) {
                Fastest f = fastest.get(key);
                v.put(key, Json.object().put("url", f.url).put("label", f.label).put("ts", f.ts));
            }
        }
        store.write(K_FASTEST, Json.stringify(v));
    }

    // ─── Данные: инстансы и прокси ─────────────────────────────────────────

    /** Подгрузить списки инстансов и прокси (кэш → сеть → резерв). */
    public void ensureData(Done<Void> done) {
        final long op = EventLog.begin("Загрузка списков");
        submit(new Callable<Void>() {
            @Override
            public Void call() {
                loadProxies();
                loadInstances();
                return null;
            }
        }, new Done<Void>() {
            @Override
            public void on(Void value) {
                InstanceLogic.Instances inst = instances;
                if (inst == null) {
                    EventLog.end(op, EventLog.WARN, "списки не загрузились — встроенный резерв");
                } else {
                    EventLog.end(op, EventLog.INFO, "прокси: " + autoProxies().size()
                            + ", клиенты YouTube: " + inst.inv.size() + " + " + inst.piped.size());
                }
                if (done != null) done.on(value);
            }
        });
    }

    /** Скачать файл с сайта. База, которая ответила, запоминается и пробуется первой. */
    private String fetchAsset(String name, int timeoutMs) {
        String known = assetBase;
        if (known != null) {
            String body = Http.text(known + name, timeoutMs);
            if (body != null && body.length() > 2) return body;
        }
        for (String base : Catalog.SITE_BASES) {
            if (base.equals(known)) continue;
            String body = Http.text(base + name, timeoutMs);
            if (body != null && body.length() > 2) {
                assetBase = base;
                return body;
            }
        }
        // Сайт закрыт (блокировка или белый список) — последний шанс: ретранслятор.
        Http.Resp via = relayGet(Catalog.SITE_ROOT + "antiblock/" + name, 12_000, 4 * 1024 * 1024, "*/*");
        if (via != null && via.ok() && via.body != null && via.body.length() > 2) {
            Log.i(TAG, "asset via relay " + name);
            return via.body;
        }
        EventLog.error("Списки", "не скачался " + name + " ни с сайта, ни через ретранслятор");
        return null;
    }

    /** Скачать адрес через ретранслятор (если он включён). */
    private Http.Resp relayGet(String url, int timeoutMs, int maxBytes, String accept) {
        MethodLogic.Relay relay = prefs.relay();
        if (!relay.enabled || !isHttp(url)) return null;
        return Http.get(relay.wrap(url), timeoutMs, true, maxBytes, accept);
    }

    private void loadInstances() {
        if (instances != null) return;
        long now = System.currentTimeMillis();
        Json.Value cached = parse(store.read(K_INSTANCES));
        if (cached != null && cached.isObject() && now - (long) num(cached.get("ts")) < INSTANCES_TTL_MS
                && now >= (long) num(cached.get("ts"))) {
            List<String> inv = InstanceLogic.normList(cached.get("inv"));
            List<String> piped = InstanceLogic.normList(cached.get("piped"));
            if (!inv.isEmpty() || !piped.isEmpty()) {
                List<String> apis = InstanceLogic.normList(cached.get("apis"));
                instances = new InstanceLogic.Instances(inv, piped,
                        apis.isEmpty() ? Catalog.PIPED_API_FALLBACK : apis,
                        InstanceLogic.normCaps(cached), "cache");
                return;
            }
        }
        List<String> inv = new ArrayList<String>();
        List<String> piped = new ArrayList<String>();
        List<String> apis = new ArrayList<String>();
        Map<String, InstanceLogic.Caps> caps = new LinkedHashMap<String, InstanceLogic.Caps>();
        String src = "";
        Json.Value file = parse(fetchAsset("instances.json", 8000));
        if (file != null && file.isObject()) {
            inv = InstanceLogic.normList(file.get("invidious"));
            piped = InstanceLogic.normList(file.get("piped"));
            apis = InstanceLogic.normList(file.get("pipedApis"));
            if (apis.isEmpty()) apis = InstanceLogic.normList(file.get("pipedApi"));
            caps = InstanceLogic.normCaps(file);
        }
        if (!inv.isEmpty() || !piped.isEmpty()) {
            src = "ci";
        } else {
            Json.Value api = parse(Http.text(Catalog.INVIDIOUS_API, 8000));
            if (api != null) {
                inv = InstanceLogic.fromInvidiousApi(api);
                if (!inv.isEmpty()) src = "api";
            }
        }
        if (inv.isEmpty()) inv = new ArrayList<String>(Catalog.INVIDIOUS_FALLBACK);
        if (piped.isEmpty()) piped = new ArrayList<String>(Catalog.PIPED_FALLBACK);
        if (apis.isEmpty()) apis = new ArrayList<String>(Catalog.PIPED_API_FALLBACK);
        instances = new InstanceLogic.Instances(inv, piped, apis, caps, src);
        if (!src.isEmpty()) {
            // Резерв в кэш не пишем: при следующем запуске снова попробуем живые источники.
            Json.Value v = Json.object().put("inv", toJson(inv)).put("piped", toJson(piped))
                    .put("apis", toJson(apis)).put("ts", now);
            Json.Value c = Json.object();
            for (String key : caps.keySet()) {
                InstanceLogic.Caps cap = caps.get(key);
                c.put(key, Json.object().put("p", cap.p).put("h", cap.h));
            }
            v.put("caps", c);
            store.write(K_INSTANCES, Json.stringify(v));
        }
    }

    private static Json.Value toJson(List<String> list) {
        Json.Value arr = Json.array();
        for (String s : list) arr.add(s);
        return arr;
    }

    private void loadProxies() {
        if (autoProxies != null) return;
        long now = System.currentTimeMillis();
        Json.Value cached = parse(store.read(K_PROXIES));
        List<MethodLogic.Proxy> old = cached != null && cached.isObject()
                ? MethodLogic.normProxies(cached.get("proxies")) : new ArrayList<MethodLogic.Proxy>();
        long ts = cached != null && cached.isObject() ? (long) num(cached.get("ts")) : 0L;
        if (!old.isEmpty() && now >= ts && now - ts < PROXIES_TTL_MS) {
            autoProxies = old;
            return;
        }
        Json.Value file = parse(fetchAsset("proxies.json", 8000));
        List<MethodLogic.Proxy> fresh = MethodLogic.normProxies(file);
        if (!fresh.isEmpty()) {
            autoProxies = fresh;
            Json.Value arr = Json.array();
            for (MethodLogic.Proxy p : fresh) {
                arr.add(Json.object().put("server", p.server).put("port", p.port).put("secret", p.secret)
                        .put("type", p.type).put("ms", p.ms).put("src", p.src));
            }
            store.write(K_PROXIES, Json.stringify(Json.object().put("ts", now).put("proxies", arr)));
            return;
        }
        // Файл недоступен или пуст: старый кэш лучше встроенного резерва, но пустой кэш — хуже.
        autoProxies = !old.isEmpty() ? old : MethodLogic.seedProxies();
    }

    /** Сводка автопроверок из CI (status.json) — для строки системного статуса. */
    public void fetchStatus(Done<Json.Value> done) {
        submit(new Callable<Json.Value>() {
            @Override
            public Json.Value call() {
                return parse(fetchAsset("status.json", 6000));
            }
        }, done);
    }

    // ─── Проверка и открытие ───────────────────────────────────────────────

    /** Замер одного способа. */
    public final OpenLogic.Prober prober = new OpenLogic.Prober() {
        @Override
        public OpenLogic.Timed probe(Method method) {
            long started = System.nanoTime();
            boolean ok = Http.probe(method.probeTarget(), prefs.timeoutMs());
            long ms = (System.nanoTime() - started) / 1_000_000L;
            return new OpenLogic.Timed(method, ok, ok ? ms : -1L);
        }
    };

    /** Запуск установленного приложения по схеме. */
    public final OpenLogic.Launcher launcher = new OpenLogic.Launcher() {
        @Override
        public boolean launch(final List<String> schemes) {
            for (final String scheme : schemes) {
                final Tasks.Pending<Boolean> pending = new Tasks.Pending<Boolean>();
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        pending.set(openUri(scheme, true));
                    }
                });
                if (Boolean.TRUE.equals(pending.await(8000L))) return true;
            }
            return false;
        }
    };

    private OpenLogic.Ctx ctx(String key, List<Method> methods, List<String> schemes, OpenLogic.Progress progress) {
        OpenLogic.Ctx c = new OpenLogic.Ctx();
        c.key = key;
        c.methods = methods;
        c.schemes = schemes;
        c.appFirst = prefs.appFirst;
        c.fastest = fastest;
        c.cache = cache;
        c.prober = prober;
        c.pool = pool;
        c.launcher = launcher;
        c.progress = progress;
        c.onTimed = new OpenLogic.TimedListener() {
            @Override
            public void onTimed(final List<OpenLogic.Timed> timed) {
                final OpenLogic.TimedListener listener = timedListener;
                if (listener == null) return;
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        if (!released) listener.onTimed(timed);
                    }
                });
            }
        };
        return c;
    }

    /** Открыть сервис: приложение → быстрый путь → гонка. */
    public void openService(final Service svc, final OpenLogic.Progress progress, Done<OpenLogic.Outcome> done) {
        final long op = EventLog.begin("Открываю «" + svc.name + "»");
        submit(new Callable<OpenLogic.Outcome>() {
            @Override
            public OpenLogic.Outcome call() {
                loadProxies();
                loadInstances();
                OpenLogic.Outcome outcome = OpenLogic.autoOpen(ctx(svc.id, methodsFor(svc), svc.schemes("android"), progress));
                saveFastest();
                return outcome;
            }
        }, new Done<OpenLogic.Outcome>() {
            @Override
            public void on(OpenLogic.Outcome outcome) {
                noteOutcome(op, outcome);
                if (done != null) done.on(outcome);
            }
        });
    }

    /** Что получилось из ссылки. */
    public static final class LinkResult {
        public final LinkTarget target;
        public final LinkLogic.Built built;
        public final OpenLogic.Outcome outcome;

        LinkResult(LinkTarget target, LinkLogic.Built built, OpenLogic.Outcome outcome) {
            this.target = target;
            this.built = built;
            this.outcome = outcome;
        }
    }

    /** Разобранная ссылка и её способы. */
    public static final class Prepared {
        public final LinkTarget target;
        public final LinkLogic.Built built;

        Prepared(LinkTarget target, LinkLogic.Built built) {
            this.target = target;
            this.built = built;
        }
    }

    /** Разобрать ввод и собрать способы (в фоне: может понадобиться сеть). */
    public void prepareLink(final String raw, Done<Prepared> done) {
        final long op = EventLog.begin("Разбор ссылки");
        submit(new Callable<Prepared>() {
            @Override
            public Prepared call() {
                loadProxies();
                loadInstances();
                LinkTarget target = LinkLogic.parse(raw);
                LinkLogic.Built built = target.ok ? LinkLogic.build(target, linkEnv(), "android")
                        : new LinkLogic.Built();
                return new Prepared(target, built);
            }
        }, new Done<Prepared>() {
            @Override
            public void on(Prepared prepared) {
                if (prepared == null || !prepared.target.ok) {
                    EventLog.end(op, EventLog.WARN, "ссылка не распознана");
                } else {
                    EventLog.end(op, EventLog.INFO, "распознано: " + prepared.target.label
                            + ", способов: " + prepared.built.methods.size());
                }
                if (done != null) done.on(prepared);
            }
        });
    }

    /** Открыть разобранную ссылку. */
    public void openLink(final LinkTarget target, final OpenLogic.Progress progress, Done<LinkResult> done) {
        final long op = EventLog.begin("Открываю ссылку");
        submit(new Callable<LinkResult>() {
            @Override
            public LinkResult call() {
                loadProxies();
                loadInstances();
                LinkLogic.Built built = LinkLogic.build(target, linkEnv(), "android");
                OpenLogic.Outcome outcome = OpenLogic.autoOpen(ctx("link:" + target.url, built.methods, built.schemes, progress));
                saveFastest();
                return new LinkResult(target, built, outcome);
            }
        }, new Done<LinkResult>() {
            @Override
            public void on(LinkResult result) {
                noteOutcome(op, result == null ? null : result.outcome);
                if (done != null) done.on(result);
            }
        });
    }

    /** Проверить все способы всех сервисов; возвращает, сколько ответило. */
    public void checkAll(Done<int[]> done) {
        final long op = EventLog.begin("Проверка способов");
        submit(new Callable<int[]>() {
            @Override
            public int[] call() {
                loadProxies();
                loadInstances();
                final int[] count = new int[2];
                for (Service svc : services()) {
                    List<Method> probeables = new ArrayList<Method>();
                    for (Method m : methodsFor(svc)) {
                        if (!m.noProbe) probeables.add(m);
                    }
                    if (probeables.isEmpty()) continue;
                    final OpenLogic.Race race = OpenLogic.start(probeables, prober, pool);
                    race.await(30_000L);
                    List<OpenLogic.Timed> timed = race.all();
                    final long now = System.currentTimeMillis();
                    for (OpenLogic.Timed t : timed) {
                        if (t != null) cache.put(t.m.probeTarget(), t.ok, now);
                    }
                    for (OpenLogic.Timed t : timed) {
                        count[1]++;
                        if (t != null && t.ok) count[0]++;
                    }
                    final OpenLogic.TimedListener listener = timedListener;
                    if (listener != null) {
                        final List<OpenLogic.Timed> result = timed;
                        main.post(new Runnable() {
                            @Override
                            public void run() {
                                if (!released) listener.onTimed(result);
                            }
                        });
                    }
                }
                saveFastest();
                return count;
            }
        }, new Done<int[]>() {
            @Override
            public void on(int[] count) {
                if (count == null) {
                    EventLog.end(op, EventLog.ERROR, "не удалось проверить");
                } else if (count[0] == 0) {
                    EventLog.end(op, EventLog.WARN, "ни один способ не ответил (проверяли " + count[1] + ")");
                } else {
                    EventLog.end(op, EventLog.INFO, "отвечают " + count[0] + " из " + count[1]);
                }
                if (done != null) done.on(count);
            }
        });
    }

    // ─── Открытие адресов системой ─────────────────────────────────────────

    /** Открыть адрес в браузере или приложении. quiet — без сообщений. */
    public boolean openUri(String url, boolean quiet) {
        if (url == null || url.trim().isEmpty()) return false;
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url.trim()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (prefs.chooser && isHttp(url)) {
            intent = Intent.createChooser(intent, "Чем открыть?");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        try {
            activity.startActivity(intent);
            Log.i(TAG, "open external ok " + schemeOf(url));
            EventLog.launch("Открытие", "открыто: " + brief(url));
            return true;
        } catch (ActivityNotFoundException e) {
            Log.i(TAG, "open external failed " + schemeOf(url) + ": no app");
            EventLog.error("Открытие", "нет приложения для " + brief(url));
            if (!quiet) toast("На устройстве нет приложения для этой ссылки");
            return false;
        } catch (Exception e) {
            Log.w(TAG, "open external failed " + schemeOf(url) + ": " + e);
            EventLog.error("Открытие", "не удалось открыть " + brief(url) + ": " + e);
            if (!quiet) toast("Не удалось открыть ссылку");
            return false;
        }
    }

    /** Открыть веб-адрес в браузере. */
    public boolean openWeb(String url) {
        return isHttp(url) && openUri(url, false);
    }

    private static boolean isHttp(String url) {
        return url != null && (url.startsWith("https://") || url.startsWith("http://"));
    }

    private static String schemeOf(String url) {
        int i = url.indexOf(':');
        return i > 0 ? url.substring(0, i) : "link";
    }

    /** Установлено ли приложение (нужна видимость пакета в манифесте). */
    public boolean installed(String pkg) {
        try {
            return activity.getPackageManager().getLaunchIntentForPackage(pkg) != null;
        } catch (Exception e) {
            return false;
        }
    }

    /** Запустить приложение по имени пакета. */
    public boolean launchPackage(String pkg) {
        try {
            Intent intent = activity.getPackageManager().getLaunchIntentForPackage(pkg);
            if (intent == null) return false;
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
            EventLog.launch("Запуск", "запущено приложение " + pkg);
            return true;
        } catch (Exception e) {
            EventLog.warn("Запуск", "не удалось запустить " + pkg);
            return false;
        }
    }

    /** Поделиться страницей «Антиблока». */
    public void share() {
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_TEXT, "Антиблок — обход блокировок YouTube, Telegram: " + Catalog.SITE_ROOT + "antiblock/");
        try {
            activity.startActivity(Intent.createChooser(intent, "Сохранить страницу"));
        } catch (Exception e) {
            toast("Не удалось открыть меню «Поделиться»");
        }
    }

    public void toast(String text) {
        android.widget.Toast.makeText(activity, text, android.widget.Toast.LENGTH_SHORT).show();
    }

    public boolean isOnline() {
        try {
            ConnectivityManager cm = (ConnectivityManager) activity.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            NetworkInfo info = cm.getActiveNetworkInfo();
            return info != null && info.isConnected();
        } catch (Exception e) {
            return true;
        }
    }

    // ─── VPN ───────────────────────────────────────────────────────────────

    /** Что сейчас с VPN на устройстве. */
    public static final class VpnState {
        /** Включён ли системный VPN-туннель. */
        public final boolean tunnel;
        /** Сколько контрольных адресов отвечает (без VPN они обычно закрыты). */
        public final int controlOk;
        public final int controlTotal;
        /** Установленный VPN-клиент; null — нет. */
        public final VpnLogic.Client client;
        /** Отвечает ли ретранслятор (проверяется, только если каналы подписки молчат). */
        public final boolean relayOk;

        VpnState(boolean tunnel, int controlOk, int controlTotal, VpnLogic.Client client, boolean relayOk) {
            this.tunnel = tunnel;
            this.controlOk = controlOk;
            this.controlTotal = controlTotal;
            this.client = client;
            this.relayOk = relayOk;
        }

        /** Что делать дальше: см. VpnLogic.VPN_*. */
        public int decision() {
            return VpnLogic.decide(tunnel, controlOk, client != null);
        }
    }

    /** Последний ответ проверки VPN; null — ещё не проверяли. */
    public VpnState lastVpn() {
        return lastVpn;
    }

    /** Работает ли VPN по последней проверке. */
    public boolean vpnWorks() {
        VpnState vpn = lastVpn;
        return vpn != null && vpn.decision() == VpnLogic.VPN_WORKS;
    }

    /**
     * Проверить, включён ли VPN и идёт ли через него интернет. force — не
     * брать недавний ответ из кэша (после возврата из клиента).
     */
    public void checkVpn(final boolean force, Done<VpnState> done) {
        final VpnState cached = lastVpn;
        if (!force && cached != null && System.currentTimeMillis() - vpnTs < VPN_TTL_MS) {
            if (done != null) done.on(cached);
            return;
        }
        final long op = EventLog.begin("Проверка VPN");
        submit(new Callable<VpnState>() {
            @Override
            public VpnState call() {
                boolean tunnel = tunnelUp();
                final List<WhiteListLogic.Host> hosts = WhiteListLogic.HOSTS;
                final boolean[] ok = new boolean[hosts.size()];
                Tasks.Latch latch = new Tasks.Latch(hosts.size());
                for (int i = 0; i < hosts.size(); i++) {
                    final int index = i;
                    pool.execute(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                ok[index] = hosts.get(index).group == WhiteListLogic.GROUP_CONTROL
                                        && Http.probe(hosts.get(index).url, 4000);
                            } catch (Exception e) {
                                ok[index] = false;
                            } finally {
                                latch.done();
                            }
                        }
                    });
                }
                latch.await(10_000L);
                int controlOk = 0;
                int controlTotal = 0;
                for (int i = 0; i < hosts.size(); i++) {
                    if (hosts.get(i).group != WhiteListLogic.GROUP_CONTROL) continue;
                    controlTotal++;
                    if (ok[i]) controlOk++;
                }
                // Каналы подписки молчат — тогда важно, отвечает ли ретранслятор:
                // через него клиент и скачает подписку.
                boolean relayOk = false;
                if (bestChannel == null) {
                    MethodLogic.Relay relay = prefs.relay();
                    relayOk = relay.enabled && Http.probe(relay.base, 5000);
                }
                return new VpnState(tunnel, controlOk, controlTotal, vpnClient(), relayOk);
            }
        }, new Done<VpnState>() {
            @Override
            public void on(VpnState state) {
                if (state != null) {
                    lastVpn = state;
                    vpnTs = System.currentTimeMillis();
                }
                if (state == null) {
                    EventLog.end(op, EventLog.ERROR, "не удалось проверить");
                } else {
                    int decision = state.decision();
                    EventLog.end(op, decision == VpnLogic.VPN_WORKS ? EventLog.INFO : EventLog.WARN,
                            VpnLogic.state(decision, state.client));
                }
                if (done != null) done.on(state);
            }
        });
    }

    /** Включён ли на устройстве VPN-туннель (любой клиент, не только наш). */
    private boolean tunnelUp() {
        try {
            ConnectivityManager cm = (ConnectivityManager) activity.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network network = cm.getActiveNetwork();
            NetworkCapabilities caps = network == null ? null : cm.getNetworkCapabilities(network);
            return caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
        } catch (Exception e) {
            return false;
        }
    }

    /** Какой VPN-клиент установлен: тот, которым пользовались, или первый по списку. */
    public VpnLogic.Client vpnClient() {
        List<String> installed = new ArrayList<String>();
        for (VpnLogic.Client client : VpnLogic.CLIENTS) {
            for (String pkg : client.packages) {
                if (installed(pkg)) installed.add(pkg);
            }
        }
        return VpnLogic.pick(prefs.vpnClient, installed);
    }

    /** Установлен ли такой клиент. */
    public boolean installed(VpnLogic.Client client) {
        if (client == null) return false;
        for (String pkg : client.packages) {
            if (installed(pkg)) return true;
        }
        return false;
    }

    /** Запустить клиент; false — он не установлен или не открылся. */
    public boolean launchClient(VpnLogic.Client client) {
        if (client == null) return false;
        for (String pkg : client.packages) {
            if (installed(pkg) && launchPackage(pkg)) return true;
        }
        return false;
    }

    /**
     * Адрес подписки для клиента. restricted — сеть с «белым списком»: берём
     * список, отобранный под неё. Если каналы подписки молчат, а ретранслятор
     * отвечает — отдаём адрес через ретранслятор.
     */
    public String vpnSubUrl(boolean restricted, boolean relayOk) {
        String direct = SubsLogic.subUrl(subChannel(), restricted ? SubsLogic.PROBE_FILE : SubsLogic.DEFAULT_PATH);
        if (bestChannel != null || !relayOk) return direct;
        MethodLogic.Relay relay = prefs.relay();
        return relay.enabled ? relay.wrap(direct) : direct;
    }

    /**
     * true, если подписку ещё не добавляли в этот клиент: запоминает адрес и
     * разрешает добавить. Повторный запуск просто откроет клиент.
     */
    public boolean firstImport(VpnLogic.Client client, String url) {
        String key = client.id + "|" + url;
        if (key.equals(store.read(K_VPN))) return false;
        store.write(K_VPN, key);
        return true;
    }

    /** Забыть, что подписку добавляли: следующая кнопка снова её отправит. */
    public void forgetImport() {
        store.write(K_VPN, "");
    }

    // ─── Подписки ──────────────────────────────────────────────────────────

    /** Канал подписки, который отвечает (или основной, если проверки ещё не было). */
    public SubsLogic.Channel subChannel() {
        return bestChannel != null ? bestChannel : SubsLogic.JSDELIVR;
    }

    public int subNodes() {
        return bestNodes;
    }

    /** Проверяли ли уже каналы подписки. */
    public boolean subsKnown() {
        return subsChecked;
    }

    /** Что известно о каналах подписки. */
    public static final class SubsState {
        public final SubsLogic.Channel best;
        public final int nodes;
        public final List<SubsLogic.Channel> alive;

        SubsState(SubsLogic.Channel best, int nodes, List<SubsLogic.Channel> alive) {
            this.best = best;
            this.nodes = nodes;
            this.alive = alive;
        }
    }

    public void checkSubs(Done<SubsState> done) {
        final long op = EventLog.begin("Проверка подписок");
        submit(new Callable<SubsState>() {
            @Override
            public SubsState call() {
                final List<SubsLogic.Channel> channels = SubsLogic.CHANNELS;
                final int[] counts = new int[channels.size()];
                Tasks.Latch latch = new Tasks.Latch(channels.size());
                for (int i = 0; i < channels.size(); i++) {
                    final int index = i;
                    pool.execute(new Runnable() {
                        @Override
                        public void run() {
                            String body = Http.text(channels.get(index).base + SubsLogic.PROBE_FILE, 8000);
                            counts[index] = body == null ? 0 : SubsLogic.countNodes(body);
                            latch.done();
                        }
                    });
                }
                latch.await(10_000L);
                List<SubsLogic.Channel> alive = new ArrayList<SubsLogic.Channel>();
                List<Integer> nodes = new ArrayList<Integer>();
                for (int i = 0; i < channels.size(); i++) {
                    if (counts[i] > 0) {
                        alive.add(channels.get(i));
                        nodes.add(Integer.valueOf(counts[i]));
                    }
                }
                SubsLogic.Channel best = SubsLogic.pick(alive, nodes);
                int count = 0;
                for (int i = 0; i < channels.size(); i++) {
                    if (channels.get(i) == best) count = counts[i];
                }
                bestChannel = best;
                bestNodes = count;
                return new SubsState(best, count, alive);
            }
        }, new Done<SubsState>() {
            @Override
            public void on(SubsState state) {
                subsChecked = true;
                if (state == null || state.best == null) {
                    EventLog.end(op, EventLog.WARN, "каналы подписки не ответили");
                } else {
                    EventLog.end(op, EventLog.INFO, "канал: " + state.best.name + ", узлов: " + state.nodes);
                }
                if (done != null) done.on(state);
            }
        });
    }

    // ─── Диагностика ───────────────────────────────────────────────────────

    /** Итог диагностики. */
    public static final class Diag {
        public final DiagLogic.Report report;
        public final int directOk;
        public final int directTotal;
        public final int dohOk;
        public final Boolean relayOk;

        Diag(DiagLogic.Report report, int directOk, int directTotal, int dohOk, Boolean relayOk) {
            this.report = report;
            this.directOk = directOk;
            this.directTotal = directTotal;
            this.dohOk = dohOk;
            this.relayOk = relayOk;
        }
    }

    public void runDiagnostics(Done<Diag> done) {
        final long op = EventLog.begin("Диагностика сети");
        submit(new Callable<Diag>() {
            @Override
            public Diag call() {
                DiagLogic.Report report = new DiagLogic.Report();
                boolean online = isOnline();
                report.netLine = "сеть: " + (online ? "есть" : "НЕТ (offline)");

                // 1) Прямые запросы к ключевым адресам.
                final String[][] targets = Catalog.DIRECT_TARGETS;
                final boolean[] direct = new boolean[targets.length];
                final Tasks.Latch latch1 = new Tasks.Latch(targets.length);
                for (int i = 0; i < targets.length; i++) {
                    final int index = i;
                    pool.execute(new Runnable() {
                        @Override
                        public void run() {
                            direct[index] = Http.probe(targets[index][1], 6000);
                            latch1.done();
                        }
                    });
                }
                latch1.await(10_000L);
                int directOk = 0;
                for (int i = 0; i < targets.length; i++) {
                    report.lines.add(DiagLogic.direct(targets[i][0], direct[i]));
                    if (direct[i]) directOk++;
                }

                // 2) Ретранслятор — доступен ли крайний слой.
                Boolean relayOk = null;
                MethodLogic.Relay relay = prefs.relay();
                if (relay.enabled) {
                    relayOk = Boolean.valueOf(Http.probe(relay.base, 6000));
                    report.lines.add(DiagLogic.relay(relayOk.booleanValue()));
                }

                // 2б) Скорость CDN YouTube — детектор планового замедления.
                final long[] times = new long[3];
                final Tasks.Latch latch2 = new Tasks.Latch(3);
                for (int i = 0; i < 3; i++) {
                    final int index = i;
                    pool.execute(new Runnable() {
                        @Override
                        public void run() {
                            Http.Resp resp = Http.get(Catalog.YT_IMG_PROBE + "?ab=" + System.nanoTime(), 6000, true, 1 << 20);
                            times[index] = resp != null ? resp.ms : -1L;
                            latch2.done();
                        }
                    });
                }
                latch2.await(10_000L);
                List<Long> samples = new ArrayList<Long>();
                for (long t : times) {
                    if (t >= 0L) samples.add(Long.valueOf(t));
                }
                report.lines.add(DiagLogic.ytSpeed(samples, 3));

                // 3) Шифрованный DNS (DoH) — в том числе напрямую по IP.
                final String[][] providers = Catalog.DOH_PROVIDERS;
                final String[] ips = new String[providers.length];
                final Tasks.Latch latch3 = new Tasks.Latch(providers.length);
                for (int i = 0; i < providers.length; i++) {
                    final int index = i;
                    pool.execute(new Runnable() {
                        @Override
                        public void run() {
                            String domain = Catalog.DOH_TEST_DOMAINS.get(0);
                            String url = providers[index][1] + ("1".equals(providers[index][2]) ? "&" : "?")
                                    + "name=" + domain + "&type=A";
                            Http.Resp resp = Http.get(url, 6000, true, 64 * 1024, "application/dns-json");
                            if (resp != null && resp.body != null) {
                                ips[index] = DiagLogic.dohAnswer(Json.parseOrNull(resp.body));
                            }
                            latch3.done();
                        }
                    });
                }
                latch3.await(10_000L);
                List<String> working = new ArrayList<String>();
                String example = null;
                for (int i = 0; i < providers.length; i++) {
                    if (ips[i] != null) {
                        working.add(providers[i][0]);
                        if (example == null) example = ips[i];
                    }
                }
                report.lines.add(DiagLogic.doh(working));
                if (example != null) report.lines.add(DiagLogic.dohExample(Catalog.DOH_TEST_DOMAINS.get(0), example));

                // 4) Настоящий VPN.
                report.lines.add(DiagLogic.vpn(tunnelUp()));

                DiagLogic.verdict(report, online, directOk > 0, !working.isEmpty(), relayOk);
                return new Diag(report, directOk, targets.length, working.size(), relayOk);
            }
        }, new Done<Diag>() {
            @Override
            public void on(Diag diag) {
                if (diag == null) {
                    EventLog.end(op, EventLog.ERROR, "диагностика не завершилась");
                } else {
                    EventLog.end(op, EventLog.INFO, "прямые адреса: " + diag.directOk + " из " + diag.directTotal
                            + ", DoH: " + diag.dohOk + ". " + diag.report.verdict);
                }
                if (done != null) done.on(diag);
            }
        });
    }

    // ─── Зеркала ───────────────────────────────────────────────────────────

    /** Проверить зеркала страницы; массив: 1 — отвечает, 0 — нет. */
    public void checkMirrors(Done<int[]> done) {
        final long op = EventLog.begin("Проверка зеркал");
        submit(new Callable<int[]>() {
            @Override
            public int[] call() {
                final int[] result = new int[MIRRORS.length];
                Tasks.Latch latch = new Tasks.Latch(MIRRORS.length);
                for (int i = 0; i < MIRRORS.length; i++) {
                    final int index = i;
                    pool.execute(new Runnable() {
                        @Override
                        public void run() {
                            result[index] = Http.probe(MIRRORS[index][1], 6000) ? 1 : 0;
                            latch.done();
                        }
                    });
                }
                latch.await(10_000L);
                return result;
            }
        }, new Done<int[]>() {
            @Override
            public void on(int[] result) {
                int ok = 0;
                if (result != null) {
                    for (int v : result) {
                        if (v == 1) ok++;
                    }
                }
                if (result == null) EventLog.end(op, EventLog.WARN, "не удалось проверить");
                else EventLog.end(op, ok > 0 ? EventLog.INFO : EventLog.WARN,
                        "отвечают " + ok + " из " + result.length);
                if (done != null) done.on(result);
            }
        });
    }

    // ─── Встроенный плеер ──────────────────────────────────────────────────

    private final PlayerLogic.Fetcher fetcher = new PlayerLogic.Fetcher() {
        @Override
        public String get(String url, int timeoutMs) {
            Http.Resp resp = Http.get(url, timeoutMs, true, 4 * 1024 * 1024, "application/json");
            if (resp != null && resp.ok()) return resp.body;
            String how = resp == null ? "no answer" : "http " + resp.code;
            // Напрямую клиент не ответил (блокировка или белый список) — пробуем ретранслятор.
            Http.Resp via = relayGet(url, 12_000, 4 * 1024 * 1024, "application/json");
            if (via != null && via.ok() && via.body != null && via.body.length() > 1) {
                Log.i(TAG, "player fetch via relay " + hostOf(url));
                return via.body;
            }
            // По журналу видно, почему клиент не отдал потоки: не ответил или ответил ошибкой.
            Log.i(TAG, "player fetch " + how + " " + hostOf(url));
            EventLog.warn("Плеер", "клиент не ответил: " + hostOf(url));
            return null;
        }
    };

    private static String hostOf(String url) {
        int start = url.indexOf("://");
        int end = start < 0 ? -1 : url.indexOf('/', start + 3);
        return start < 0 ? url : url.substring(start + 3, end < 0 ? url.length() : end);
    }

    private List<PlayerLogic.Candidate> candidates(boolean forVideo) {
        loadInstances();
        Json.Value prev = parse(store.read(K_PLAYER));
        String kind = str(prev.get("kind"));
        String base = str(prev.get("base"));
        long ts = (long) num(prev.get("ts"));
        return InstanceLogic.rankCandidates(instances.inv, instances.apis, instances.caps, forVideo, kind, base, ts,
                System.currentTimeMillis());
    }

    /** Запросить инфо о видео у живых инстансов. */
    public void fetchVideo(final String id, Done<PlayerLogic.VideoResult> done) {
        final long op = EventLog.begin("Поиск потоков видео");
        submit(new Callable<PlayerLogic.VideoResult>() {
            @Override
            public PlayerLogic.VideoResult call() {
                PlayerLogic.Opts opts = new PlayerLogic.Opts();
                opts.parallel = 3;
                opts.timeoutMs = 7000;
                opts.deadlineMs = 14000;
                opts.max = 3;
                return PlayerLogic.fetchVideo(candidates(true), id, fetcher, pool, opts);
            }
        }, new Done<PlayerLogic.VideoResult>() {
            @Override
            public void on(PlayerLogic.VideoResult result) {
                if (result != null && result.info != null) {
                    EventLog.end(op, EventLog.INFO, "потоки получены: "
                            + (result.info.source != null ? result.info.source.label() : "неизвестный источник"));
                } else {
                    EventLog.end(op, EventLog.WARN, "ни один клиент не отдал потоки");
                }
                if (done != null) done.on(result);
            }
        });
    }

    /** Поиск по YouTube через альтернативные клиенты. */
    public void search(final String query, Done<PlayerLogic.SearchResult> done) {
        final long op = EventLog.begin("Поиск видео");
        submit(new Callable<PlayerLogic.SearchResult>() {
            @Override
            public PlayerLogic.SearchResult call() {
                PlayerLogic.Opts opts = new PlayerLogic.Opts();
                opts.parallel = 3;
                opts.timeoutMs = 7000;
                opts.deadlineMs = 12000;
                opts.max = 1;
                return PlayerLogic.fetchSearch(candidates(false), query, fetcher, pool, opts);
            }
        }, new Done<PlayerLogic.SearchResult>() {
            @Override
            public void on(PlayerLogic.SearchResult result) {
                int found = result == null || result.items == null ? 0 : result.items.size();
                EventLog.end(op, found > 0 ? EventLog.INFO : EventLog.WARN,
                        found > 0 ? "найдено видео: " + found : "ничего не найдено");
                if (done != null) done.on(result);
            }
        });
    }

    /** Запомнить источник, который реально отдал видео: в следующий раз его пробуем первым. */
    public void rememberPlayerSource(PlayerLogic.Source source) {
        if (source == null) return;
        store.write(K_PLAYER, Json.stringify(Json.object().put("kind", source.kind)
                .put("base", source.base).put("ts", System.currentTimeMillis())));
    }

    // ─── Белый список ──────────────────────────────────────────────────────

    /** Что отвечает в сети прямо сейчас. */
    public static final class WhiteListState {
        /** По порядку WhiteListLogic.HOSTS. */
        public final boolean[] ok;
        public final int kind;
        public final boolean relayOk;

        WhiteListState(boolean[] ok, int kind, boolean relayOk) {
            this.ok = ok;
            this.kind = kind;
            this.relayOk = relayOk;
        }
    }

    /** Проверить, что открыто в сети: разрешённые сервисы, фронты и контрольные адреса. */
    public void checkWhiteList(Done<WhiteListState> done) {
        final long op = EventLog.begin("Проверка белого списка");
        submit(new Callable<WhiteListState>() {
            @Override
            public WhiteListState call() {
                final List<WhiteListLogic.Host> hosts = WhiteListLogic.HOSTS;
                final boolean[] ok = new boolean[hosts.size()];
                Tasks.Latch latch = new Tasks.Latch(hosts.size());
                for (int i = 0; i < hosts.size(); i++) {
                    final int index = i;
                    pool.execute(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                ok[index] = Http.probe(hosts.get(index).url, 4000);
                            } catch (Exception e) {
                                ok[index] = false;
                            } finally {
                                latch.done();
                            }
                        }
                    });
                }
                latch.await(25_000L);
                MethodLogic.Relay relay = prefs.relay();
                boolean relayOk = relay.enabled && Http.probe(relay.base, 5000);
                return new WhiteListState(ok, WhiteListLogic.classify(ok), relayOk);
            }
        }, new Done<WhiteListState>() {
            @Override
            public void on(WhiteListState state) {
                if (state == null) {
                    EventLog.end(op, EventLog.ERROR, "не удалось проверить");
                } else {
                    EventLog.end(op, state.kind == WhiteListLogic.KIND_OPEN ? EventLog.INFO : EventLog.WARN,
                            WhiteListLogic.title(state.kind, state.ok));
                }
                if (done != null) done.on(state);
            }
        });
    }

    /** Узлы подписки и насколько они проходимы. */
    public static final class NodesState {
        /** Проверенные узлы, от лучших к худшим. */
        public final List<VlessLogic.Node> nodes;
        public final List<WhiteListLogic.Verdict> verdicts;
        /** Сколько узлов всего в подписке. */
        public final int total;
        /** Откуда скачали («jsDelivr», «зеркало», «ретранслятор») или "" — не скачалось. */
        public final String source;
        /** Узлы из списка «для белых списков»: порт и SNI уже проверены автором списка. */
        public final boolean curated;

        NodesState(List<VlessLogic.Node> nodes, List<WhiteListLogic.Verdict> verdicts, int total, String source,
                   boolean curated) {
            this.nodes = nodes;
            this.verdicts = verdicts;
            this.total = total;
            this.source = source;
            this.curated = curated;
        }
    }

    /** Сколько узлов проверяем: подписка бывает на сотни узлов. */
    private static final int MAX_NODE_CHECKS = 40;

    /** Сколько источников проверяем, если в предыдущих не нашлось проходимого узла. */
    private static final int MAX_SOURCES = 3;

    /** Откуда берём узлы: адреса списка и признак «отобран для белых списков». */
    private static final class NodeSource {
        final String label;
        final String[] urls;
        final boolean curated;

        NodeSource(String label, String[] urls, boolean curated) {
            this.label = label;
            this.urls = urls;
            this.curated = curated;
        }
    }

    /** Скачанный список и откуда он пришёл. */
    private static final class Fetch {
        final String text;
        final String from;

        Fetch(String text, String from) {
            this.text = text;
            this.from = from;
        }
    }

    /**
     * Источники узлов по порядку: сначала списки, отобранные для «белых
     * списков», в конце — общий список подписки.
     */
    private List<NodeSource> nodeSources() {
        List<SubsLogic.Channel> channels = new ArrayList<SubsLogic.Channel>();
        channels.add(subChannel());
        for (SubsLogic.Channel ch : SubsLogic.CHANNELS) {
            if (!channels.contains(ch)) channels.add(ch);
        }
        List<NodeSource> out = new ArrayList<NodeSource>();
        for (String path : new String[] { SubsLogic.PROBE_FILE, SubsLogic.DEFAULT_PATH }) {
            boolean curated = path.equals(SubsLogic.PROBE_FILE);
            String[] urls = new String[channels.size()];
            for (int i = 0; i < channels.size(); i++) urls[i] = channels.get(i).base + path;
            out.add(new NodeSource(curated ? "список для белых списков" : "общий список подписки", urls, curated));
        }
        // Независимый источник: серверы стоят в белых сетях операторов.
        out.add(1, new NodeSource("проверенный список для белых сетей", new String[] {
                SubsLogic.IGARECK_RAW + SubsLogic.IGARECK_CHECKED,
                SubsLogic.IGARECK_CDN + SubsLogic.IGARECK_CHECKED }, true));
        out.add(2, new NodeSource("полный список для белых сетей", new String[] {
                SubsLogic.IGARECK_RAW + SubsLogic.IGARECK_MOBILE,
                SubsLogic.IGARECK_CDN + SubsLogic.IGARECK_MOBILE }, true));
        return out;
    }

    /** Скачать список: сначала напрямую, потом через ретранслятор. */
    private Fetch fetchNodes(NodeSource source) {
        for (String url : source.urls) {
            String text = Http.text(url, 8000);
            if (text != null && text.length() > 2) return new Fetch(text, Urls.hostOf(url));
        }
        Http.Resp via = relayGet(source.urls[0], 12_000, 4 * 1024 * 1024, "*/*");
        if (via != null && via.ok() && via.body != null && via.body.length() > 2) {
            return new Fetch(via.body, "ретранслятор");
        }
        return null;
    }

    private static NodesState emptyNodes() {
        return new NodesState(new ArrayList<VlessLogic.Node>(), new ArrayList<WhiteListLogic.Verdict>(), 0, "", false);
    }

    /**
     * Скачать списки узлов и проверить, какие проходят через сеть. Источники
     * перебираются по порядку, пока не найдётся проходимый узел.
     */
    public void checkNodes(Done<NodesState> done) {
        final long op = EventLog.begin("Проверка узлов VPN");
        submit(new Callable<NodesState>() {
            @Override
            public NodesState call() {
                NodesState last = null;
                int tried = 0;
                for (NodeSource source : nodeSources()) {
                    Fetch fetch = fetchNodes(source);
                    if (fetch == null) continue;
                    VlessLogic.Parsed parsed = VlessLogic.parse(fetch.text);
                    // Вместо списка пришла страница-заглушка или файл пуст — берём следующий.
                    if (parsed.nodes.isEmpty()) continue;
                    last = probeNodes(parsed, fetch.from + " · " + source.label, source.curated);
                    tried++;
                    if (WhiteListLogic.count(last.verdicts, WhiteListLogic.GOOD) > 0 || tried >= MAX_SOURCES) break;
                }
                return last != null ? last : emptyNodes();
            }
        }, new Done<NodesState>() {
            @Override
            public void on(NodesState state) {
                if (state == null) {
                    EventLog.end(op, EventLog.ERROR, "не удалось проверить");
                } else if (state.nodes.isEmpty()) {
                    EventLog.end(op, EventLog.WARN, "подписка недоступна или пуста");
                } else {
                    EventLog.end(op, EventLog.INFO, "узлов: " + state.total + ", подходит: "
                            + WhiteListLogic.count(state.verdicts, WhiteListLogic.GOOD));
                }
                if (done != null) done.on(state);
            }
        });
    }

    /** Проверить узлы из текста (буфер обмена): сюда попадает всё, что вставил человек. */
    public void checkNodeText(final String text, Done<NodesState> done) {
        final long op = EventLog.begin("Проверка узла из буфера");
        submit(new Callable<NodesState>() {
            @Override
            public NodesState call() {
                String body = text == null ? "" : text;
                // Ссылка может быть внутри адреса страницы — тогда она закодирована.
                if (body.toLowerCase(Locale.US).contains("vless%3a")) body = Urls.decodeComponent(body);
                VlessLogic.Parsed parsed = VlessLogic.parse(body);
                if (parsed.nodes.isEmpty()) return emptyNodes();
                return probeNodes(parsed, "буфер обмена", false);
            }
        }, new Done<NodesState>() {
            @Override
            public void on(NodesState state) {
                if (state == null || state.nodes.isEmpty()) {
                    EventLog.end(op, EventLog.WARN, "в буфере нет ссылок vless://");
                } else {
                    EventLog.end(op, EventLog.INFO, "узлов: " + state.total + ", подходит: "
                            + WhiteListLogic.count(state.verdicts, WhiteListLogic.GOOD));
                }
                if (done != null) done.on(state);
            }
        });
    }

    /**
     * Проверить узлы: сначала домены SNI (у соседних узлов они часто общие),
     * потом порты серверов. Вызывается в фоновом потоке.
     */
    private NodesState probeNodes(VlessLogic.Parsed parsed, String source, boolean curated) {
        final List<VlessLogic.Node> picked = WhiteListLogic.pick(parsed.nodes, MAX_NODE_CHECKS);

        // Сначала домены SNI (у соседних узлов они часто общие), потом порты серверов.
        final List<String> snis = new ArrayList<String>();
        for (VlessLogic.Node n : picked) {
            String host = sniHost(n);
            if (host != null && !snis.contains(host)) snis.add(host);
        }
        final boolean[] sniOk = new boolean[snis.size()];
        Tasks.Latch latch1 = new Tasks.Latch(snis.size());
        for (int i = 0; i < snis.size(); i++) {
            final int index = i;
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        sniOk[index] = Http.probe("https://" + snis.get(index) + "/", 3000);
                    } catch (Exception e) {
                        sniOk[index] = false;
                    } finally {
                        latch1.done();
                    }
                }
            });
        }
        latch1.await(30_000L);

        final boolean[] tcpOk = new boolean[picked.size()];
        Tasks.Latch latch2 = new Tasks.Latch(picked.size());
        for (int i = 0; i < picked.size(); i++) {
            final int index = i;
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        tcpOk[index] = Http.tcp(picked.get(index).address, picked.get(index).port, 3000);
                    } catch (Exception e) {
                        tcpOk[index] = false;
                    } finally {
                        latch2.done();
                    }
                }
            });
        }
        latch2.await(40_000L);

        List<WhiteListLogic.Verdict> verdicts = new ArrayList<WhiteListLogic.Verdict>();
        for (int i = 0; i < picked.size(); i++) {
            String host = sniHost(picked.get(i));
            verdicts.add(WhiteListLogic.judge(picked.get(i), tcpOk[i],
                    host != null && sniOk[snis.indexOf(host)], curated));
        }
        WhiteListLogic.sort(picked, verdicts);
        return new NodesState(picked, verdicts, parsed.nodes.size(), source, curated);
    }

    /** Домен SNI, который можно проверить как обычный сайт; null — проверять нечего. */
    private static String sniHost(VlessLogic.Node node) {
        String sni = node.sni;
        if (sni.isEmpty() || VlessLogic.isIp(sni)) return null;
        for (int i = 0; i < sni.length(); i++) {
            char c = sni.charAt(i);
            boolean okChar = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')
                    || c == '.' || c == '-';
            if (!okChar) return null;
        }
        return sni.toLowerCase(Locale.US);
    }

    // ─── Прочее ────────────────────────────────────────────────────────────

    /** Адрес без параметров — для журнала. */
    static String brief(String url) {
        if (url == null) return "";
        String s = url.trim();
        int q = s.indexOf('?');
        if (q >= 0) s = s.substring(0, q);
        int h = s.indexOf('#');
        if (h >= 0) s = s.substring(0, h);
        if (s.length() > 80) s = s.substring(0, 77) + "…";
        return s;
    }

    /** Запись в журнал о том, чем закончилось открытие. */
    private static void noteOutcome(long op, OpenLogic.Outcome outcome) {
        if (outcome == null) {
            EventLog.end(op, EventLog.ERROR, "не удалось проверить способы");
        } else if ("app".equals(outcome.opened)) {
            EventLog.end(op, EventLog.LAUNCH, "открыто в приложении");
        } else if ("web".equals(outcome.opened) && outcome.win != null) {
            EventLog.end(op, EventLog.LAUNCH, "открыто: " + outcome.win.m.label
                    + (outcome.win.ms > 0 ? " · " + outcome.win.ms + " мс" : ""));
        } else {
            EventLog.end(op, EventLog.ERROR, "ни один способ не ответил");
        }
    }

    /** Сбросить настройки, свои сервисы и кэши. */
    public void resetAll() {
        store.clear();
        prefs.appFirst = true;
        prefs.chooser = false;
        prefs.autoCheck = true;
        prefs.playerFirst = true;
        prefs.timeout = 5;
        prefs.fav = "";
        prefs.vpnClient = "";
        prefs.proxies.clear();
        prefs.relay = Catalog.DEFAULT_RELAY_BASE;
        custom.clear();
        fastest.clear();
        cache.clear();
        autoProxies = null;
        instances = null;
        lastVpn = null;
        vpnTs = 0L;
        subsChecked = false;
        EventLog.info("Настройки", "всё сброшено");
    }

    /** Короткая сводка для строки статуса. */
    public String summary() {
        VpnState vpn = lastVpn;
        String vpnLabel = vpn == null ? "неизвестно" : !vpn.tunnel ? "выкл"
                : vpn.controlOk > 0 ? "вкл" : "вкл, нет интернета";
        int proxies = autoProxies != null ? autoProxies.size() : 0;
        int inv = instances != null ? instances.inv.size() : 0;
        int piped = instances != null ? instances.piped.size() : 0;
        return "VPN: " + vpnLabel + " · автопрокси: " + proxies + " · клиенты YouTube: " + inv + " + " + piped
                + (prefs.relay().enabled ? " · ретранслятор: вкл" : " · ретранслятор: выкл");
    }

    /** Список адресов для QR и копирования: подписки выбранного канала. */
    public static List<String> subUrls(SubsLogic.Channel channel) {
        List<String> out = new ArrayList<String>();
        for (String[] sub : SubsLogic.SUBS) out.add(SubsLogic.subUrl(channel, sub[0]));
        out.add(SubsLogic.BACKUP_URL);
        return out;
    }

    /** Имена кнопок подписок (для списка). */
    public static List<String> subLabels() {
        List<String> out = new ArrayList<String>();
        for (String[] sub : SubsLogic.SUBS) out.add(sub[1]);
        out.add("🆘 Резервная подписка (независимый источник)");
        return out;
    }

    /** Заголовки для QR: «подпись — адрес». */
    public static List<String> subTitles(SubsLogic.Channel channel) {
        List<String> out = new ArrayList<String>();
        List<String> urls = subUrls(channel);
        List<String> labels = subLabels();
        for (int i = 0; i < urls.size(); i++) out.add(labels.get(i) + "\n" + urls.get(i));
        return out;
    }

}
