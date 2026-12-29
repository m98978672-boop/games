package com.skrepysh.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Автономное автообновление «Скрепыша» с GitHub Releases.
 *
 * Как работает: проверяем rolling-релиз skrepysh-latest (тот же, откуда качается
 * APK по прямой ссылке). В описании релиза CI пишет skrepyshVersionCode — сравниваем
 * со своим BuildConfig.VERSION_CODE. Если новее: сами скачиваем APK в фоне (служба
 * помощника проверяет не чаще раза в 6 часов, главный экран — при открытии) и кладём
 * уведомление «🔄 Обновление готово — нажми, чтобы установить».
 * Ставить поверх старой версии Android всё равно разрешает только после нажатия
 * пользователя (так устроена система без device-owner) — это одно касание.
 */
public class Updater {
    private static final String RELEASE_API =
            "https://api.github.com/repos/m98978672-boop/games/releases/tags/skrepysh-latest";
    private static final String UPDATE_CHANNEL = "skrepysh_updates";
    private static final int UPDATE_NOTIF_ID = 4202;
    private static final long CHECK_INTERVAL_MS = 6L * 60L * 60L * 1000L;

    public static class Info {
        public int code;
        public String name = "";
        public String apkUrl = "";
        public long size;
    }

    public interface Callback {
        /** apk != null — обновление уже скачано и ждёт установки. error: "skip" = троттлинг. */
        void onResult(Info info, File apk, String error);
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("skrepysh", Context.MODE_PRIVATE);
    }

    public static boolean isEnabled(Context c) {
        return prefs(c).getBoolean("auto_update", true);
    }

    /** Скачанный и ещё не установленный APK обновления, если он есть и новее текущего. */
    public static File pendingFile(Context c) {
        SharedPreferences p = prefs(c);
        int code = p.getInt("update_pending_code", 0);
        String path = p.getString("update_pending_path", "");
        if (code <= BuildConfig.VERSION_CODE || path == null || path.length() == 0) return null;
        File f = new File(path);
        return f.exists() && f.length() > 100000 ? f : null;
    }

    public static String pendingName(Context c) {
        return prefs(c).getString("update_pending_name", "");
    }

    public static void checkAsync(final Context ctx, final boolean force, final Callback cb) {
        final Context app = ctx.getApplicationContext();
        if (!force && !isEnabled(app)) {
            if (cb != null) cb.onResult(null, null, "skip");
            return;
        }
        long now = System.currentTimeMillis();
        long last = prefs(app).getLong("update_last_check_ms", 0);
        if (!force && last > 0 && now - last < CHECK_INTERVAL_MS) {
            if (cb != null) cb.onResult(null, pendingFile(app), "skip");
            return;
        }
        prefs(app).edit().putLong("update_last_check_ms", now).apply();
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    Info info = fetchLatest();
                    if (info == null) {
                        if (cb != null) cb.onResult(null, null, "GitHub не ответил");
                        return;
                    }
                    if (info.code <= BuildConfig.VERSION_CODE) {
                        if (cb != null) cb.onResult(info, null, null);
                        return;
                    }
                    File dest = updateFile(app);
                    long got = download(info.apkUrl, dest);
                    if (got < 100000 || (info.size > 0 && got != info.size)) {
                        if (cb != null) cb.onResult(info, null, "APK скачался битым, попробуем позже");
                        return;
                    }
                    prefs(app).edit()
                            .putInt("update_pending_code", info.code)
                            .putString("update_pending_name", info.name)
                            .putString("update_pending_path", dest.getAbsolutePath())
                            .apply();
                    notifyInstallReady(app, info, dest);
                    if (cb != null) cb.onResult(info, dest, null);
                } catch (Exception e) {
                    if (cb != null) cb.onResult(null, null, String.valueOf(e.getMessage()));
                }
            }
        }, "skrepysh-updater").start();
    }

    private static File updateFile(Context c) {
        File dir = new File(c.getCacheDir(), "updates");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return new File(dir, "skrepysh-update.apk");
    }

    private static Info fetchLatest() throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(RELEASE_API).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(20000);
        conn.setRequestProperty("Accept", "application/vnd.github+json");
        conn.setRequestProperty("User-Agent", "Skrepysh-Updater");
        int code = conn.getResponseCode();
        if (code != 200) return null;
        StringBuilder sb = new StringBuilder();
        BufferedReader r = new BufferedReader(new InputStreamReader(
                conn.getInputStream(), StandardCharsets.UTF_8));
        char[] buf = new char[4096];
        int n;
        while ((n = r.read(buf)) > 0) sb.append(buf, 0, n);
        r.close();
        JSONObject root = new JSONObject(sb.toString());
        String body = root.optString("body", "");
        Info info = new Info();
        Matcher mc = Pattern.compile("skrepyshVersionCode:\\s*(\\d+)").matcher(body);
        if (mc.find()) info.code = Integer.parseInt(mc.group(1));
        Matcher mn = Pattern.compile("skrepyshVersionName:\\s*([0-9A-Za-z.\\-]+)").matcher(body);
        if (mn.find()) info.name = mn.group(1);
        JSONArray assets = root.optJSONArray("assets");
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject a = assets.optJSONObject(i);
                if (a != null && "skrepysh.apk".equals(a.optString("name"))) {
                    info.apkUrl = a.optString("browser_download_url", "");
                    info.size = a.optLong("size", 0);
                }
            }
        }
        return info.apkUrl.length() > 0 ? info : null;
    }

    private static long download(String url, File dest) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(60000);
        conn.setRequestProperty("User-Agent", "Skrepysh-Updater");
        if (conn.getResponseCode() != 200) return -1;
        InputStream in = conn.getInputStream();
        FileOutputStream out = new FileOutputStream(dest);
        byte[] buf = new byte[16384];
        long total = 0;
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            total += n;
        }
        out.close();
        in.close();
        return total;
    }

    /** Intent установки скачанного APK поверх текущего (тот же ключ подписи — встанет легко). */
    public static Intent installIntent(Context c, File apk) {
        Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".files", apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return i;
    }

    private static void notifyInstallReady(Context c, Info info, File apk) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(
                    UPDATE_CHANNEL, "Обновления Скрепыша", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Автообновление Скрепыша: здесь лежит готовая новая версия APK.");
            nm.createNotificationChannel(ch);
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(c, 4242, installIntent(c, apk), flags);
        String ver = info.name.length() > 0 ? info.name : ("сборка " + info.code);
        Notification n = new NotificationCompat.Builder(c, UPDATE_CHANNEL)
                .setSmallIcon(R.drawable.ic_clippy_notification)
                .setContentTitle("🔄 Обновление Скрепыша готово: " + ver)
                .setContentText("Новая версия сама скачалась в фоне. Нажми, чтобы установить поверх старой.")
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .build();
        try { nm.notify(UPDATE_NOTIF_ID, n); } catch (Exception ignored) { }
    }

    /** Снимает уведомление об обновлении (после установки/отказа). */
    public static void clearPending(Context c) {
        prefs(c).edit()
                .putInt("update_pending_code", 0)
                .putString("update_pending_path", "")
                .apply();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(UPDATE_NOTIF_ID);
    }
}
