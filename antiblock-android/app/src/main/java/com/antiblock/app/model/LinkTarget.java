package com.antiblock.app.model;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Разобранная ссылка из «Открой любую ссылку»: что это (kind), как назвать
 * пользователю (label) и из каких частей состоит (parts).
 */
public final class LinkTarget {

    public boolean ok;
    /** Причина, почему ссылку не удалось разобрать. */
    public String err = "";
    /** Нормализованный адрес. */
    public String url = "";
    public String host = "";
    /** youtube | telegram | instagram | tiktok | x | discord | other. */
    public String kind = "other";
    /** id сервиса из каталога, если такой есть. */
    public String svcId = "";
    public String label = "";
    /** Части адреса: videoId, listId, slug, post, user, shortcode… */
    public final Map<String, String> parts = new LinkedHashMap<String, String>();
    public String note = "";

    /** Значение части или пустая строка. */
    public String part(String name) {
        String v = parts.get(name);
        return v == null ? "" : v;
    }

    /** Есть ли непустая часть. */
    public boolean has(String name) {
        String v = parts.get(name);
        return v != null && !v.isEmpty();
    }
}
