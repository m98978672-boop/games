package com.antiblock.app.logic;

/** Какой способ оказался самым быстрым в прошлый раз (подсказка на 12 часов). */
public final class Fastest {

    public final String url;
    public final String label;
    public final long ts;

    public Fastest(String url, String label, long ts) {
        this.url = url == null ? "" : url;
        this.label = label == null ? "" : label;
        this.ts = ts;
    }
}
