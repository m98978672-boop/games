package com.metameteo.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.GeolocationPermissions;
import android.webkit.MimeTypeMap;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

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
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
