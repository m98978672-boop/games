package com.antiblock.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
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
import com.antiblock.app.model.LinkTarget;
import com.antiblock.app.model.Method;
import com.antiblock.app.model.Service;
import com.antiblock.app.net.Http;
import com.antiblock.app.util.Json;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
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
    private static final String K_WARP = "warp";
    private static final String K_PLAYER = "player_src";
    private static final long INSTANCES_TTL_MS = 12L * 3600L * 1000L;
    private static final long PROXIES_TTL_MS = 6L * 3600L * 1000L;
    private static final long WARP_TTL_MS = 30L * 60L * 1000L;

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
    private volatile String warpText;
    private volatile long warpTs;
    private boolean released;

    /** Слушатель обновления точек в списках (ставит экран). */
    private OpenLogic.TimedListener timedListener;

    public Engine(Activity activity) {
        this.activity = activity;
        store = new Store(activity);
        prefs = Prefs.load(store);
        loadFastest();
        loadCustom();
        Json.Value warp = parse(store.read(K_WARP));
        if (warp != null && warp.isObject()) {
            warpText = str(warp.get("text"));
            warpTs = (long) num(warp.get("ts"));
        }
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
        submit(new Callable<Void>() {
            @Override
            public Void call() {
                loadProxies();
                loadInstances();
                return null;
            }
        }, done);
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
        return null;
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
        submit(new Callable<OpenLogic.Outcome>() {
            @Override
            public OpenLogic.Outcome call() {
                loadProxies();
                loadInstances();
                OpenLogic.Outcome outcome = OpenLogic.autoOpen(ctx(svc.id, methodsFor(svc), svc.schemes("android"), progress));
                saveFastest();
                return outcome;
            }
        }, done);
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
        }, done);
    }

    /** Открыть разобранную ссылку. */
    public void openLink(final LinkTarget target, final OpenLogic.Progress progress, Done<LinkResult> done) {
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
        }, done);
    }

    /** Проверить все способы всех сервисов; возвращает, сколько ответило. */
    public void checkAll(Done<int[]> done) {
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
        }, done);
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
            return true;
        } catch (ActivityNotFoundException e) {
            Log.i(TAG, "open external failed " + schemeOf(url) + ": no app");
            if (!quiet) toast("На устройстве нет приложения для этой ссылки");
            return false;
        } catch (Exception e) {
            Log.w(TAG, "open external failed " + schemeOf(url) + ": " + e);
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
            return true;
        } catch (Exception e) {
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

    // ─── WARP ──────────────────────────────────────────────────────────────

    /** Статус WARP: текст trace (или null, если не удалось) — уже с кэшем. */
    public void checkWarp(final boolean force, Done<String> done) {
        submit(new Callable<String>() {
            @Override
            public String call() {
                return trace(force);
            }
        }, done);
    }

    private String trace(boolean force) {
        long now = System.currentTimeMillis();
        if (!force && warpText != null && !warpText.isEmpty() && now - warpTs >= 0L && now - warpTs < WARP_TTL_MS) {
            return warpText;
        }
        String text = Http.text(Catalog.WARP_TRACE, 6000);
        if (text == null) return null;
        warpText = text;
        warpTs = now;
        store.write(K_WARP, Json.stringify(Json.object().put("ts", now).put("text", text)));
        return text;
    }

    /** Включён ли WARP прямо сейчас (по последнему ответу trace). */
    public String warpState() {
        return InstanceLogic.traceField(warpText, "warp");
    }

    // ─── Подписки ──────────────────────────────────────────────────────────

    /** Канал подписки, который отвечает (или основной, если проверки ещё не было). */
    public SubsLogic.Channel subChannel() {
        return bestChannel != null ? bestChannel : SubsLogic.JSDELIVR;
    }

    public int subNodes() {
        return bestNodes;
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
        }, done);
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
                boolean warpOn = "on".equals(InstanceLogic.traceField(trace(false), "warp"));
                report.lines.add(DiagLogic.warp(warpOn));

                DiagLogic.verdict(report, online, directOk > 0, !working.isEmpty(), relayOk);
                return new Diag(report, directOk, targets.length, working.size(), relayOk);
            }
        }, done);
    }

    // ─── Зеркала ───────────────────────────────────────────────────────────

    /** Проверить зеркала страницы; массив: 1 — отвечает, 0 — нет. */
    public void checkMirrors(Done<int[]> done) {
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
        }, done);
    }

    // ─── Встроенный плеер ──────────────────────────────────────────────────

    private final PlayerLogic.Fetcher fetcher = new PlayerLogic.Fetcher() {
        @Override
        public String get(String url, int timeoutMs) {
            Http.Resp resp = Http.get(url, timeoutMs, true, 4 * 1024 * 1024, "application/json");
            if (resp != null && resp.ok()) return resp.body;
            // По журналу видно, почему клиент не отдал потоки: не ответил или ответил ошибкой.
            Log.i(TAG, "player fetch " + (resp == null ? "no answer" : "http " + resp.code) + " " + hostOf(url));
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
        }, done);
    }

    /** Поиск по YouTube через альтернативные клиенты. */
    public void search(final String query, Done<PlayerLogic.SearchResult> done) {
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
        }, done);
    }

    /** Запомнить источник, который реально отдал видео: в следующий раз его пробуем первым. */
    public void rememberPlayerSource(PlayerLogic.Source source) {
        if (source == null) return;
        store.write(K_PLAYER, Json.stringify(Json.object().put("kind", source.kind)
                .put("base", source.base).put("ts", System.currentTimeMillis())));
    }

    // ─── Прочее ────────────────────────────────────────────────────────────

    /** Сбросить настройки, свои сервисы и кэши. */
    public void resetAll() {
        store.clear();
        prefs.appFirst = true;
        prefs.chooser = false;
        prefs.autoCheck = true;
        prefs.playerFirst = true;
        prefs.timeout = 5;
        prefs.fav = "";
        prefs.proxies.clear();
        prefs.relay = Catalog.DEFAULT_RELAY_BASE;
        custom.clear();
        fastest.clear();
        cache.clear();
        autoProxies = null;
        instances = null;
        warpText = null;
        warpTs = 0L;
    }

    /** Короткая сводка для строки статуса. */
    public String summary() {
        String warp = warpState();
        String warpLabel = "on".equals(warp) ? "вкл" : "off".equals(warp) ? "выкл" : "неизвестно";
        int proxies = autoProxies != null ? autoProxies.size() : 0;
        int inv = instances != null ? instances.inv.size() : 0;
        int piped = instances != null ? instances.piped.size() : 0;
        return "WARP: " + warpLabel + " · автопрокси: " + proxies + " · клиенты YouTube: " + inv + " + " + piped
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
