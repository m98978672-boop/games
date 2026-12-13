package com.games.phoneskins;

import android.content.Context;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Comparator;

/**
 * Файловое хранилище состояния внешности (НЕ кода телефона).
 *
 * Сам телефон (index.html/style.css/app.js, картинки и текстуры)
 * живёт внутри APK как assets/factory/ и отдаётся WebView нативно
 * через WebViewAssetLoader (см. MainActivity) — моды его никогда
 * не меняют и не могут изменить: мод — это JSON-тема в состоянии веба.
 * Поэтому «откат к заводской» буквален: заводские код и текстуры —
 * это всегда файлы из APK, а откатить нужно только состояние.
 *
 * Раскладка в filesDir приложения:
 *   skin/state.json          — зеркало состояния веб-интерфейса
 *                              (тема, свои моды, список снимков).
 *   skin/packs.json          — пак модов, скачанный с GitHub при входе.
 *   skin/snapshots/<id>/     — снимки состояния на момент установки мода:
 *                              state.json (+ packs.json, если был).
 *                              Восстановление снимка = вернуть эти файлы
 *                              и перегрузить интерфейс с темой снимка.
 */
final class SkinFiles {

    private static final int MAX_SNAPSHOTS = 10;

    private SkinFiles() {
    }

    static File skinRoot(Context c) {
        File d = new File(c.getFilesDir(), "skin");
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

    /** Снимок состояния перед установкой мода; возвращает id или "". */
    static String snapshotState(Context c) {
        try {
            String id = "snap-" + System.currentTimeMillis();
            File dest = new File(snapshotsDir(c), id);
            dest.mkdirs();
            File st = stateFile(c);
            if (st.exists()) {
                copyFile(st, new File(dest, "state.json"));
            }
            File pk = packsFile(c);
            if (pk.exists()) {
                copyFile(pk, new File(dest, "packs.json"));
            }
            pruneSnapshots(c);
            return id;
        } catch (Exception e) {
            return "";
        }
    }

    /** Восстановить состояние из снимка целиком (файлы состояния назад). */
    static boolean restoreState(Context c, String id) {
        try {
            if (id == null || id.contains("..") || id.contains("/") || id.contains("\\")) {
                return false;
            }
            File src = new File(snapshotsDir(c), id);
            if (!src.isDirectory()) {
                return false;
            }
            File st = new File(src, "state.json");
            if (st.exists()) {
                copyFile(st, stateFile(c));
            }
            File pk = new File(src, "packs.json");
            if (pk.exists()) {
                copyFile(pk, packsFile(c));
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Заводская внешность: состояние темы сбрасывается к исходному
     * (веб-интерфейс после этого стартует с заводской темой, а код
     * и текстуры берутся из неизменяемых ассетов APK). Снимки
     * сохраняются — откат на прошлый мод остаётся возможным.
     * Сброс телефона не используется.
     */
    static boolean factoryReset(Context c) {
        try {
            stateFile(c).delete();
            packsFile(c).delete();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static void pruneSnapshots(Context c) {
        File[] dirs = snapshotsDir(c).listFiles();
        if (dirs == null || dirs.length <= MAX_SNAPSHOTS) {
            return;
        }
        Arrays.sort(dirs, new Comparator<File>() {
            @Override
            public int compare(File a, File b) {
                return a.getName().compareTo(b.getName());
            }
        });
        for (int i = 0; i < dirs.length - MAX_SNAPSHOTS; i++) {
            deleteRecursively(dirs[i]);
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

    private static void copyFile(File src, File dest) throws java.io.IOException {
        try (InputStream in = new FileInputStream(src);
             FileOutputStream o = new FileOutputStream(dest)) {
            copy(in, o);
        }
    }

    private static void copy(InputStream in, OutputStream out) throws java.io.IOException {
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
