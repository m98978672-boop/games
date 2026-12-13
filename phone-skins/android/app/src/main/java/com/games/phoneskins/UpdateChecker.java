package com.games.phoneskins;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Автообновление с GitHub при входе в приложение:
 *
 * 1. Приложение: список релизов репозитория games, ищем самый свежий
 *    с тегом phone-skins-v<versionName>-<versionCode>. Если versionCode
 *    релиза больше установленного — диалог «Доступна обнова» →
 *    DownloadManager скачивает phone-skins.apk → установщик.
 *    Прямая ссылка на свежий APK всегда одна и та же:
 *    https://github.com/m98978672-boop/games/releases/latest/download/phone-skins.apk
 *    (Latest = последний НЕ pre-release релиз; наши релизы публикуются
 *    обычными, поэтому ссылка стабильна, пока не выйдет другой релиз —
 *    внутри приложения поиск идёт по тегам и от этого не зависит.)
 *
 * 2. Моды: phone-skins/packs/android-catalog.json с ветки main скачивается
 *    молча и подмешивается веб-интерфейсом в каталог (новые моды
 *    появляются без переустановки приложения).
 *
 * Всё в фоне и с молчаливым игнорированием ошибок: без сети
 * приложение просто работает как было.
 */
final class UpdateChecker {

    private static final String RELEASES_URL =
            "https://api.github.com/repos/m98978672-boop/games/releases?per_page=30";
    private static final String PACKS_URL =
            "https://raw.githubusercontent.com/m98978672-boop/games/main/phone-skins/packs/android-catalog.json";
    private static final String APK_NAME = "phone-skins.apk";

    private UpdateChecker() {
    }

    private static volatile boolean checkedThisProcess = false;

    static void checkOnStart(final Activity act) {
        if (checkedThisProcess) return;
        checkedThisProcess = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                fetchPacks(act);
                checkAppUpdate(act);
            }
        }).start();
    }

    private static void fetchPacks(Context c) {
        try {
            String json = httpGet(PACKS_URL);
            if (json != null && json.length() > 10) {
                SkinFiles.writeText(SkinFiles.packsFile(c), json);
            }
        } catch (Exception ignored) {
        }
    }

    private static void checkAppUpdate(final Activity act) {
        try {
            String json = httpGet(RELEASES_URL);
            if (json == null) {
                return;
            }
            JSONArray rels = new JSONArray(json);
            for (int i = 0; i < rels.length(); i++) {
                JSONObject r = rels.optJSONObject(i);
                if (r == null) {
                    continue;
                }
                String tag = r.optString("tag_name", "");
                if (!tag.startsWith("phone-skins-v")) {
                    continue;
                }
                final int code = parseVersionCode(tag);
                if (code <= BuildConfig.VERSION_CODE) {
                    return; // самый свежий наш релиз уже установлен
                }
                String apkUrl = findApkUrl(r);
                if (apkUrl == null) {
                    return;
                }
                final String url = apkUrl;
                final String ver = tag;
                act.runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (act.isFinishing() || act.isDestroyed()) {
                            return;
                        }
                        new AlertDialog.Builder(act)
                                .setTitle("Доступна обнова Phone Skins")
                                .setMessage("Версия " + ver + ". Скачать и установить сейчас?\n\n"
                                        + "Текущая внешность, моды и снимки для отката сохранятся.")
                                .setPositiveButton("⬇ Обновить", new DialogInterface.OnClickListener() {
                                    @Override
                                    public void onClick(DialogInterface d, int w) {
                                        downloadAndInstall(act, url, code);
                                    }
                                })
                                .setNegativeButton("Позже", null)
                                .show();
                    }
                });
                return;
            }
        } catch (Exception ignored) {
        }
    }

    /** phone-skins-v1.0.0-7 → 7 (хвост после последнего дефиса). */
    private static int parseVersionCode(String tag) {
        try {
            int dash = tag.lastIndexOf('-');
            return Integer.parseInt(tag.substring(dash + 1).trim());
        } catch (Exception e) {
            return -1;
        }
    }

    private static String findApkUrl(JSONObject release) {
        JSONArray assets = release.optJSONArray("assets");
        if (assets == null) {
            return null;
        }
        for (int i = 0; i < assets.length(); i++) {
            JSONObject a = assets.optJSONObject(i);
            if (a != null && APK_NAME.equals(a.optString("name", ""))) {
                return a.optString("browser_download_url", null);
            }
        }
        return null;
    }

    private static void downloadAndInstall(final Activity act, String url, final int code) {
        try {
            File dir = new File(act.getCacheDir(), "updates");
            dir.mkdirs();
            final File out = new File(dir, "phone-skins-" + code + ".apk");
            DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle("Phone Skins — обновление");
            req.setDescription("Скачивается новая версия приложения");
            req.setMimeType("application/vnd.android.package-archive");
            req.setDestinationUri(Uri.fromFile(out));
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            final long downloadId = dm.enqueue(req);
            Toast.makeText(act, "Скачивается обнова…", Toast.LENGTH_SHORT).show();

            new Thread(new Runnable() {
                @Override
                public void run() {
                    DownloadManager dm2 = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
                    for (int i = 0; i < 240; i++) { // ~6 минут ожидания
                        try {
                            Thread.sleep(1500);
                        } catch (InterruptedException e) {
                            return;
                        }
                        if (isSuccessful(dm2, downloadId)) {
                            act.runOnUiThread(new Runnable() {
                                @Override
                                public void run() {
                                    openInstaller(act, out);
                                }
                            });
                            return;
                        }
                        if (isFailed(dm2, downloadId)) {
                            act.runOnUiThread(new Runnable() {
                                @Override
                                public void run() {
                                    Toast.makeText(act, "Обнова не скачалась. Попробуйте позже или по ссылке из релиза GitHub.",
                                            Toast.LENGTH_LONG).show();
                                }
                            });
                            return;
                        }
                    }
                }
            }).start();
        } catch (Exception e) {
            Toast.makeText(act, "Не удалось начать загрузку обновы.", Toast.LENGTH_LONG).show();
        }
    }

    private static boolean isSuccessful(DownloadManager dm, long id) {
        return queryStatus(dm, id) == DownloadManager.STATUS_SUCCESSFUL;
    }

    private static boolean isFailed(DownloadManager dm, long id) {
        return queryStatus(dm, id) == DownloadManager.STATUS_FAILED;
    }

    private static int queryStatus(DownloadManager dm, long id) {
        Cursor c = null;
        try {
            DownloadManager.Query q = new DownloadManager.Query().setFilterById(id);
            c = dm.query(q);
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(DownloadManager.COLUMN_STATUS);
                return idx >= 0 ? c.getInt(idx) : -1;
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) {
                c.close();
            }
        }
        return -1;
    }

    private static void openInstaller(Activity act, File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(act, act.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(act, "Файл скачан, но установщик не открылся. Разрешите установку из неизвестных источников "
                    + "для этого приложения в настройках Android.", Toast.LENGTH_LONG).show();
        }
    }

    private static String httpGet(String urlStr) throws Exception {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("User-Agent", "PhoneSkins/" + BuildConfig.VERSION_NAME);
            conn.setRequestProperty("Accept", "application/json");
            int code = conn.getResponseCode();
            if (code != 200) {
                return null;
            }
            InputStream in = conn.getInputStream();
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) {
                buf.write(b, 0, n);
            }
            in.close();
            return buf.toString(StandardCharsets.UTF_8.name());
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }
}
