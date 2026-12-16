package com.pocketone.app.data;

import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Одно нажатие — одна загрузка. Никаких страниц и браузеров:
 * приложение спрашивает GitHub Releases, берёт .apk из последнего релиза,
 * кладёт его через DownloadManager и сразу предлагает установку.
 *
 * Здесь только проекты, которые реально выкладывают APK в GitHub Releases:
 *   ARMSX2 (PlayStation 2), Vita3K (PS Vita), SkyEmu (GBA / NDS / 3DS),
 *   Flycast (Dreamcast), Azahar (3DS)
 * плюс игры из GitHubGames.
 */
public final class EmulatorInstaller {

    public interface ApkListener {
        void onResult(String url, String version, String error);
    }

    /** пакет -> { репозиторий, подсказка для выбора ассета } */
    public static final Map<String, String[]> SOURCES = new LinkedHashMap<>();

    /** кэш уже найденных ссылок: репозиторий -> {url, версия} */
    private static final Map<String, String[]> RESOLVED = new LinkedHashMap<>();

    static {
        SOURCES.put("com.armsx2", new String[]{"ARMSX2/ARMSX2", "Android-arm64"});
        SOURCES.put("org.vita3k.emulator", new String[]{"Vita3K/Vita3K", "android-latest"});
        SOURCES.put("org.libsdl.app", new String[]{"skylersaleh/SkyEmu", "Android"});
        SOURCES.put("com.flycast.emulator", new String[]{"flyinghead/flycast", "flycast-"});
        SOURCES.put("org.azahar_emu.azahar", new String[]{"azahar-emu/azahar", "vanilla"});
    }

    private EmulatorInstaller() {
    }

    public static boolean hasSource(String pkg) {
        return SOURCES.containsKey(pkg);
    }

    public static void resolveApk(String pkg, ApkListener listener) {
        String[] source = SOURCES.get(pkg);
        if (source == null) {
            listener.onResult(null, null, "для этого пакета нет APK в GitHub");
            return;
        }
        resolve(source[0], source[1], pkg, listener);
    }

    /** Больше этого не качаем: обещали игры до 100 МБ. */
    public static final long MAX_APK_BYTES = 100L * 1024 * 1024;

    /** Ищет APK в релизах репозитория (в фоновом потоке). */
    public static void resolve(String repo, String hint, String pkg, ApkListener listener) {
        String[] cached = RESOLVED.get(repo + "|" + hint);
        if (cached != null) {
            listener.onResult(cached[0], cached[1], null);
            return;
        }
        Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            String foundUrl = null;
            String version = null;
            String error = null;
            HttpURLConnection connection = null;
            try {
                URL url = new URL("https://api.github.com/repos/" + repo + "/releases?per_page=10");
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestProperty("Accept", "application/vnd.github+json");
                connection.setRequestProperty("User-Agent", "PocketOne");
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(10000);
                if (connection.getResponseCode() != 200) {
                    error = "GitHub ответил " + connection.getResponseCode();
                } else {
                    StringBuilder body = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(
                            new InputStreamReader(connection.getInputStream(), "UTF-8"))) {
                        String line;
                        while ((line = reader.readLine()) != null) body.append(line);
                    }
                    JSONArray releases = new JSONArray(body.toString());
                    String wanted = hint == null ? "" : hint.toLowerCase(Locale.US);
                    // свежий релиз может быть без APK (например, только desktop) — смотрим до 10 назад
                    for (int r = 0; r < releases.length() && foundUrl == null; r++) {
                        JSONObject release = releases.optJSONObject(r);
                        if (release == null) continue;
                        String tag = release.optString("tag_name", "").replaceFirst("^[vV]", "");
                        JSONArray assets = release.optJSONArray("assets");
                        String byHint = null;
                        String byArch = null;
                        String anyApk = null;
                        if (assets != null) {
                            for (int i = 0; i < assets.length(); i++) {
                                JSONObject asset = assets.getJSONObject(i);
                                String name = asset.optString("name", "");
                                String lower = name.toLowerCase(Locale.US);
                                if (!lower.endsWith(".apk")) continue;
                                long size = asset.optLong("size", 0);
                                if (size > MAX_APK_BYTES) continue;   // слишком тяжёлый APK
                                String download = asset.optString("browser_download_url");
                                if (anyApk == null) anyApk = download;
                                if (byHint == null && !wanted.isEmpty() && lower.contains(wanted)) {
                                    byHint = download;
                                }
                                if (byArch == null && (lower.contains("arm64") || lower.contains("aarch64")
                                        || lower.contains("universal") || lower.contains("signed"))) {
                                    byArch = download;
                                }
                            }
                        }
                        String candidate = byHint != null ? byHint : byArch != null ? byArch : anyApk;
                        if (candidate != null) {
                            foundUrl = candidate;
                            version = tag;
                        }
                    }
                    if (foundUrl == null) error = "в релизах нет APK-файла";
                    if (foundUrl != null) {
                        RESOLVED.put(repo + "|" + hint, new String[]{foundUrl, version});
                    }
                }
            } catch (Exception e) {
                error = e.getClass().getSimpleName() + ": " + e.getMessage();
            } finally {
                if (connection != null) connection.disconnect();
            }
            final String resultUrl = foundUrl;
            final String resultVersion = version;
            final String failure = error;
            main.post(() -> listener.onResult(resultUrl, resultVersion, failure));
        }, "pocket-one-apk").start();
    }

    public static File apkFile(Context context, String pkg, String version) {
        File dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) return null;
        if (!dir.exists() && !dir.mkdirs()) return null;
        String safeVersion = version == null || version.isEmpty() ? "latest" : version;
        return new File(dir, "pkg-" + pkg + "-" + safeVersion + ".apk");
    }

    /** Куда реально скачался APK (DownloadManager не перезаписывает файлы). */
    public static File lastFile;

    /** Ставим загрузку в очередь сразу, без промежуточных экранов. */
    public static long download(Context context, String pkg, String title, String url, String version) {
        File target = apkFile(context, pkg, version);
        if (target == null) return -1;
        if (target.exists()) {
            // DownloadManager не перезаписывает файлы — берём новое имя
            target = new File(target.getParentFile(),
                    target.getName().replace(".apk", "-" + System.currentTimeMillis() + ".apk"));
        }
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setTitle(title);
        request.setDescription("Pocket One · загрузка APK");
        request.setMimeType("application/vnd.android.package-archive");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationUri(Uri.fromFile(target));
        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) return -1;
        lastFile = target;
        return manager.enqueue(request);
    }
}
