package com.antiblock.app.logic;

import com.antiblock.app.model.Method;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * Общий «мозг» открытия: приложение → быстрый путь → гонка.
 *
 * Сначала пробуем установленное приложение, потом веб-способы — но ждать всех
 * не обязательно: если прошлый победитель (или свежая автопроверка) отвечает
 * за 700 мс, открываем сразу; остальные замеры дожимаются в фоне.
 *
 * Чистая логика: сеть и запуск приложения приходят через интерфейсы Prober и
 * Launcher, поэтому всё проверяется тестами без телефона.
 */
public final class OpenLogic {

    private OpenLogic() { }

    /** Сколько ждём прошлого победителя, прежде чем ждать всех. */
    public static final long FAST_BUDGET_MS = 700L;
    /** Подсказка из автопроверки считается свежей 5 минут. */
    public static final long HINT_TTL_MS = ProbeCache.HINT_TTL_MS;
    /** Прошлый победитель помнится 12 часов. */
    public static final long FASTEST_TTL_MS = 12L * 3600L * 1000L;
    /** Разница меньше 250 мс несущественна — побеждает приоритетный способ. */
    public static final double NEAR_MS = 250.0;
    private static final int MAX_LINK_KEYS = 10;

    /** Замер одного способа. */
    public interface Prober {
        Timed probe(Method method);
    }

    /** Запуск установленного приложения: true — оно открылось. */
    public interface Launcher {
        boolean launch(List<String> schemes);
    }

    /** Что сейчас происходит (для кнопки и строки статуса). */
    public interface Progress {
        void stage(String text);
    }

    /** Замеры обновились — перерисовать точки и значки. */
    public interface TimedListener {
        void onTimed(List<Timed> timed);
    }

    /** Результат замера: отвечает ли способ и за сколько миллисекунд. */
    public static final class Timed {
        public final Method m;
        public final boolean ok;
        /** Время отклика; -1 — неизвестно. */
        public final long ms;

        public Timed(Method m, boolean ok, long ms) {
            this.m = m;
            this.ok = ok;
            this.ms = ms;
        }
    }

    /** Идущие параллельно замеры. */
    public static final class Race {
        private final List<Method> methods;
        private final Timed[] results;
        private final Tasks.Latch latch;

        Race(List<Method> methods, Tasks.Latch latch) {
            this.methods = methods;
            this.results = new Timed[methods.size()];
            this.latch = latch;
        }

        void set(int index, Timed t) {
            results[index] = t;
        }

        /** Замер по номеру способа; null — ещё не готов. */
        public Timed get(int index) {
            return index >= 0 && index < results.length ? results[index] : null;
        }

        /** true — все замеры готовы. */
        public boolean await(long timeoutMs) {
            return latch.await(timeoutMs);
        }

        public List<Method> methods() {
            return methods;
        }

        /** Все замеры в порядке способов (после await). */
        public List<Timed> all() {
            return new ArrayList<Timed>(Arrays.asList(results));
        }
    }

    /** Что открываем. */
    public static final class Ctx {
        /** Ключ подсказки: id сервиса или «link:<адрес>». */
        public String key = "";
        public List<Method> methods = new ArrayList<Method>();
        /** Схемы установленного приложения. */
        public List<String> schemes = new ArrayList<String>();
        public boolean appFirst = true;
        /** Прошлые победители (меняется на месте). */
        public Map<String, Fastest> fastest;
        public ProbeCache cache;
        public Prober prober;
        public Tasks.Pool pool = Tasks.DIRECT;
        public Launcher launcher;
        public Progress progress;
        public TimedListener onTimed;
        /** Момент времени для проверок свежести; 0 — взять системный. */
        public long now;

        long now() {
            return now > 0L ? now : System.currentTimeMillis();
        }
    }

    /** Чем закончилось открытие. */
    public static final class Outcome {
        /** "app", "web" или null — ничего не открылось. */
        public final String opened;
        public final Timed win;
        /** Все замеры, если они делались; иначе null. */
        public final List<Timed> timed;

        Outcome(String opened, Timed win, List<Timed> timed) {
            this.opened = opened;
            this.win = win;
            this.timed = timed;
        }
    }

    /** Запустить замеры всех способов параллельно. */
    public static Race start(final List<Method> probeables, final Prober prober, Tasks.Pool pool) {
        final Tasks.Latch latch = new Tasks.Latch(probeables.size());
        final Race race = new Race(probeables, latch);
        for (int i = 0; i < probeables.size(); i++) {
            final int index = i;
            final Method m = probeables.get(i);
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    Timed t;
                    try {
                        t = prober.probe(m);
                    } catch (Exception e) {
                        t = null;
                    }
                    race.set(index, t != null ? t : new Timed(m, false, -1L));
                    latch.done();
                }
            });
        }
        return race;
    }

    /** Прошлый победитель (12 ч) или свежая подсказка из автопроверки (5 мин). */
    public static String hintFor(Map<String, Fastest> fastest, ProbeCache cache, String key,
                                 List<Method> probeables, long now) {
        if (fastest != null) {
            Fastest f = fastest.get(key);
            if (f != null && !f.url.isEmpty() && now - f.ts >= 0L && now - f.ts < FASTEST_TTL_MS
                    && indexOfUrl(probeables, f.url) >= 0) {
                return f.url;
            }
        }
        if (cache == null) return "";
        for (Method m : probeables) {
            Boolean ok = cache.get(m.probeTarget(), now, HINT_TTL_MS);
            if (ok != null && ok) return m.url;
        }
        return "";
    }

    private static int indexOfUrl(List<Method> methods, String url) {
        for (int i = 0; i < methods.size(); i++) {
            if (methods.get(i).url.equals(url)) return i;
        }
        return -1;
    }

    /**
     * Самый быстрый рабочий способ; разница меньше 250 мс считается
     * несущественной — тогда побеждает приоритетный (официальный), чтобы не
     * отправлять пользователя на случайное зеркало ради мгновений.
     */
    public static Timed pickWinner(List<Method> probeables, List<Timed> timed) {
        List<Timed> alive = new ArrayList<Timed>();
        for (Timed t : timed) {
            if (t != null && t.ok) alive.add(t);
        }
        if (alive.isEmpty()) return null;
        List<Timed> sorted = new ArrayList<Timed>(alive);
        Collections.sort(sorted, new Comparator<Timed>() {
            @Override
            public int compare(Timed a, Timed b) {
                return Double.compare(value(a), value(b));
            }
        });
        double best = value(sorted.get(0));
        List<Timed> near = new ArrayList<Timed>();
        for (Timed t : alive) {
            if (value(t) <= best + NEAR_MS) near.add(t);
        }
        for (Method m : probeables) {
            for (Timed t : near) {
                if (t.m == m) return t;
            }
        }
        return sorted.get(0);
    }

    private static double value(Timed t) {
        return t.ms < 0L ? Double.POSITIVE_INFINITY : (double) t.ms;
    }

    /** Запомнить победителя; ссылки «link:…» — не больше десяти. */
    public static void rememberFastest(Map<String, Fastest> fastest, String key, Timed win, long now) {
        if (fastest == null || win == null) return;
        fastest.put(key, new Fastest(win.m.url, win.m.label, now));
        List<String> linkKeys = new ArrayList<String>();
        for (String k : fastest.keySet()) {
            if (k.startsWith("link:")) linkKeys.add(k);
        }
        if (linkKeys.size() > MAX_LINK_KEYS) {
            final Map<String, Fastest> map = fastest;
            Collections.sort(linkKeys, new Comparator<String>() {
                @Override
                public int compare(String a, String b) {
                    Fastest fa = map.get(a);
                    Fastest fb = map.get(b);
                    long ta = fa == null ? 0L : fa.ts;
                    long tb = fb == null ? 0L : fb.ts;
                    return ta == tb ? 0 : (ta < tb ? 1 : -1); // новые первыми
                }
            });
            for (int i = MAX_LINK_KEYS; i < linkKeys.size(); i++) {
                fastest.remove(linkKeys.get(i));
            }
        }
    }

    private static void syncCache(ProbeCache cache, List<Timed> timed, long now) {
        if (cache == null) return;
        for (Timed t : timed) {
            if (t != null) cache.put(t.m.probeTarget(), t.ok, now);
        }
    }

    private static final Progress NO_PROGRESS = new Progress() {
        @Override
        public void stage(String text) { }
    };

    /** Приложение → быстрый путь → гонка. Работает в фоновом потоке. */
    public static Outcome autoOpen(final Ctx ctx) {
        List<Method> probeables = new ArrayList<Method>();
        for (Method m : ctx.methods) {
            if (!m.noProbe) probeables.add(m);
        }
        Progress progress = ctx.progress != null ? ctx.progress : NO_PROGRESS;

        // 1) Установленное приложение.
        if (ctx.appFirst && !ctx.schemes.isEmpty() && ctx.launcher != null) {
            progress.stage("Пробую приложение…");
            if (ctx.launcher.launch(ctx.schemes)) {
                return new Outcome("app", null, null);
            }
        }

        // 2) Веб-способы: быстрый путь по подсказке, иначе гонка с замером.
        if (probeables.isEmpty()) return new Outcome(null, null, null);
        progress.stage("Ищу самый быстрый способ…");
        final Race race = start(probeables, ctx.prober, ctx.pool);
        final long now = ctx.now();
        String hint = hintFor(ctx.fastest, ctx.cache, ctx.key, probeables, now);
        Timed win = null;
        List<Timed> timed = null;
        if (!hint.isEmpty()) {
            int i = indexOfUrl(probeables, hint);
            if (i >= 0 && race.await(FAST_BUDGET_MS)) {
                Timed t = race.get(i);
                if (t != null && t.ok) win = t;
            }
        }
        if (win != null) {
            // Остальные замеры дожимаем в фоне — обновим точки и подсказку.
            final TimedListener listener = ctx.onTimed;
            ctx.pool.execute(new Runnable() {
                @Override
                public void run() {
                    if (!race.await(30_000L)) return;
                    List<Timed> all = race.all();
                    syncCache(ctx.cache, all, now);
                    if (listener != null) listener.onTimed(all);
                }
            });
        } else {
            race.await(60_000L);
            timed = race.all();
            syncCache(ctx.cache, timed, now);
            if (ctx.onTimed != null) ctx.onTimed.onTimed(timed);
            win = pickWinner(probeables, timed);
        }
        if (win != null) {
            rememberFastest(ctx.fastest, ctx.key, win, now);
            return new Outcome("web", win, timed);
        }
        return new Outcome(null, null, timed);
    }
}
