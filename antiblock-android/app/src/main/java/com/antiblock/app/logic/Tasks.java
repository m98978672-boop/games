package com.antiblock.app.logic;

/**
 * Минимум для параллельных заданий без java.util.concurrent: пул, защёлка и
 * «результат, который появится позже». Так логика остаётся обычной Java и
 * проверяется тестами на компьютере, а на телефоне в пул подставляется
 * настоящий ExecutorService.
 *
 * Ожидание — короткими паузами по 10 мс: этого хватает и для бюджета
 * быстрого пути (700 мс), и для общего дедлайна опроса инстансов. Саму паузу
 * делает платформа (Tasks.Sleeper), поэтому логика не привязана к потокам.
 */
public final class Tasks {

    private Tasks() { }

    /** Куда отдавать задания. */
    public interface Pool {
        void execute(Runnable task);
    }

    /** Пул, который выполняет задание сразу в текущем потоке (для тестов). */
    public static final Pool DIRECT = new Pool() {
        @Override
        public void execute(Runnable task) {
            task.run();
        }
    };

    private static final long MAX_WAIT_MS = 3_600_000L;
    private static final long POLL_MS = 10L;

    /** Пауза между проверками. На телефоне её ставит Engine (Thread.sleep). */
    public interface Sleeper {
        void pause(long ms);
    }

    private static volatile Sleeper sleeper;

    /** Задать паузу для ожиданий. Без неё ожидание просто крутит проверки. */
    public static void setSleeper(Sleeper s) {
        sleeper = s;
    }

    private static long deadline(long timeoutMs) {
        return System.nanoTime() + Math.max(0L, Math.min(timeoutMs, MAX_WAIT_MS)) * 1_000_000L;
    }

    private static void pause() {
        Sleeper s = sleeper;
        if (s != null) s.pause(POLL_MS);
    }

    /** Пауза на ms миллисекунд (или ничего, если платформа её не задала). */
    public static void pause(long ms) {
        Sleeper s = sleeper;
        if (s != null) s.pause(ms);
    }

    /** Счётчик незавершённых заданий: await ждёт, пока все отметятся. */
    public static final class Latch {
        private volatile int left;

        public Latch(int count) {
            left = count;
        }

        public synchronized void done() {
            left--;
        }

        /** Все задания уже отметились? */
        public boolean isDone() {
            return left <= 0;
        }

        /** true — все задания завершились; false — не дождались. */
        public boolean await(long timeoutMs) {
            long end = deadline(timeoutMs);
            while (left > 0) {
                if (System.nanoTime() >= end) return false;
                pause();
            }
            return true;
        }
    }

    /** Значение, которое появится позже: set — выдать, await — дождаться. */
    public static final class Pending<T> {
        private volatile boolean done;
        private T value;

        public void set(T v) {
            value = v;
            done = true;
        }

        /** Значение или null, если не дождались. */
        public T await(long timeoutMs) {
            long end = deadline(timeoutMs);
            while (!done) {
                if (System.nanoTime() >= end) return null;
                pause();
            }
            return value;
        }

        public boolean isDone() {
            return done;
        }
    }
}
