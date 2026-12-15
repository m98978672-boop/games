package com.antiblock.app;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Журнал приложения: ошибки, что запускается и сколько времени прошло.
 *
 * Пишут сюда все: движок, разделы, плеер, обновление. Окно журнала
 * ({@link LogActivity}) показывает записи и операции, которые идут прямо
 * сейчас. В logcat ничего не дублируется — там остаются свои строки для CI.
 *
 * Журнал один на весь процесс и живой: записи копятся в памяти, старые
 * вытесняются. Потокобезопасен: сеть пишет из фоновых потоков, экран читает
 * из главного.
 */
public final class EventLog {

    private EventLog() { }

    public static final int INFO = 0;
    /** Что-то запущено или открыто. */
    public static final int LAUNCH = 1;
    public static final int WARN = 2;
    public static final int ERROR = 3;

    /** Сколько записей держим. */
    private static final int MAX = 400;

    /** Запись журнала. */
    public static final class Entry {
        /** Момент записи, System.currentTimeMillis(). */
        public final long at;
        public final int level;
        /** Кто записал: «Движок», «Плеер», «Обновление»… */
        public final String tag;
        public final String text;
        /** Сколько длилась операция, мс; -1 — это не операция. */
        public final long ms;

        Entry(long at, int level, String tag, String text, long ms) {
            this.at = at;
            this.level = level;
            this.tag = tag;
            this.text = text;
            this.ms = ms;
        }
    }

    /** Операция, которая идёт прямо сейчас. */
    public static final class Op {
        public final long id;
        public final long started;
        public final String name;

        Op(long id, long started, String name) {
            this.id = id;
            this.started = started;
            this.name = name;
        }
    }

    /** Кто-то записал в журнал или закрыл операцию. */
    public interface Listener {
        void onChanged();
    }

    private static final Object LOCK = new Object();
    private static final ArrayList<Entry> ENTRIES = new ArrayList<Entry>();
    private static final LinkedHashMap<Long, Op> OPS = new LinkedHashMap<Long, Op>();
    private static final long STARTED = System.currentTimeMillis();
    private static long nextId = 1L;
    private static int revision;
    private static Listener listener;

    /** Момент запуска процесса — от него считается «время, которое прошло». */
    public static long startedAt() {
        return STARTED;
    }

    /** Начать операцию: она видна в журнале, пока не закрыта. */
    public static long begin(String name) {
        long id;
        synchronized (LOCK) {
            id = nextId++;
            OPS.put(Long.valueOf(id), new Op(id, System.currentTimeMillis(), name));
            revision++;
        }
        changed();
        return id;
    }

    /** Закрыть операцию записью с её длительностью. */
    public static void end(long id, int level, String text) {
        synchronized (LOCK) {
            Op op = OPS.remove(Long.valueOf(id));
            if (op == null) return;
            push(new Entry(System.currentTimeMillis(), level, op.name, text, System.currentTimeMillis() - op.started));
            revision++;
        }
        changed();
    }

    /** Запись без операции. */
    public static void add(int level, String tag, String text) {
        synchronized (LOCK) {
            push(new Entry(System.currentTimeMillis(), level, tag == null ? "" : tag, text, -1L));
            revision++;
        }
        changed();
    }

    public static void info(String tag, String text) {
        add(INFO, tag, text);
    }

    public static void launch(String tag, String text) {
        add(LAUNCH, tag, text);
    }

    public static void warn(String tag, String text) {
        add(WARN, tag, text);
    }

    public static void error(String tag, String text) {
        add(ERROR, tag, text);
    }

    /** Закрыть все незавершённые операции: приложение закрыли. */
    public static void cancelAll(String why) {
        List<Long> ids = new ArrayList<Long>();
        synchronized (LOCK) {
            ids.addAll(OPS.keySet());
        }
        for (Long id : ids) end(id.longValue(), WARN, why);
    }

    /** Все записи, старые в начале. */
    public static List<Entry> snapshot() {
        synchronized (LOCK) {
            return new ArrayList<Entry>(ENTRIES);
        }
    }

    /** Операции, которые идут сейчас. */
    public static List<Op> active() {
        synchronized (LOCK) {
            return new ArrayList<Op>(OPS.values());
        }
    }

    /** Счётчик изменений: экран перерисовывается, только когда он вырос. */
    public static int revision() {
        synchronized (LOCK) {
            return revision;
        }
    }

    public static void clear() {
        synchronized (LOCK) {
            ENTRIES.clear();
            revision++;
        }
        changed();
    }

    public static void setListener(Listener l) {
        synchronized (LOCK) {
            listener = l;
        }
    }

    private static void push(Entry entry) {
        ENTRIES.add(entry);
        while (ENTRIES.size() > MAX) ENTRIES.remove(0);
    }

    private static void changed() {
        Listener l;
        synchronized (LOCK) {
            l = listener;
        }
        if (l != null) l.onChanged();
    }

    // ─── Форматирование ────────────────────────────────────────────────────

    public static String icon(int level) {
        switch (level) {
            case LAUNCH: return "🚀";
            case WARN: return "⚠";
            case ERROR: return "❌";
            default: return "•";
        }
    }

    public static String levelName(int level) {
        switch (level) {
            case LAUNCH: return "запуск";
            case WARN: return "внимание";
            case ERROR: return "ошибка";
            default: return "инфо";
        }
    }

    /** Сколько прошло с запуска приложения: «+мм:сс» или «+ч:мм:сс». */
    public static String elapsed(long at) {
        long sec = Math.max(0L, (at - STARTED) / 1000L);
        long h = sec / 3600L;
        long m = (sec % 3600L) / 60L;
        long s = sec % 60L;
        if (h > 0L) return "+" + h + ":" + two((int) m) + ":" + two((int) s);
        return "+" + two((int) m) + ":" + two((int) s);
    }

    /** Время на часах: «ЧЧ:ММ:СС». */
    public static String clock(long at) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(at);
        return two(c.get(Calendar.HOUR_OF_DAY)) + ":" + two(c.get(Calendar.MINUTE)) + ":" + two(c.get(Calendar.SECOND));
    }

    /** Длительность: «350 мс», «1,2 с», «2 мин 05 с». */
    public static String duration(long ms) {
        if (ms < 0L) return "";
        if (ms < 1000L) return ms + " мс";
        long sec = ms / 1000L;
        if (sec < 60L) return sec + "," + ((ms % 1000L) / 100L) + " с";
        return (sec / 60L) + " мин " + two((int) (sec % 60L)) + " с";
    }

    /** Две строки для экрана: время, затем что случилось. */
    public static String line(Entry e) {
        StringBuilder sb = new StringBuilder();
        sb.append(elapsed(e.at)).append("  ").append(clock(e.at)).append("  ").append(icon(e.level));
        if (e.ms >= 0L) sb.append("  ").append(duration(e.ms));
        sb.append('\n').append(e.tag).append(": ").append(e.text);
        return sb.toString();
    }

    /** Одна строка для копирования. */
    public static String format(Entry e) {
        StringBuilder sb = new StringBuilder();
        sb.append(elapsed(e.at)).append(' ').append(clock(e.at)).append(" [").append(levelName(e.level)).append("] ");
        sb.append(e.tag).append(": ").append(e.text);
        if (e.ms >= 0L) sb.append(" (").append(duration(e.ms)).append(')');
        return sb.toString();
    }

    private static String two(int n) {
        return n < 10 ? "0" + n : Integer.toString(n);
    }
}
