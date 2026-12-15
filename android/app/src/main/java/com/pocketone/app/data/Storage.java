package com.pocketone.app.data;

import android.net.Uri;
import android.os.Environment;
import android.os.StatFs;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Учёт места: сколько занимают игры, сколько свободно и сколько влезает
 * в лимит 60 ГБ. Ничего не скачивает — только считает и подсказывает,
 * где хранить (внутренняя память / SD / выбранная через SAF папка).
 */
public final class Storage {

    /** Лимит библиотеки, как договорились: 60 ГБ. */
    public static final long BUDGET_BYTES = 60L * 1024L * 1024L * 1024L;
    public static final String BUDGET_LABEL = "60 ГБ";

    private Storage() {
    }

    public static long freeBytes() {
        try {
            File root = Environment.getExternalStorageDirectory();
            StatFs stat = new StatFs(root.getAbsolutePath());
            return stat.getAvailableBytes();
        } catch (Exception e) {
            return 0L;
        }
    }

    public static long totalBytesOnDevice() {
        try {
            File root = Environment.getExternalStorageDirectory();
            StatFs stat = new StatFs(root.getAbsolutePath());
            return stat.getTotalBytes();
        } catch (Exception e) {
            return 0L;
        }
    }

    public static long gamesBytes(List<GameLibrary.Game> games) {
        long sum = 0L;
        for (GameLibrary.Game game : games) sum += Math.max(0L, game.sizeBytes);
        return sum;
    }

    /** Игры, которые влезают в лимит 60 ГБ: всё, что сверх — не попадает в оболочку. */
    public static List<GameLibrary.Game> withinBudget(List<GameLibrary.Game> games, long capBytes) {
        List<GameLibrary.Game> result = new ArrayList<>();
        long used = 0L;
        for (GameLibrary.Game game : games) {
            long size = Math.max(0L, game.sizeBytes);
            if (used + size > capBytes) continue;
            result.add(game);
            used += size;
        }
        return result;
    }

    /** Человеческая подпись места: путь SAF-папки или «внутренняя память». */
    public static String locationLabel(Uri tree) {
        if (tree == null) return "внутренняя память (авто)";
        String raw = tree.getLastPathSegment();
        if (raw == null) return "выбранная папка";
        String path = raw.replace("primary:", "").replace("home:", "");
        if (path.startsWith(":")) path = path.substring(1);
        if (path.isEmpty()) return "выбранная папка";
        return path;
    }

    public static String human(long bytes) {
        if (bytes <= 0) return "0 ГБ";
        double gb = bytes / (1024.0 * 1024.0 * 1024.0);
        if (gb >= 1) return String.format(Locale.US, "%.1f ГБ", gb);
        double mb = bytes / (1024.0 * 1024.0);
        return String.format(Locale.US, "%.0f МБ", mb);
    }

    public static String summary(int visible, int found, long used) {
        return visible + " из " + found + " игр · " + human(used) + " из " + BUDGET_LABEL;
    }
}
