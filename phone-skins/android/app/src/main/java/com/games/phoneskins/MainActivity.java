package com.games.phoneskins;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Рабочая папка телефона собирается из эталона в APK (при обнове
        // приложения код/текстуры обновляются, снимки и тема сохраняются).
        SkinFiles.ensureBootCopy(this);

        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        // Свои же локальные файлы + fetch модов/паков с GitHub по https.
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        webView.addJavascriptInterface(new SkinBridge(this), "AndroidSkin");
        webView.setWebViewClient(new WebViewClient());
        setContentView(webView);

        webView.loadUrl("file://" + SkinFiles.currentDir(this).getAbsolutePath() + "/index.html");

        // При входе: пак модов с GitHub + проверка обновы приложения.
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
