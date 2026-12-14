package com.antiblock.app.logic;

/** Форматирование чисел и склонение слов — как на странице. */
public final class Texts {

    private Texts() { }

    /** 75 → «1:15», 3725 → «1:02:05». */
    public static String fmtDuration(long sec) {
        long s = Math.max(0L, sec);
        long h = s / 3600L;
        long m = (s % 3600L) / 60L;
        long r = s % 60L;
        if (h > 0L) return h + ":" + two(m) + ":" + two(r);
        return m + ":" + two(r);
    }

    private static String two(long n) {
        return n < 10L ? "0" + n : Long.toString(n);
    }

    /** 1500000 → «1,5 млн», 12000 → «12 тыс.». */
    public static String fmtCount(long n) {
        if (n >= 1_000_000L) {
            double m = Math.round(n / 100_000.0) / 10.0;
            String s = m == Math.rint(m) ? Long.toString((long) m) : Double.toString(m);
            return s.replace('.', ',') + " млн";
        }
        if (n >= 1000L) return Math.round(n / 1000.0) + " тыс.";
        return Long.toString(n);
    }

    /** Русское склонение: 1 способ, 2 способа, 5 способов. */
    public static String plural(int n, String one, String few, String many) {
        int m10 = n % 10;
        int m100 = n % 100;
        if (m10 == 1 && m100 != 11) return one;
        if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
        return many;
    }

    /** Сколько времени назад обновлялись данные. */
    public static String fmtAge(double hours) {
        if (Double.isNaN(hours) || Double.isInfinite(hours)) return "неизвестно когда";
        if (hours < 1.0) return "только что";
        if (hours < 24.0) return Math.round(hours) + " ч назад";
        return Math.round(hours / 24.0) + " сут назад";
    }
}
