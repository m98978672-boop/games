package com.games.phoneskins;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewAssetResponse;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {

    private static final String DOMAIN = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + DOMAIN + "/assets/factory/index.html";
    private static final String FALLBACK_URL = "file:///android_asset/factory/index.html";

    private WebView webView;
    private boolean fallbackTried = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        webView.addJavascriptInterface(new SkinBridge(this), "AndroidSkin");

        // Нормальный способ отдавать локальный веб-интерфейс из APK:
        // ассеты как https://appassets.androidplatform.net/assets/... —
        // стабильный origin для localStorage и fetch на GitHub.
        // Никаких ручных копирований файлов в filesDir для загрузки не нужно:
        // factory/ в APK неизменяем, именно поэтому откат к заводской
        // означает «код и текстуры снова родные из APK».
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(DOMAIN)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebViewAssetResponse shouldInterceptRequest(WebView view, String url) {
                return loader.shouldInterceptRequest(Uri.parse(url));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                // Страховка: если ассет-лоадер не отработал на конкретном
                // устройстве, пробуем прямой путь к ассетам один раз.
                if (request.isForMainFrame() && !fallbackTried
                        && request.getUrl().toString().startsWith("https://" + DOMAIN)) {
                    fallbackTried = true;
                    view.loadUrl(FALLBACK_URL);
                }
            }
        });
        setContentView(webView);
        webView.loadUrl(START_URL);

        // При входе: пак модов с GitHub + проверка обновы приложения.
        // Работает даже если веб-страница не загрузилась.
        UpdateChecker.checkOnStart(this);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
