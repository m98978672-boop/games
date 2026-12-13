package com.games.phoneskins;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Хранилище тем, снимков и раскладки рабочего экрана (filesDir/skin/).
 *
 *  themes/current.json        — активная тема (внешность)
 *  themes/custom/<id>.json    — свои моды пользователя
 *  themes/snapshots/<ts>.json — снимки тем перед установками и откатами
 *  wallpapers/                — файлы обоев-картинок тем
 *  snapshots-wp/<ts>.jpg      — копии обоев снимков
 *  layout.json                — раскладка: порядок на экране, док, папки, скрытые
 *
 * Снимок хранит тему целиком (+ файл обоев, если тема картинкой):
 * откат восстанавливает и то, и другое — внешность как была.
 */
final class ThemeStore {

    private final Context ctx;

    ThemeStore(Context c) {
        this.ctx = c.getApplicationContext();
    }

    static File skinRoot(Context c) {
        File d = new File(c.getFilesDir(), "skin");
        d.mkdirs();
        return d;
    }

    private File themesDir() {
        File d = new File(skinRoot(ctx), "themes");
        d.mkdirs();
        return d;
    }

    private File customDir() {
        File d = new File(themesDir(), "custom");
        d.mkdirs();
        return d;
    }

    private File snapshotsDir() {
        File d = new File(themesDir(), "snapshots");
        d.mkdirs();
        return d;
    }

    File wallpapersDir() {
        File d = new File(skinRoot(ctx), "wallpapers");
        d.mkdirs();
        return d;
    }

    // ---------- текущая тема ----------

    Theme loadCurrent() {
        String text = readText(new File(themesDir(), "current.json"));
        if (text == null || text.isEmpty()) {
            return Presets.factory();
        }
        try {
            return Theme.fromJsonString(text);
        } catch (Exception e) {
            return Presets.factory();
        }
    }

    void saveCurrent(Theme t) {
        writeText(new File(themesDir(), "current.json"), t.toJson().toString());
    }

    // ---------- свои моды ----------

    List<Theme> listCustom() {
        List<Theme> out = new ArrayList<>();
        File[] files = customDir().listFiles();
        if (files != null) {
            java.util.Arrays.sort(files, new java.util.Comparator<File>() {
                @Override public int compare(File a, File b) { return a.getName().compareTo(b.getName()); }
            });
            for (File f : files) {
                try {
                    Theme t = Theme.fromJsonString(readText(f));
                    t.builtin = false;
                    out.add(t);
                } catch (Exception ignored) {
                }
            }
        }
        return out;
    }

    void saveCustom(Theme t) {
        writeText(new File(customDir(), t.id + ".json"), t.toJson().toString());
    }

    Theme customById(String id) {
        for (Theme t : listCustom()) {
            if (t.id.equals(id)) return t;
        }
        return null;
    }

    // ---------- снимки тем ----------

    static class Snapshot {
        String id;
        long at;
        String label;
        String themeName;
        String themeId;
    }

    /** Снимок текущей темы (+ копия файла обоев). Возвращает id снимка. */
    String snapshotCurrent(String label) {
        try {
            Theme cur = loadCurrent();
            long ts = System.currentTimeMillis();
            String id = String.valueOf(ts);
            JSONObject snap = new JSONObject();
            snap.put("at", ts);
            snap.put("label", label != null ? label : ("Перед «" + cur.name + "»"));
            Theme storeTheme = cur.copy();
            if ("image".equals(cur.wallpaperType) && cur.wallpaperFile != null && !cur.wallpaperFile.isEmpty()) {
                File src = new File(wallpapersDir(), cur.wallpaperFile);
                if (src.exists()) {
                    File dstDir = new File(skinRoot(ctx), "snapshots-wp");
                    dstDir.mkdirs();
                    String copyName = id + "-" + src.getName();
                    copyFile(src, new File(dstDir, copyName));
                    storeTheme.wallpaperFile = "snapshots-wp/" + copyName;
                }
            }
            snap.put("theme", storeTheme.toJson());
            writeText(new File(snapshotsDir(), id + ".json"), snap.toString());
            pruneSnapshots();
            return id;
        } catch (Exception e) {
            return null;
        }
    }

    List<Snapshot> listSnapshots() {
        List<Snapshot> out = new ArrayList<>();
        File[] files = snapshotsDir().listFiles();
        if (files != null) {
            java.util.Arrays.sort(files, new java.util.Comparator<File>() {
                @Override public int compare(File a, File b) { return b.getName().compareTo(a.getName()); }
            });
            for (File f : files) {
                try {
                    JSONObject o = new JSONObject(readText(f));
                    Snapshot s = new Snapshot();
                    s.id = f.getName().replace(".json", "");
                    s.at = o.optLong("at", 0);
                    s.label = o.optString("label", "");
                    JSONObject th = o.optJSONObject("theme");
                    if (th != null) {
                        s.themeName = th.optString("name", "?");
                        s.themeId = th.optString("id", "?");
                    }
                    out.add(s);
                } catch (Exception ignored) {
                }
            }
        }
        return out;
    }

    /** Восстановить тему из снимка целиком (тема + файл обоев). */
    Theme restoreSnapshot(String id) {
        try {
            File f = new File(snapshotsDir(), id + ".json");
            JSONObject o = new JSONObject(readText(f));
            JSONObject th = o.optJSONObject("theme");
            Theme t = Theme.fromJson(th);
            if ("image".equals(t.wallpaperType) && t.wallpaperFile != null && t.wallpaperFile.contains("/")) {
                File src = new File(skinRoot(ctx), t.wallpaperFile);
                if (src.exists()) {
                    String name = "restored-" + id + "-" + src.getName().replaceAll("^\\d+-", "");
                    copyFile(src, new File(wallpapersDir(), name));
                    t.wallpaperFile = name;
                }
            }
            saveCurrent(t);
            return t;
        } catch (Exception e) {
            return null;
        }
    }

    private void pruneSnapshots() {
        File[] files = snapshotsDir().listFiles();
        if (files == null || files.length <= 10) return;
        java.util.Arrays.sort(files, new java.util.Comparator<File>() {
            @Override public int compare(File a, File b) { return a.getName().compareTo(b.getName()); }
        });
        for (int i = 0; i < files.length - 10; i++) {
            files[i].delete();
        }
    }

    // ---------- раскладка рабочего экрана ----------

    static class Folder {
        String id;
        String name;
        List<String> apps = new ArrayList<>();
    }

    static class LayoutState {
        List<String> home = new ArrayList<>();   // ключи приложений и "folder:<id>" по порядку
        List<String> dock = new ArrayList<>();   // ключи ("app:..." без префикса — просто key) и folder:
        Map<String, Folder> folders = new LinkedHashMap<>();
        Set<String> hidden = new HashSet<>();

        JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("home", new JSONArray(home));
                o.put("dock", new JSONArray(dock));
                JSONObject fs = new JSONObject();
                for (Folder f : folders.values()) {
                    JSONObject fj = new JSONObject();
                    fj.put("name", f.name);
                    fj.put("apps", new JSONArray(f.apps));
                    fs.put(f.id, fj);
                }
                o.put("folders", fs);
                o.put("hidden", new JSONArray(new ArrayList<>(hidden)));
            } catch (Exception ignored) {
            }
            return o;
        }

        static LayoutState fromJson(JSONObject o) {
            LayoutState l = new LayoutState();
            if (o == null) return l;
            l.home = stringList(o.optJSONArray("home"));
            l.dock = stringList(o.optJSONArray("dock"));
            JSONObject fs = o.optJSONObject("folders");
            if (fs != null) {
                java.util.Iterator<String> it = fs.keys();
                while (it.hasNext()) {
                    String fid = it.next();
                    JSONObject fj = fs.optJSONObject(fid);
                    Folder f = new Folder();
                    f.id = fid;
                    f.name = fj != null ? fj.optString("name", "Папка") : "Папка";
                    f.apps = fj != null ? stringList(fj.optJSONArray("apps")) : new ArrayList<String>();
                    l.folders.put(fid, f);
                }
            }
            l.hidden = new HashSet<>(stringList(o.optJSONArray("hidden")));
            return l;
        }

        private static List<String> stringList(JSONArray a) {
            List<String> out = new ArrayList<>();
            if (a != null) {
                for (int i = 0; i < a.length(); i++) out.add(a.optString(i));
            }
            return out;
        }

        /** Заводская раскладка: все приложения по алфавиту, док — звонки/сообщения/камера/браузер, если есть. */
        static LayoutState defaults(List<AppRepository.AppItem> apps) {
            LayoutState l = new LayoutState();
            String[] dockHints = {"dialer", "phone", "messaging", "telegram", "whatsapp", "camera", "browser", "chrome", "firefox"};
            for (String hint : dockHints) {
                if (l.dock.size() >= 4) break;
                for (AppRepository.AppItem a : apps) {
                    if (a.pkg.toLowerCase().contains(hint) && !l.dock.contains(a.key)) {
                        l.dock.add(a.key);
                        break;
                    }
                }
            }
            if (l.dock.size() < 4) {
                for (AppRepository.AppItem a : apps) {
                    if (l.dock.size() >= 4) break;
                    if (!l.dock.contains(a.key)) l.dock.add(a.key);
                }
            }
            for (AppRepository.AppItem a : apps) {
                if (!l.dock.contains(a.key)) l.home.add(a.key);
            }
            return l;
        }

        /** Подмешать новые установленные приложения и вычистить пропавшие. */
        void reconcile(List<AppRepository.AppItem> apps, Set<String> knownKeys) {
            home.removeAll(java.util.Collections.singleton(null));
            // Убрать ключи несуществующих приложений (кроме folder:)
            home.removeIf(k -> !k.startsWith("folder:") && !knownKeys.contains(k));
            dock.removeIf(k -> !k.startsWith("folder:") && !knownKeys.contains(k));
            for (Folder f : folders.values()) {
                f.apps.removeIf(k -> !knownKeys.contains(k));
            }
            hidden.retainAll(knownKeys);
            // Новые приложения — в конец рабочего экрана.
            Set<String> placed = new HashSet<>();
            placed.addAll(home);
            placed.addAll(dock);
            placed.addAll(hidden);
            for (Folder f : folders.values()) placed.addAll(f.apps);
            for (AppRepository.AppItem a : apps) {
                if (!placed.contains(a.key)) home.add(a.key);
            }
        }
    }

    LayoutState loadLayout(List<AppRepository.AppItem> apps) {
        LayoutState l;
        String text = readText(layoutFile());
        if (text == null || text.isEmpty()) {
            l = LayoutState.defaults(apps);
        } else {
            try {
                l = LayoutState.fromJson(new JSONObject(text));
                if (l.home.isEmpty() && l.dock.isEmpty() && !apps.isEmpty()) {
                    l = LayoutState.defaults(apps);
                }
            } catch (Exception e) {
                l = LayoutState.defaults(apps);
            }
        }
        Set<String> known = new HashSet<>();
        for (AppRepository.AppItem a : apps) known.add(a.key);
        l.reconcile(apps, known);
        return l;
    }

    void saveLayout(LayoutState l) {
        writeText(layoutFile(), l.toJson().toString());
    }

    private File layoutFile() {
        return new File(skinRoot(ctx), "layout.json");
    }

    // ---------- файлы ----------

    static void writeText(File f, String s) {
        try (FileOutputStream o = new FileOutputStream(f)) {
            o.write(s.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
        }
    }

    static String readText(File f) {
        if (f == null || !f.exists()) return "";
        try (FileInputStream in = new FileInputStream(f)) {
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) buf.write(b, 0, n);
            return buf.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }

    static void copyFile(File src, File dst) throws java.io.IOException {
        try (FileInputStream in = new FileInputStream(src);
             FileOutputStream out = new FileOutputStream(dst)) {
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) out.write(b, 0, n);
        }
    }

    static List<String> sortedSnapshotIdsNewestFirst(List<Snapshot> snaps) {
        List<String> ids = new ArrayList<>();
        for (Snapshot s : snaps) ids.add(s.id);
        Collections.sort(ids, Collections.reverseOrder());
        return ids;
    }

    // ---------- PIN нашего экрана блокировки ----------

    static boolean hasPin(android.content.Context c) {
        return c.getSharedPreferences("shell_prefs", android.content.Context.MODE_PRIVATE)
                .contains("lock_pin_hash");
    }

    static void setPin(android.content.Context c, String pin) {
        c.getSharedPreferences("shell_prefs", android.content.Context.MODE_PRIVATE)
                .edit().putString("lock_pin_hash", sha256(pin)).apply();
    }

    static void clearPin(android.content.Context c) {
        c.getSharedPreferences("shell_prefs", android.content.Context.MODE_PRIVATE)
                .edit().remove("lock_pin_hash").apply();
    }

    static boolean checkPin(android.content.Context c, String pin) {
        String stored = c.getSharedPreferences("shell_prefs", android.content.Context.MODE_PRIVATE)
                .getString("lock_pin_hash", "");
        return stored != null && !stored.isEmpty() && stored.equals(sha256(pin));
    }

    private static String sha256(String text) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }
}
