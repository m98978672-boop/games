package com.pocketone.app.update;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.pocketone.app.BuildConfig;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Автообновление без веба: HTTPS-запрос к GitHub Releases API → APK → системный установщик.
 * Никакого WebView, HTML или встроенного браузера здесь нет.
 */
public final class Updater {

    public static final String OWNER = "m98978672-boop";
    public static final String REPO = "games";
    public static final String TAG_PREFIX = "pocket-one-v";
    private static final String API = "https://api.github.com/repos/" + OWNER + "/" + REPO + "/releases/latest";

    public interface Listener {
        void onResult(Update update, String error);
    }

    public static final class Update {
        public final String version;
        public final int versionCode;
        public final String apkUrl;
        public final long sizeBytes;

        Update(String version, int versionCode, String apkUrl, long sizeBytes) {
            this.version = version;
            this.versionCode = versionCode;
            this.apkUrl = apkUrl;
            this.sizeBytes = sizeBytes;
        }
    }

    private Updater() {
    }

    public static void check(Listener listener) {
        Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            Update update = null;
            String error = null;
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(API).openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(10000);
                connection.setRequestProperty("Accept", "application/vnd.github+json");
                connection.setRequestProperty("User-Agent", "PocketOne/" + BuildConfig.VERSION_NAME);
                int status = connection.getResponseCode();
                if (status != 200) {
                    error = "GitHub ответил " + status;
                } else {
                    StringBuilder body = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(
                            new InputStreamReader(connection.getInputStream(), "UTF-8"))) {
                        String line;
                        while ((line = reader.readLine()) != null) body.append(line);
                    }
                    update = parse(body.toString());
                }
            } catch (Exception e) {
                error = e.getClass().getSimpleName() + ": " + e.getMessage();
            } finally {
                if (connection != null) connection.disconnect();
            }
            final Update result = update;
            final String failure = error;
            main.post(() -> listener.onResult(result, failure));
        }, "pocket-one-updater").start();
    }

    private static Update parse(String json) throws Exception {
        JSONObject root = new JSONObject(json);
        String tag = root.optString("tag_name", "");
        if (!tag.startsWith(TAG_PREFIX)) return null;
        String version = tag.substring(TAG_PREFIX.length());
        int code = versionCode(version);
        if (code <= BuildConfig.VERSION_CODE) return null;

        JSONArray assets = root.optJSONArray("assets");
        if (assets == null) return null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.getJSONObject(i);
            String name = asset.optString("name", "");
            if (!name.toLowerCase(Locale.US).endsWith(".apk")) continue;
            return new Update(version, code, asset.optString("browser_download_url", ""),
                    asset.optLong("size", 0));
        }
        return null;
    }

    /** "1.2.3" -> 10203, чтобы сравнивать без парсинга в магазине */
    public static int versionCode(String version) {
        String[] parts = version.split("\\.");
        int major = parts.length > 0 ? safeInt(parts[0]) : 0;
        int minor = parts.length > 1 ? safeInt(parts[1]) : 0;
        int patch = parts.length > 2 ? safeInt(parts[2]) : 0;
        return major * 10000 + minor * 100 + patch;
    }

    private static int safeInt(String value) {
        try {
            return Integer.parseInt(value.replaceAll("[^0-9]", ""));
        } catch (Exception e) {
            return 0;
        }
    }

    public static File apkFile(Context context, String version) {
        File dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) return null;
        if (!dir.exists() && !dir.mkdirs()) return null;
        File file = new File(dir, "pocket-one-" + version + ".apk");
        if (file.exists()) {
            file = new File(dir, "pocket-one-" + version + "-" + System.currentTimeMillis() + ".apk");
        }
        return file;
    }

    /** Ставит APK в очередь DownloadManager; проверку завершения делает MainActivity. */
    /** Куда реально скачался APK: имя может отличаться, поэтому запоминаем. */
    public static File lastFile;

    public static long download(Context context, Update update) {
        File target = apkFile(context, update.version);
        if (target == null) return -1;
        lastFile = target;
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(update.apkUrl));
        request.setTitle("Pocket One " + update.version);
        request.setDescription("Обновление приложения");
        request.setMimeType("application/vnd.android.package-archive");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationUri(Uri.fromFile(target));
        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) return -1;
        return manager.enqueue(request);
    }

    public static void install(Context context, File apk) {
        if (!apk.exists()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !context.getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName()));
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(settingsIntent);
            return;
        }
        Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".files", apk);
        Intent install = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(install);
    }
}
