package com.pocketone.app.data;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.ArrayList;
import java.util.List;

/**
 * Память о том, что приложение скачало и поставило: игры и эмуляторы.
 * Нужна, чтобы после установки не искать иконку в телефоне — всё лежит
 * в разделе «Скачанное» и открывается оттуда.
 */
public final class Installed {

    private static final String PREFS = "pocket-one";
    private static final String KEY = "installed_apks";

    public static final class Item {
        public final String pkg;
        public final String title;
        public final boolean emulator;

        Item(String pkg, String title, boolean emulator) {
            this.pkg = pkg;
            this.title = title;
            this.emulator = emulator;
        }
    }

    private Installed() {
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static List<Item> all(Context context) {
        List<Item> items = new ArrayList<>();
        String raw = prefs(context).getString(KEY, "");
        if (raw == null || raw.isEmpty()) return items;
        for (String line : raw.split("\n")) {
            if (line.isEmpty()) continue;
            String[] parts = line.split("\\|", 3);
            if (parts.length < 2) continue;
            boolean emulator = parts.length > 2 && "1".equals(parts[2]);
            items.add(new Item(parts[0], parts[1], emulator));
        }
        return items;
    }

    /** Добавляет запись или обновляет название у уже известного пакета. */
    public static void remember(Context context, String pkg, String title, boolean emulator) {
        if (pkg == null || pkg.isEmpty()) return;
        String cleanTitle = title == null ? pkg : title.replace("|", " ").replace("\n", " ");
        List<Item> items = all(context);
        StringBuilder builder = new StringBuilder();
        boolean replaced = false;
        for (Item item : items) {
            String value = item.pkg.equals(pkg)
                    ? cleanTitle : item.title;
            boolean emu = item.pkg.equals(pkg) ? emulator : item.emulator;
            builder.append(item.pkg).append('|').append(value).append('|')
                    .append(emu ? "1" : "0").append('\n');
            if (item.pkg.equals(pkg)) replaced = true;
        }
        if (!replaced) {
            builder.append(pkg).append('|').append(cleanTitle).append('|')
                    .append(emulator ? "1" : "0").append('\n');
        }
        String value = builder.toString();
        if (value.equals(prefs(context).getString(KEY, ""))) return;   // без изменений — не пишем
        prefs(context).edit().putString(KEY, value).apply();
    }

    /** Убирает запись: игра удалена с телефона или пользователь почистил список. */
    public static void forget(Context context, String pkg) {
        if (pkg == null || pkg.isEmpty()) return;
        List<Item> items = all(context);
        StringBuilder builder = new StringBuilder();
        for (Item item : items) {
            if (item.pkg.equals(pkg)) continue;
            builder.append(item.pkg).append('|').append(item.title).append('|')
                    .append(item.emulator ? "1" : "0").append('\n');
        }
        String value = builder.toString();
        if (value.equals(prefs(context).getString(KEY, ""))) return;   // без изменений — не пишем
        prefs(context).edit().putString(KEY, value).apply();
    }

    /** Сколько из запомненного действительно стоит на телефоне. */
    public static int count(Context context) {
        int count = 0;
        for (Item item : all(context)) {
            if (Apps.findPackage(context, item.pkg, item.title) != null) count++;
        }
        return count;
    }
}
