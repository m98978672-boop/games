package com.games.phoneskins;

import android.content.Context;
import android.content.res.AssetManager;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Файловый слой внешности телефона.
 *
 * Раскладка в filesDir приложения:
 *   skin/current/        — рабочая копия телефона (её грузит WebView):
 *                          index.html/style.css/app.js + файлы модов.
 *   skin/snapshots/<id>/ — ПОЛНЫЕ копии current/ на момент снимка
 *                          (код, текстуры, картинки — всё как было),
 *                          внутри лежит ещё и _state.json (тема/снимки веба).
 *   skin/state.json      — зеркало состояния веб-интерфейса.
 *   skin/packs.json      — пак модов, скачанный с GitHub при входе.
 *
 * Эталон factory/ внутри APK (assets/factory) модами НИКОГДА не трогается:
 * откат «к заводской» = переписать current/ из эталона байт-в-байт.
 * Сброс телефона не нужен и не используется.
 */
final class SkinFiles {

    private SkinFiles() {
    }

    static File skinRoot(Context c) {
        File d = new File(c.getFilesDir(), "skin");
        d.mkdirs();
        return d;
    }

    static File currentDir(Context c) {
        File d = new File(skinRoot(c), "current");
        d.mkdirs();
        return d;
    }

    private static File snapshotsDir(Context c) {
        File d = new File(skinRoot(c), "snapshots");
        d.mkdirs();
        return d;
    }

    static File stateFile(Context c) {
        return new File(skinRoot(c), "state.json");
    }

    static File packsFile(Context c) {
        return new File(skinRoot(c), "packs.json");
    }

    private static File bootVersionFile(Context c) {
        return new File(skinRoot(c), "boot-version.txt");
    }

    /**
     * Первый запуск / обновление приложения: рабочая папка собирается
     * из эталона в APK. При обнове приложения код и текстуры обновляются,
     * а снимки, паки и состояние темы (state.json) сохраняются.
     */
    static void ensureBootCopy(Context c) {
        try {
            File cur = currentDir(c);
            int stored = parseInt(readText(bootVersionFile(c)), 0);
            boolean need = stored != BuildConfig.VERSION_CODE
                    || !new File(cur, "index.html").exists();
            if (need) {
                copyAssets(c, "factory", cur);
                writeText(bootVersionFile(c), String.valueOf(BuildConfig.VERSION_CODE));
            }
        } catch (Exception ignored) {
            // Не удалось распаковать эталон — WebView покажет пустую страницу,
            // следующий запуск повторит попытку.
        }
    }

    /** Полная копия рабочей папки перед установкой мода. Возвращает id снимка. */
    static String snapshotCurrent(Context c) {
        try {
            String id = "snap-" + System.currentTimeMillis();
            File dest = new File(snapshotsDir(c), id);
            copyDir(currentDir(c), dest);
            File st = stateFile(c);
            if (st.exists()) {
                copyFile(st, new File(dest, "_state.json"));
            }
            return id;
        } catch (Exception e) {
            return "";
        }
    }

    /** Буквальный откат: вся папка снимка возвращается в current/ как была. */
    static boolean restoreSnapshot(Context c, String id) {
        try {
            if (id == null || id.contains("..") || id.contains("/") || id.contains("\\")) {
                return false;
            }
            File src = new File(snapshotsDir(c), id);
            if (!src.isDirectory()) {
                return false;
            }
            File cur = currentDir(c);
            deleteRecursively(cur);
            cur.mkdirs();
            copyDir(src, cur);
            File st = new File(src, "_state.json");
            if (st.exists()) {
                copyFile(st, stateFile(c));
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Заводская внешность: current/ целиком переписывается из эталона в APK. */
    static boolean factoryReset(Context c) {
        try {
            File cur = currentDir(c);
            deleteRecursively(cur);
            cur.mkdirs();
            copyAssets(c, "factory", cur);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // ---------- низкоуровневые помощники ----------

    static void writeText(File f, String s) {
        try (FileOutputStream o = new FileOutputStream(f)) {
            o.write(s.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
        }
    }

    static String readText(File f) {
        if (f == null || !f.exists()) {
            return "";
        }
        try (InputStream in = new FileInputStream(f)) {
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            copy(in, buf);
            return buf.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }

    private static int parseInt(String s, int dflt) {
        try {
            return Integer.parseInt(s.trim());
        } catch (Exception e) {
            return dflt;
        }
    }

    private static void copyAssets(Context c, String assetPath, File dest) throws IOException {
        AssetManager am = c.getAssets();
        String[] entries = am.list(assetPath);
        dest.mkdirs();
        if (entries != null && entries.length > 0) {
            for (String e : entries) {
                copyAssets(c, assetPath + "/" + e, new File(dest, e));
            }
        } else {
            try (InputStream in = am.open(assetPath);
                 FileOutputStream o = new FileOutputStream(dest)) {
                copy(in, o);
            }
        }
    }

    private static void copyDir(File src, File dest) throws IOException {
        dest.mkdirs();
        File[] files = src.listFiles();
        if (files == null) {
            return;
        }
        for (File f : files) {
            File d = new File(dest, f.getName());
            if (f.isDirectory()) {
                copyDir(f, d);
            } else {
                copyFile(f, d);
            }
        }
    }

    private static void copyFile(File src, File dest) throws IOException {
        try (InputStream in = new FileInputStream(src);
             FileOutputStream o = new FileOutputStream(dest)) {
            copy(in, o);
        }
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
    }

    private static void deleteRecursively(File f) {
        if (f == null || !f.exists()) {
            return;
        }
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) {
                for (File k : kids) {
                    deleteRecursively(k);
                }
            }
        }
        f.delete();
    }
}
