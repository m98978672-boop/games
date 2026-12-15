package com.metameteo.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.provider.Settings;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.security.MessageDigest;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * «Погодка» (прогноз прогнозов) — тонкая WebView-обёртка над www/.
 *
 * Веб-ассеты отдаются через shouldInterceptRequest под https-хостом
 * appassets.androidplatform.net: так у страницы нормальный origin,
 * работают fetch к Open-Meteo (CORS *) и геолокация в WebView.
 */
public class MainActivity extends Activity {

    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/assets/www/index.html";
    // Погодные API ходим нативным HTTP из Java — мимо CORS/особенностей fetch в WebView.
    private static final String[] PROXY_HOSTS = {
            "api.open-meteo.com",
            "geocoding-api.open-meteo.com",
            "ensemble-api.open-meteo.com",
            "api.met.no",
            "api.bigdatacloud.net",
            "wttr.in"
    };
    private static final int LOCATION_REQUEST = 1001;

    private WebView webView;
    private final ExecutorService httpExecutor = Executors.newFixedThreadPool(4);
    private static final String UPDATE_AUTHORITY = "com.metameteo.app.updates";
    private static final String UPDATE_FILE_NAME = "Pogodka-update.apk";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(11, 21, 48));
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin,
                                                            GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, false);
            }
        });
        webView.addJavascriptInterface(new Bridge(), "PogodkaBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) {
                    return null;
                }
                if (isProxyHost(uri.getHost())) {
                    return proxyRequest(request);
                }
                if (!ASSET_HOST.equals(uri.getHost())) {
                    return null;
                }
                String path = uri.getPath();
                if (path == null || !path.startsWith("/assets/")) {
                    return null;
                }
                String assetPath = path.substring("/assets/".length());
                String ext = MimeTypeMap.getFileExtensionFromUrl(uri.toString());
                String mime = ext == null ? null
                        : MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase());
                if (mime == null) {
                    mime = "application/octet-stream";
                }
                try {
                    InputStream stream = getAssets().open(assetPath);
                    return new WebResourceResponse(mime, "UTF-8", stream);
                } catch (Exception e) {
                    return null;
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && ASSET_HOST.equals(uri.getHost())) {
                    return false;
                }
                // Внешние ссылки — в обычном браузере.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
                && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
            }, LOCATION_REQUEST);
        }

        webView.loadUrl(START_URL);
    }


    private static boolean isProxyHost(String host) {
        if (host == null) {
            return false;
        }
        for (String h : PROXY_HOSTS) {
            if (h.equals(host)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Нативный проксирующий GET к погодному API: возвращает JSON WebView-странице
     * с CORS-заголовками. Вызывается на фоновом потоке WebView, таймауты ограничены.
     * При ошибке прокси возвращает null — WebView тогда пробует прямой запрос.
     */
    private WebResourceResponse proxyRequest(WebResourceRequest request) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(request.getUrl().toString()).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            conn.setUseCaches(false);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "Pogodka/1.1.2 (Android) weather-app");
            int code = conn.getResponseCode();
            InputStream in = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (in == null) {
                in = new ByteArrayInputStream(new byte[0]);
            }
            String ct = conn.getContentType();
            String mime = ct == null ? "application/json" : ct.split(";")[0].trim();
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Access-Control-Allow-Methods", "GET, OPTIONS");
            headers.put("Access-Control-Allow-Headers", "*");
            String reason = conn.getResponseMessage();
            return new WebResourceResponse(mime, "UTF-8", code,
                    reason == null ? "" : reason, headers, in);
        } catch (Exception e) {
            return null;
        }
    }


    private void postToJs(String js) {
        if (webView != null) {
            webView.post(() -> webView.evaluateJavascript(js, null));
        }
    }

    private void postUpdateStatus(String state, String msg) {
        postToJs("window.__updateStatus&&window.__updateStatus(" + JSONObject.quote(state) + "," + JSONObject.quote(msg) + ")");
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private void installDownloadedApk(File apkFile) {
        try {
            Uri uri = new Uri.Builder()
                    .scheme("content")
                    .authority(UPDATE_AUTHORITY)
                    .path("/" + UPDATE_FILE_NAME)
                    .build();
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            postUpdateStatus("error", String.valueOf(e));
        }
    }

    /** Мост для JS: нативный HTTP-запрос и скачивание/установка обновления. */
    private class Bridge {
        @JavascriptInterface
        public void httpGet(String urlStr, String callbackId) {
            final String cb = callbackId == null ? "" : callbackId.replaceAll("[^A-Za-z0-9_]", "");
            httpExecutor.execute(() -> {
                int status = -1;
                String body = "";
                try {
                    HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(20000);
                    conn.setUseCaches(false);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty("Accept", "application/json");
                    conn.setRequestProperty("User-Agent", "Pogodka/1.1.3 (Android) weather-app");
                    status = conn.getResponseCode();
                    InputStream in = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    if (in != null) {
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            baos.write(buf, 0, n);
                        }
                        body = new String(baos.toByteArray(), StandardCharsets.UTF_8);
                    }
                } catch (Exception e) {
                    status = -1;
                    body = String.valueOf(e);
                }
                final int st = status;
                final String bd = body;
                postToJs("window.__nativeHttp&&window.__nativeHttp(" + JSONObject.quote(cb) + "," + st + "," + JSONObject.quote(bd) + ")");
            });
        }

        @JavascriptInterface
        public void downloadUpdate(String urlStr, String sha256Hex) {
            httpExecutor.execute(() -> {
                try {
                    postUpdateStatus("progress", "0%");
                    HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setUseCaches(false);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty("User-Agent", "Pogodka/1.1.3 (Android) weather-app");
                    int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) {
                        throw new Exception("HTTP " + code);
                    }
                    File dir = new File(getCacheDir(), "updates");
                    if (!dir.exists()) {
                        dir.mkdirs();
                    }
                    File outFile = new File(dir, UPDATE_FILE_NAME);
                    long total = conn.getContentLengthLong();
                    long readTotal = 0;
                    int lastPct = -1;
                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    try (InputStream in = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            fos.write(buf, 0, n);
                            digest.update(buf, 0, n);
                            readTotal += n;
                            if (total > 0) {
                                int pct = (int) (readTotal * 100 / total);
                                if (pct >= lastPct + 5) {
                                    lastPct = pct;
                                    postUpdateStatus("progress", pct + "%");
                                }
                            }
                        }
                    }
                    String sha = toHex(digest.digest());
                    if (sha256Hex != null && sha256Hex.length() > 0 && !sha.equalsIgnoreCase(sha256Hex.trim())) {
                        throw new Exception("контрольная сумма не совпала");
                    }
                    if (!getPackageManager().canRequestPackageInstalls()) {
                        postUpdateStatus("need-permission", "");
                        return;
                    }
                    postUpdateStatus("ready", "");
                    installDownloadedApk(outFile);
                } catch (Exception e) {
                    postUpdateStatus("error", String.valueOf(e));
                }
            });
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception ignored) {
            }
        }
    }

    /** Отдаёт скачанный APK системному установщику через content:// без AndroidX FileProvider. */
    public static class UpdateProvider extends ContentProvider {
        @Override
        public boolean onCreate() {
            return true;
        }

        @Override
        public String getType(Uri uri) {
            return "application/vnd.android.package-archive";
        }

        @Override
        public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
            File f = new File(getContext().getCacheDir(), "updates/" + UPDATE_FILE_NAME);
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        }

        @Override
        public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
            return null;
        }

        @Override
        public Uri insert(Uri uri, ContentValues values) {
            throw new UnsupportedOperationException();
        }

        @Override
        public int delete(Uri uri, String selection, String[] selectionArgs) {
            throw new UnsupportedOperationException();
        }

        @Override
        public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
            throw new UnsupportedOperationException();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == LOCATION_REQUEST) {
            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (!granted) {
                Toast.makeText(this,
                        "Без геолокации город можно найти через поиск",
                        Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // Системная «назад» сначала закрывает лист деталей / поиск внутри веб-страницы.
        String js = "(function(){"
                + "var s=document.getElementById('sheet');"
                + "var b=document.getElementById('sheetBackdrop');"
                + "var o=document.getElementById('searchOverlay');"
                + "if(s&&s.classList.contains('open')){s.classList.remove('open');if(b)b.classList.remove('open');document.body.style.overflow='';return 'sheet';}"
                + "if(o&&o.classList.contains('open')){o.classList.remove('open');document.body.style.overflow='';return 'search';}"
                + "return 'none';})()";
        webView.evaluateJavascript(js, value -> {
            if ("\"sheet\"".equals(value) || "\"search\"".equals(value)) {
                return;
            }
            if (webView.canGoBack()) {
                webView.goBack();
            } else {
                finish();
            }
        });
    }

    @Override
    protected void onDestroy() {
        httpExecutor.shutdown();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
