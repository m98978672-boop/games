package com.pocketone.app.data;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/** Скачивание открытых ROM-сборок (.gba / .gb) и запуск их в эмуляторе. */
public final class RomInstaller {

    public interface Listener {
        void onResult(String url, String version, long size, String error);
    }

    public static File lastFile;

    private RomInstaller() {
    }

    private static String safe(String value) {
        if (value == null) return "rom";
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < value.length() && builder.length() < 40; i++) {
            char c = value.charAt(i);
            builder.append(Character.isLetterOrDigit(c) ? c : '-');
        }
        return builder.toString();
    }

    public static File romFile(Context context, RetroGames.Rom rom) {
        File dir = new File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "roms");
        if (!dir.exists() && !dir.mkdirs()) return null;
        return new File(dir, safe(rom.title) + "." + rom.extension);
    }

    /** Ищет в релизах файл нужного расширения (в фоновом потоке). */
    public static void resolve(final RetroGames.Rom rom, final Listener listener) {
        final Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            String foundUrl = null;
            String version = null;
            long size = 0;
            String error = null;
            HttpURLConnection connection = null;
            try {
                URL url = new URL("https://api.github.com/repos/" + rom.repo + "/releases?per_page=10");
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
                    String wanted = "." + rom.extension.toLowerCase(Locale.US);
                    String hint = rom.hint == null ? "" : rom.hint.toLowerCase(Locale.US);
                    for (int r = 0; r < releases.length() && foundUrl == null; r++) {
                        JSONObject release = releases.optJSONObject(r);
                        if (release == null) continue;
                        JSONArray assets = release.optJSONArray("assets");
                        if (assets == null) continue;
                        String any = null;
                        String byHint = null;
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject asset = assets.getJSONObject(i);
                            String name = asset.optString("name", "");
                            String lower = name.toLowerCase(Locale.US);
                            if (!lower.endsWith(wanted)) continue;
                            String download = asset.optString("browser_download_url");
                            if (any == null) {
                                any = download;
                                size = asset.optLong("size", 0);
                            }
                            if (!hint.isEmpty() && lower.contains(hint)) {
                                byHint = download;
                                size = asset.optLong("size", 0);
                            }
                        }
                        String candidate = byHint != null ? byHint : any;
                        if (candidate != null) {
                            foundUrl = candidate;
                            version = release.optString("tag_name", "");
                        }
                    }
                    if (foundUrl == null) error = "в релизах нет файла ." + rom.extension;
                }
            } catch (Exception e) {
                error = e.getClass().getSimpleName() + ": " + e.getMessage();
            } finally {
                if (connection != null) connection.disconnect();
            }
            final String urlResult = foundUrl;
            final String versionResult = version;
            final long sizeResult = size;
            final String errorResult = error;
            main.post(() -> listener.onResult(urlResult, versionResult, sizeResult, errorResult));
        }, "pocket-one-rom").start();
    }

    /** Ставит ROM в очередь загрузки. */
    public static long download(Context context, RetroGames.Rom rom, String url) {
        File target = romFile(context, rom);
        if (target == null) return -1;
        if (target.exists() && !target.delete()) {
            target = new File(target.getParentFile(), safe(rom.title) + "-"
                    + System.currentTimeMillis() + "." + rom.extension);
        }
        android.app.DownloadManager.Request request =
                new android.app.DownloadManager.Request(Uri.parse(url));
        request.setTitle(rom.title);
        request.setDescription("Pocket One · ROM для " + rom.system);
        request.setNotificationVisibility(
                android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationUri(Uri.fromFile(target));
        android.app.DownloadManager manager = (android.app.DownloadManager)
                context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) return -1;
        lastFile = target;
        return manager.enqueue(request);
    }

    /** Отдаёт файл эмулятору; если его нет — предлагаем установить. */
    public static boolean open(Context context, File file, RetroGames.Rom rom) {
        if (file == null || !file.exists()) return false;
        try {
            Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".files", file);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/octet-stream");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            intent.setPackage(rom.emulator.equals("SkyEmu") ? "org.libsdl.app" : null);
            context.startActivity(intent);
            return true;
        } catch (Exception e) {
            try {
                Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".files", file);
                Intent fallback = new Intent(Intent.ACTION_VIEW);
                fallback.setDataAndType(uri, "application/octet-stream");
                fallback.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(Intent.createChooser(fallback, "Открыть ROM"));
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }
}
