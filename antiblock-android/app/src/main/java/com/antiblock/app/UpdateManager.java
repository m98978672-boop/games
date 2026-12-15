package com.antiblock.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.widget.Button;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Обновление приложения прямо с GitHub.
 *
 * При запуске (раз в 6 часов) и по кнопке в меню спрашиваем список релизов
 * репозитория, сравниваем версии, качаем APK и показываем системный
 * установщик. Все сборки подписаны одним ключом, поэтому обновление
 * ставится поверх старой версии, без удаления.
 *
 * Android не даёт установить APK молча: последний шаг всегда подтверждает
 * человек. Всё до него приложение делает само.
 */
final class UpdateManager {

    private static final String TAG = "AntiblockUpdate";
    private static final String PREFS = "antiblock_updates";
    private static final String KEY_LAST_CHECK = "last_check";
    private static final String KEY_DOWNLOAD_ID = "download_id";
    private static final String KEY_PENDING_PATH = "pending_path";
    private static final String KEY_PENDING_VERSION = "pending_version";
    private static final String KEY_INSTALL_SHOWN = "install_shown";
    private static final String KEY_WAITING_PERMISSION = "waiting_permission";
    private static final long CHECK_INTERVAL_MS = 6L * 60L * 60L * 1000L;
    /** После неудачной проверки (сеть отвалилась) повторяем не через 6 часов, а через полчаса. */
    private static final long RETRY_INTERVAL_MS = 30L * 60L * 1000L;
    private static final long NO_DOWNLOAD = -1L;
    private static final String FILE_PREFIX = "antiblock-update-";

    private final Activity activity;
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private boolean checking;
    private boolean released;

    /**
     * Пока идёт загрузка, раз в две секунды смотрим, не закончилась ли она.
     * Оповещение DownloadManager на новых Android не всегда доходит до
     * незарегистрированного на экспорт получателя, поэтому не полагаемся на него.
     */
    private final Runnable watchDownload = new Runnable() {
        @Override
        public void run() {
            long id = prefs.getLong(KEY_DOWNLOAD_ID, NO_DOWNLOAD);
            if (released || id == NO_DOWNLOAD || prefs.getBoolean(KEY_INSTALL_SHOWN, false)) return;
            int status = downloadStatus(id);
            if (status == DownloadManager.STATUS_SUCCESSFUL || status == DownloadManager.STATUS_FAILED) {
                onDownloadFinished(id);
                return;
            }
            main.postDelayed(this, 2000L);
        }
    };

    UpdateManager(Activity activity) {
        this.activity = activity;
        this.prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String pendingVersion = prefs.getString(KEY_PENDING_VERSION, null);
        if (pendingVersion != null && UpdateLogic.compare(pendingVersion, BuildConfig.VERSION_NAME) <= 0) {
            // Обновление уже стоит (или файл остался от прошлой версии) — убираем.
            clearPending();
        }
        cleanOldFiles();
    }

    /** Тихая проверка при запуске: не чаще раза в 6 часов. */
    void checkAuto() {
        long last = prefs.getLong(KEY_LAST_CHECK, 0L);
        long elapsed = System.currentTimeMillis() - last;
        // Часы могли перевести назад: отрицательный интервал считаем «пора проверять».
        if (last > 0L && elapsed >= 0L && elapsed < CHECK_INTERVAL_MS) return;
        startCheck(false);
    }

    /** Проверка по кнопке в меню: всегда говорит результат. */
    void checkManual() {
        if (checking) return;
        toast(activity.getString(R.string.update_checking));
        startCheck(true);
    }

    /** Вызывается, когда приложение снова на экране. */
    void onResume() {
        if (prefs.getBoolean(KEY_WAITING_PERMISSION, false) && canRequestInstall()) {
            prefs.edit().putBoolean(KEY_WAITING_PERMISSION, false).apply();
            installPending();
            return;
        }
        long id = prefs.getLong(KEY_DOWNLOAD_ID, NO_DOWNLOAD);
        if (id == NO_DOWNLOAD || prefs.getBoolean(KEY_INSTALL_SHOWN, false)) return;
        // Загрузка могла закончиться, пока приложение было закрыто.
        int status = downloadStatus(id);
        if (status == DownloadManager.STATUS_SUCCESSFUL) {
            installPending();
        } else if (status == DownloadManager.STATUS_FAILED) {
            Log.w(TAG, "download failed while away, id=" + id);
            toast(activity.getString(R.string.update_download_failed));
            clearPending();
        } else {
            watchDownloads(); // ещё качается
        }
    }

    /** Приложение ушло с экрана: опрос останавливаем, чтобы не открывать установщик из фона. */
    void onPause() {
        main.removeCallbacks(watchDownload);
    }

    void release() {
        released = true;
        main.removeCallbacks(watchDownload);
        io.shutdownNow();
    }

    private void watchDownloads() {
        main.removeCallbacks(watchDownload);
        main.postDelayed(watchDownload, 2000L);
    }

    private void startCheck(final boolean manual) {
        checking = true;
        io.execute(new Runnable() {
            @Override
            public void run() {
                final Result result = fetchLatest();
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        checking = false;
                        if (released) return;
                        onChecked(result, manual);
                    }
                });
            }
        });
    }

    /** Спрашивает у GitHub последний релиз с нашим APK. */
    private Result fetchLatest() {
        Result api = fetchFromApi();
        if (api.error == null && api.apk != null) return api;
        // API мог упереться в лимит запросов, а наш релиз — уйти на дальние
        // страницы: тогда спрашиваем список меток у git-сервера, там лимитов нет.
        if (api.error != null) Log.i(TAG, "API не ответил (" + api.error + "), пробуем список меток");
        else Log.i(TAG, "в первых страницах API нашего релиза нет, пробуем список меток");
        Result refs = fetchFromRefs();
        if (refs.error == null && refs.apk != null) return refs;
        // Метки не помогли: говорим то, что известно про API.
        if (api.error != null) return api;
        if (refs.error != null) return refs;
        return Result.ok(null);
    }

    /** Список релизов через API: до трёх страниц. */
    private Result fetchFromApi() {
        for (int page = 1; page <= 3; page++) {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(UpdateLogic.RELEASES_URL + "&page=" + page);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestProperty("Accept", "application/vnd.github+json");
                conn.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
                conn.setRequestProperty("User-Agent", userAgent());
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(15000);
                conn.setInstanceFollowRedirects(true);
                int code = conn.getResponseCode();
                if (code == 403 || code == 429) {
                    return Result.fail(activity.getString(R.string.update_error_rate_limit));
                }
                if (code != 200) {
                    return Result.fail(activity.getString(R.string.update_error_http, code));
                }
                String body = readAll(conn.getInputStream(), 8 * 1024 * 1024);
                UpdateLogic.Apk apk = UpdateLogic.pickLatest(body);
                if (apk != null) return Result.ok(apk);
                if (UpdateLogic.countReleases(body) < UpdateLogic.PAGE_SIZE) break; // дальше релизов нет
            } catch (Exception e) {
                Log.w(TAG, "update check failed on page " + page, e);
                return Result.fail(activity.getString(R.string.update_error_network));
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        return Result.ok(null);
    }

    /** Запасной путь: метки репозитория из ответа git-сервера. */
    private Result fetchFromRefs() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(UpdateLogic.REFS_URL);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestProperty("User-Agent", userAgent());
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setInstanceFollowRedirects(true);
            int code = conn.getResponseCode();
            if (code != 200) {
                return Result.fail(activity.getString(R.string.update_error_http, code));
            }
            String body = readAll(conn.getInputStream(), 4 * 1024 * 1024);
            UpdateLogic.Apk apk = UpdateLogic.pickLatestFromRefs(body);
            if (apk == null) return Result.ok(null);
            if (!assetExists(apk.url)) {
                // Метка есть, а файла в релизе нет — обновление не предлагаем.
                Log.w(TAG, "tag " + apk.tag + " has no apk asset");
                return Result.ok(null);
            }
            return Result.ok(apk);
        } catch (Exception e) {
            Log.w(TAG, "refs check failed", e);
            return Result.fail(activity.getString(R.string.update_error_network));
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** Есть ли файл в релизе: спрашиваем адрес без тела и не идём за переадресацией. */
    private boolean assetExists(String url) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod("HEAD");
            conn.setRequestProperty("User-Agent", userAgent());
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setInstanceFollowRedirects(false);
            int code = conn.getResponseCode();
            return code >= 200 && code < 400;
        } catch (Exception e) {
            // Сеть моргнула — не выдумываем: пусть лучше пользователь попробует скачать.
            Log.w(TAG, "asset check failed", e);
            return true;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String userAgent() {
        return "AntiblockApp/" + BuildConfig.VERSION_NAME + " (Android " + Build.VERSION.RELEASE + ")";
    }

    private void onChecked(Result result, boolean manual) {
        long now = System.currentTimeMillis();
        if (result.error != null) {
            // Сеть могла отвалиться на минуту: не ждём полные 6 часов, пробуем ещё раз через полчаса.
            prefs.edit().putLong(KEY_LAST_CHECK, now - CHECK_INTERVAL_MS + RETRY_INTERVAL_MS).apply();
            Log.w(TAG, "update check failed: " + result.error);
            EventLog.error("Обновление", "проверка не удалась: " + result.error);
            if (manual) toast(result.error);
            return;
        }
        prefs.edit().putLong(KEY_LAST_CHECK, now).apply();
        UpdateLogic.Apk apk = result.apk;
        if (apk == null) {
            Log.i(TAG, "update check: no apk release yet");
            EventLog.info("Обновление", "релизов с приложением пока нет");
            if (manual) toast(activity.getString(R.string.update_none));
            return;
        }
        int cmp = UpdateLogic.compare(apk.version, BuildConfig.VERSION_NAME);
        Log.i(TAG, "update check: installed=" + BuildConfig.VERSION_NAME
                + " latest=" + apk.version + " newer=" + (cmp > 0));
        EventLog.info("Обновление", cmp > 0 ? "найдено обновление " + apk.version
                : "установлена последняя версия " + BuildConfig.VERSION_NAME);
        if (cmp <= 0) {
            if (manual) toast(activity.getString(R.string.update_up_to_date, BuildConfig.VERSION_NAME));
            return;
        }
        showUpdateDialog(apk);
    }

    private void showUpdateDialog(final UpdateLogic.Apk apk) {
        if (!canShowDialogs()) return;
        final boolean ready = apk.version.equals(prefs.getString(KEY_PENDING_VERSION, null))
                && pendingFile().isFile();
        StringBuilder msg = new StringBuilder(
                activity.getString(R.string.update_message, apk.version, BuildConfig.VERSION_NAME));
        String size = UpdateLogic.formatSize(apk.size);
        if (!size.isEmpty()) msg.append(" (").append(size).append(')');
        String notes = UpdateLogic.shortenNotes(apk.notes, 400);
        if (!notes.isEmpty()) msg.append("\n\n").append(notes);
        AlertDialog dialog = new AlertDialog.Builder(activity)
                .setTitle(R.string.update_title)
                .setMessage(msg.toString())
                .setPositiveButton(ready ? R.string.update_install : R.string.update_download,
                        new android.content.DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(android.content.DialogInterface dialog, int which) {
                                if (ready) installPending();
                                else download(apk);
                            }
                        })
                .setNegativeButton(R.string.update_later, null)
                .create();
        dialog.show();
        logDialogButton(dialog);
        Log.i(TAG, "update dialog shown for " + apk.version + (ready ? " (already downloaded)" : ""));
    }

    /**
     * Пишет в журнал координаты кнопки диалога. По ним смоук-тест нажимает её,
     * не полагаясь на uiautomator: пока в окне WebView, он иногда не может
     * дождаться «тишины» интерфейса и снимок экрана не получается.
     */
    private void logDialogButton(final AlertDialog dialog) {
        final Button button = dialog.getButton(android.content.DialogInterface.BUTTON_POSITIVE);
        if (button == null) return;
        final View decor = dialog.getWindow() == null ? null : dialog.getWindow().getDecorView();
        button.post(new Runnable() {
            private int tries = 0;

            @Override
            public void run() {
                // Координаты годятся, только когда окно уже на экране и в
                // фокусе: до этого getLocationOnScreen отдаёт положение кнопки
                // внутри окна, без его смещения на экране, и нажатие промахнётся.
                boolean settled = button.getWidth() > 0 && decor != null && decor.hasWindowFocus();
                if (!settled && tries++ < 50) {
                    button.postDelayed(this, 100);
                    return;
                }
                int[] loc = new int[2];
                button.getLocationOnScreen(loc);
                Log.i(TAG, "update dialog button at "
                        + (loc[0] + button.getWidth() / 2) + "," + (loc[1] + button.getHeight() / 2));
            }
        });
    }

    private void download(UpdateLogic.Apk apk) {
        try {
            // Пока идёт загрузка той же версии, вторую не запускаем: два
            // DownloadManager'а писали бы в один файл и оба упали бы.
            long pendingId = prefs.getLong(KEY_DOWNLOAD_ID, NO_DOWNLOAD);
            if (pendingId != NO_DOWNLOAD && apk.version.equals(prefs.getString(KEY_PENDING_VERSION, null))) {
                int status = downloadStatus(pendingId);
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    installPending();
                    return;
                }
                if (status == DownloadManager.STATUS_PENDING || status == DownloadManager.STATUS_RUNNING
                        || status == DownloadManager.STATUS_PAUSED) {
                    toast(activity.getString(R.string.update_download_started));
                    Log.i(TAG, "download already in progress id=" + pendingId);
                    return;
                }
            }
            DownloadManager dm = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                toast(activity.getString(R.string.update_download_failed));
                return;
            }
            File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir == null) {
                toast(activity.getString(R.string.update_no_storage));
                return;
            }
            String fileName = FILE_PREFIX + apk.version + ".apk";
            File target = new File(dir, fileName);
            if (target.isFile()) {
                //noinspection ResultOfMethodCallIgnored
                target.delete();
            }
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(apk.url));
            req.setTitle(activity.getString(R.string.app_name));
            req.setDescription(activity.getString(R.string.update_downloading, apk.version));
            req.setMimeType("application/vnd.android.package-archive");
            req.setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, fileName);
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(true);
            long id = dm.enqueue(req);
            prefs.edit()
                    .putLong(KEY_DOWNLOAD_ID, id)
                    .putString(KEY_PENDING_PATH, target.getAbsolutePath())
                    .putString(KEY_PENDING_VERSION, apk.version)
                    .putBoolean(KEY_INSTALL_SHOWN, false)
                    .putBoolean(KEY_WAITING_PERMISSION, false)
                    .apply();
            toast(activity.getString(R.string.update_download_started));
            Log.i(TAG, "download started id=" + id + " version=" + apk.version);
            EventLog.info("Обновление", "скачиваю версию " + apk.version);
            watchDownloads();
        } catch (Exception e) {
            Log.e(TAG, "download failed", e);
            EventLog.error("Обновление", "не удалось начать загрузку: " + e);
            toast(activity.getString(R.string.update_download_failed));
        }
    }

    private void onDownloadFinished(long id) {
        int status = downloadStatus(id);
        if (status == DownloadManager.STATUS_SUCCESSFUL) {
            Log.i(TAG, "download complete id=" + id);
            EventLog.info("Обновление", "обновление скачано");
            installPending();
        } else if (status == DownloadManager.STATUS_FAILED) {
            Log.w(TAG, "download failed id=" + id);
            EventLog.error("Обновление", "загрузка не удалась");
            toast(activity.getString(R.string.update_download_failed));
            clearPending();
        }
    }

    private int downloadStatus(long id) {
        DownloadManager dm = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) return DownloadManager.STATUS_FAILED;
        try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(DownloadManager.COLUMN_STATUS);
                if (idx >= 0) return c.getInt(idx);
            }
        } catch (Exception e) {
            Log.w(TAG, "query download failed", e);
        }
        return DownloadManager.STATUS_FAILED;
    }

    /** Показывает системный установщик для скачанного APK. */
    private void installPending() {
        File file = pendingFile();
        if (!file.isFile() || file.length() < 1024L) {
            clearPending();
            return;
        }
        if (!canRequestInstall()) {
            if (!canShowDialogs()) return;
            prefs.edit().putBoolean(KEY_WAITING_PERMISSION, true).apply();
            new AlertDialog.Builder(activity)
                    .setTitle(R.string.update_install_title)
                    .setMessage(R.string.update_need_permission)
                    .setPositiveButton(R.string.update_open_settings,
                            new android.content.DialogInterface.OnClickListener() {
                                @Override
                                public void onClick(android.content.DialogInterface dialog, int which) {
                                    openInstallSettings();
                                }
                            })
                    .setNegativeButton(R.string.update_later, null)
                    .show();
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(
                    activity, activity.getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            prefs.edit().putBoolean(KEY_INSTALL_SHOWN, true).apply();
            activity.startActivity(intent);
            Log.i(TAG, "install prompt launched for " + prefs.getString(KEY_PENDING_VERSION, "?"));
            EventLog.launch("Обновление", "открыт установщик " + prefs.getString(KEY_PENDING_VERSION, "?"));
        } catch (Exception e) {
            Log.e(TAG, "install failed", e);
            EventLog.error("Обновление", "не удалось открыть установщик: " + e);
            toast(activity.getString(R.string.update_install_failed));
        }
    }

    private void openInstallSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
            activity.startActivity(intent);
        } catch (Exception e) {
            Log.w(TAG, "cannot open install settings", e);
            EventLog.error("Обновление", "не удалось открыть настройки установки");
            toast(activity.getString(R.string.update_install_failed));
        }
    }

    private boolean canRequestInstall() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        return activity.getPackageManager().canRequestPackageInstalls();
    }

    private File pendingFile() {
        String path = prefs.getString(KEY_PENDING_PATH, null);
        return path == null ? new File("") : new File(path);
    }

    private void clearPending() {
        File file = pendingFile();
        if (file.isFile()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
        prefs.edit()
                .remove(KEY_DOWNLOAD_ID)
                .remove(KEY_PENDING_PATH)
                .remove(KEY_PENDING_VERSION)
                .remove(KEY_INSTALL_SHOWN)
                .remove(KEY_WAITING_PERMISSION)
                .apply();
    }

    /** Убирает старые скачанные обновления, чтобы не копить мусор. */
    @SuppressLint("ResultOfMethodCallIgnored")
    private void cleanOldFiles() {
        File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        String keep = prefs.getString(KEY_PENDING_PATH, "");
        for (File f : files) {
            String name = f.getName();
            if (f.isFile() && name.startsWith(FILE_PREFIX) && name.endsWith(".apk")
                    && !f.getAbsolutePath().equals(keep)) {
                f.delete();
            }
        }
    }

    private boolean canShowDialogs() {
        return !activity.isFinishing() && !activity.isDestroyed();
    }

    private void toast(String text) {
        Toast.makeText(activity, text, Toast.LENGTH_SHORT).show();
    }

    private static String readAll(InputStream in, int max) throws IOException {
        try (InputStream stream = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = stream.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > max) throw new IOException("ответ слишком большой");
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /** Ответ проверки: либо APK (может быть null — релизов ещё нет), либо ошибка. */
    private static final class Result {
        final UpdateLogic.Apk apk;
        final String error;

        private Result(UpdateLogic.Apk apk, String error) {
            this.apk = apk;
            this.error = error;
        }

        static Result ok(UpdateLogic.Apk apk) {
            return new Result(apk, null);
        }

        static Result fail(String error) {
            return new Result(null, error);
        }
    }
}
