package com.pocketone.app.data;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Каталог игр (236 записей: 216 открытых браузерных, 12 PC-проектов, 8 эмуляторов).
 * Данные лежат в assets/catalog.json и собираются tools/build-android-catalog.mjs.
 * Поиск и фильтры работают локально, без интернета.
 */
public final class CatalogData {

    public static final class Entry {
        public final String id;
        public final String title;
        public final String kind;       // browser | pc | emulator
        public final String system;
        public final String mode;       // duel | ffa | party | coop | solo
        public final String modeLabel;
        public final int players;
        public final String license;
        public final long sizeKb;
        public final String tags;
        public final String url;

        Entry(JSONObject json) {
            id = json.optString("id");
            title = json.optString("title");
            kind = json.optString("kind", "browser");
            system = json.optString("system", "Браузер");
            mode = json.optString("mode", "solo");
            modeLabel = json.optString("modeLabel", "одиночная");
            players = json.optInt("players", 1);
            license = json.optString("license", "MIT");
            sizeKb = json.optLong("sizeKb", 0);
            JSONArray tagArray = json.optJSONArray("tags");
            StringBuilder tagText = new StringBuilder();
            if (tagArray != null) {
                for (int i = 0; i < tagArray.length(); i++) {
                    if (i > 0) tagText.append(", ");
                    tagText.append(tagArray.optString(i));
                }
            }
            tags = tagText.toString();
            url = json.optString("url");
        }

        public String subtitle() {
            String size = sizeKb <= 0 ? "" : (sizeKb >= 1024
                    ? String.format(Locale.US, "%.1f МБ", sizeKb / 1024.0)
                    : sizeKb + " КБ");
            String parts = kind.equals("emulator") ? "эмулятор"
                    : system + " · " + modeLabel;
            return size.isEmpty() ? parts + " · " + license : parts + " · " + license + " · " + size;
        }

        public boolean isMultiplayer() {
            return !"solo".equals(mode);
        }
    }

    private static List<Entry> cache;

    private CatalogData() {
    }

    public static synchronized List<Entry> all(Context context) {
        if (cache != null) return cache;
        List<Entry> result = new ArrayList<>();
        try (InputStream stream = context.getAssets().open("catalog.json")) {
            StringBuilder raw = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, "UTF-8"))) {
                String line;
                while ((line = reader.readLine()) != null) raw.append(line);
            }
            JSONObject root = new JSONObject(raw.toString());
            JSONArray items = root.optJSONArray("items");
            if (items != null) {
                for (int i = 0; i < items.length(); i++) {
                    result.add(new Entry(items.getJSONObject(i)));
                }
            }
        } catch (Exception e) {
            // каталог не собрался — вернём пустой список, приложение продолжит работать
        }
        cache = Collections.unmodifiableList(result);
        return cache;
    }

    /** Поиск по названию, системе, тегам и лицензии + фильтр по режиму и типу. */
    public static List<Entry> filter(Context context, String query, String mode, String kind) {
        List<Entry> source = all(context);
        List<Entry> result = new ArrayList<>();
        String needle = query == null ? "" : query.trim().toLowerCase(Locale.US);
        for (Entry entry : source) {
            if (mode != null && !mode.isEmpty() && !"all".equals(mode) && !mode.equals(entry.mode)) continue;
            if (kind != null && !kind.isEmpty() && !"all".equals(kind) && !kind.equals(entry.kind)) continue;
            if (needle.isEmpty()) {
                result.add(entry);
                continue;
            }
            String haystack = (entry.title + " " + entry.system + " " + entry.tags + " "
                    + entry.license + " " + entry.modeLabel).toLowerCase(Locale.US);
            if (haystack.contains(needle)) result.add(entry);
        }
        return result;
    }

    public static int countMultiplayer(Context context) {
        int count = 0;
        for (Entry entry : all(context)) {
            if (entry.isMultiplayer()) count++;
        }
        return count;
    }
}
