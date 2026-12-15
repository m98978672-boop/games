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
 * Скачивание эмуляторов прямо из GitHub Releases (там лежат официальные APK)
 * и установка их тем же путём, что и обновление приложения.
 *
 * Эмуляторы с открытым кодом и готовыми APK-ассетами:
 *   PPSSPP, DuckStation, Dolphin, melonDS, mGBA.
 * Где ассетов нет (AetherSX2, RetroArch) — приложение ведёт на официальную страницу.
 */
public final class EmulatorInstaller {

    /** пакет -> { репозиторий, подсказка для выбора ассета } */
    public static final Map<String, String[]> GITHUB_SOURCES = new LinkedHashMap<>();
    /** пакет -> официальная страница загрузки, если GitHub не подходит */
    public static final Map<String, String> FALLBACK_PAGES = new LinkedHashMap<>();

    static {
        GITHUB_SOURCES.put("org.ppsspp.ppsspp", new String[]{"hrydgard/ppsspp", "armeabi-v7a"});
        GITHUB_SOURCES.put("com.github.stenzek.duckstation", new String[]{"stenzek/duckstation", "arm64"});
        GITHUB_SOURCES.put("org.dolphinemu.dolphinemu", new String[]{"dolphin-emu/dolphin", "arm64"});
        GITHUB_SOURCES.put("me.magnum.melonds", new String[]{"melonDS-emu/melonDS", "arm64"});
        GITHUB_SOURCES.put("io.mgba.mgba", new String[]{"mgba-emu/mgba", "arm64"});

        FALLBACK_PAGES.put("xyz.aethersx2.android", "https://aethersx2.com/");
        FALLBACK_PAGES.put("com.retroarch", "https://www.retroarch.com/?page=platforms");
        FALLBACK_PAGES.put("org.mupen64plusae.v3.alpha", "https://www.mupen64plus-ae.org/");
    }

    public interface ApkListener {
        void onResult(String url, String version, String error);
    }

    private EmulatorInstaller() {
    }

    public static boolean hasGithubSource(String pkg) {
        return GITHUB_SOURCES.containsKey(pkg);
    }

    public static String fallbackPage(String pkg) {
        return FALLBACK_PAGES.get(pkg);
    }

    /** Ищет APK в последнем релизе репозитория (в фоновом потоке). */
    public static void resolveApk(String pkg, ApkListener listener) {
        String[] source = GITHUB_SOURCES.get(pkg);
        if (source == null) {
            listener.onResult(null, null, "для этого эмулятора нет APK на GitHub");
            return;
        }
        Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            String foundUrl = null;
            String version = null;
            String error = null;
            HttpURLConnection connection = null;
            try {
                URL url = new URL("https://api.github.com/repos/" + source[0] + "/releases/latest");
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestProperty("Accept", "application/vnd.github+json");
                connection.setRequestProperty("User-Agent", "PocketOne-emulator");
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
                    JSONObject release = new JSONObject(body.toString());
                    version = release.optString("tag_name", "").replaceFirst("^[vV]", "");
                    JSONArray assets = release.optJSONArray("assets");
                    String arm64 = null;
                    String anyApk = null;
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject asset = assets.getJSONObject(i);
                            String name = asset.optString("name", "");
                            if (!name.toLowerCase(Locale.US).endsWith(".apk")) continue;
                            String lower = name.toLowerCase(Locale.US);
                            if (anyApk == null) anyApk = asset.optString("browser_download_url");
                            if (arm64 == null && (lower.contains("arm64") || lower.contains("aarch64")
                                    || lower.contains("universal"))) {
                                arm64 = asset.optString("browser_download_url");
                            }
                        }
                    }
                    foundUrl = arm64 != null ? arm64 : anyApk;
                    if (foundUrl == null) error = "в релизе нет APK-файла";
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
        }, "pocket-one-emu").start();
    }

    public static File apkFile(Context context, String pkg, String version) {
        File dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) dir = context.getCacheDir();
        if (!dir.exists() && !dir.mkdirs()) dir = context.getCacheDir();
        String safeVersion = version == null || version.isEmpty() ? "latest" : version;
        return new File(dir, "emu-" + pkg + "-" + safeVersion + ".apk");
    }

    public static long download(Context context, String pkg, String url, String version) {
        File target = apkFile(context, pkg, version);
        if (target.exists() && !target.delete()) {
            target = new File(context.getCacheDir(), target.getName());
        }
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setTitle("Эмулятор " + pkg);
        request.setDescription("Скачивание с GitHub Releases");
        request.setMimeType("application/vnd.android.package-archive");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationUri(Uri.fromFile(target));
        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) return -1;
        return manager.enqueue(request);
    }
}
