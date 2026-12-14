package com.antiblock.app.logic;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Память о том, какие адреса отвечали: 30 секунд результат считается свежим,
 * 5 минут — пригодной подсказкой для быстрого открытия.
 */
public final class ProbeCache {

    public static final long TTL_MS = 30_000L;
    public static final long HINT_TTL_MS = 5 * 60 * 1000L;
    private static final int MAX_ENTRIES = 400;

    private final Map<String, long[]> map = new HashMap<String, long[]>();

    /** Свежий результат (true — отвечает, false — нет) или null, если его нет. */
    public synchronized Boolean get(String url, long now, long ttl) {
        long[] e = map.get(url);
        if (e == null) return null;
        long age = now - e[1];
        if (age < 0L || age >= ttl) return null;
        return e[0] == 1L;
    }

    public synchronized void put(String url, boolean ok, long now) {
        if (map.size() >= MAX_ENTRIES) {
            // Кэш — подсказка, а не архив: переполнился — убираем старьё, а если не помогло — чистим всё.
            List<String> stale = new ArrayList<String>();
            for (String key : map.keySet()) {
                if (now - map.get(key)[1] > HINT_TTL_MS) stale.add(key);
            }
            for (String key : stale) map.remove(key);
            if (map.size() >= MAX_ENTRIES) map.clear();
        }
        map.put(url, new long[] { ok ? 1L : 0L, now });
    }

    /** Забыть все замеры. */
    public synchronized void clear() {
        map.clear();
    }

    /** 1 — отвечает, -1 — не отвечает, 0 — неизвестно (для точки в списках). */
    public int state(String url, long now) {
        Boolean v = get(url, now, TTL_MS);
        if (v == null) return 0;
        return v ? 1 : -1;
    }
}
