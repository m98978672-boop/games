package com.antiblock.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.util.Log;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Приложение «Антиблок»: страница из APK внутри WebView + обновление с GitHub.
 *
 * Всё, что умеет страница (встроенный плеер, подбор зеркал, подписки в один
 * тап), работает и здесь. Ссылки на приложения (1.1.1.1, Hiddify, v2rayNG,
 * Telegram) открываются системой, а не внутри WebView.
 */
public class MainActivity extends Activity {

    private static final String TAG = "Antiblock";
    /** Та же страница в интернете — для пункта «Открыть в браузере». */
    private static final String SITE_URL = "https://m98978672-boop.github.io/games/antiblock/";
    /** Корень витрины: остальные её разделы лежат в интернете, а не в APK. */
    private static final String SITE_ROOT = "https://m98978672-boop.github.io/games/";
    private static final int MENU_UPDATES = 1;
    private static final int MENU_RELOAD = 2;
    private static final int MENU_BROWSER = 3;
    private static final int MENU_ABOUT = 4;
    /** Смоук-тест запускает приложение с этим extra: страница сама проверит окна. */
    private static final String EXTRA_SELFCHECK = "apkcheck";
    private static final String PAGE_STATE_JS =
            "(document.title||'')+'|'+location.href+'|next='+document.querySelectorAll('#ab-next').length";
    /** Что страница сообщает о себе после загрузки (для смоук-теста). */
    private static final String SELFCHECK_JS =
            "(function(){try{var w=window.open('about:blank','_blank');"
                    + "var kind=w?(typeof w):'null';var closed='';"
                    + "if(w){try{w.close();closed=String(w.closed);}catch(e){closed='error';}}"
                    + "return 'popup='+kind+' closed='+closed+' next='+document.querySelectorAll('#ab-next').length;"
                    + "}catch(e){return 'error '+e;}})()";
    /**
     * Правки страницы под приложение:
     *  — адрес страницы внутри приложения (appassets…) заменяем на публичный
     *    в том, что уходит наружу: кнопка «Поделиться» и буфер обмена;
     *  — кнопку «Скачать офлайн-копию» прячем: приложение и есть офлайн-копия,
     *    а скачать файл из WebView всё равно нельзя.
     */
    private static final String PAGE_BRIDGE =
            "(function(){"
                    + "try{"
                    + "var bad=location.origin+location.pathname;"
                    + "var c=document.querySelector('link[rel=\"canonical\"]');"
                    + "var good=c&&c.href?c.href.split('#')[0]:'';"
                    + "var fix=function(s){return typeof s==='string'&&good&&good!==bad?s.split(bad).join(good):s;};"
                    + "if(good&&good!==bad){"
                    + "var open=window.open;"
                    + "window.open=function(u){var a=Array.prototype.slice.call(arguments);a[0]=fix(u);return open.apply(window,a);};"
                    + "}"
                    // Буфер обмена может не дать себя подменить — тогда остальное всё равно делаем.
                    + "try{var clip=navigator.clipboard;"
                    + "if(clip&&clip.writeText){var wt=clip.writeText.bind(clip);clip.writeText=function(t){return wt(fix(t));};}}catch(e2){}"
                    + "}catch(e){}"
                    + "try{"
                    + "var ob=document.getElementById('ab-offline');"
                    + "if(ob){ob.parentNode.hidden=true;"
                    + "var os=document.getElementById('ab-offline-status');"
                    + "if(os){os.textContent='В приложении офлайн-копия не нужна: страница уже лежит внутри и работает без сети.';"
                    + "var nx=os.nextElementSibling;if(nx&&nx.classList.contains('hint'))nx.hidden=true;}}"
                    + "}catch(e3){}"
                    + "})();";

    private FrameLayout root;
    private WebView web;
    /** В окне открыта чужая страница (другой раздел витрины из сети), а не страница из APK. */
    private boolean awayFromPage;
    /** Чужая страница уже начала загружаться: её переход записан в историю WebView. */
    private boolean siteStarted;
    private ProgressBar progress;
    private View errorView;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int savedSystemUi;
    /** Окна-пустышки, которые страница открыла через window.open. */
    private final Set<WebView> popups = new HashSet<WebView>();
    private PageServer server;
    private UpdateManager updates;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.window_bg));
        setContentView(root);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setVisibility(View.GONE);
        FrameLayout.LayoutParams plp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3));
        plp.gravity = Gravity.TOP;
        root.addView(progress, plp);

        server = new PageServer(this);
        createWebView();

        if (savedInstanceState == null
                || web.restoreState(savedInstanceState) == null
                || web.getUrl() == null) {
            web.loadUrl(PageServer.PAGE_URL);
        }

        updates = new UpdateManager(this);
        updates.checkAuto();
        handleShare(getIntent());
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        web = new WebView(this);
        web.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(getColor(R.color.window_bg));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); // страница «Антиблок» — это и есть приложение
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // «Новое окно» (target="_blank", window.open) разбираем сами в
        // onCreateWindow: приложение открывает система, обычную страницу грузим
        // в этом же WebView. Так страница остаётся приложением, а не набором
        // вкладок, и window.open('about:blank') не сносит страницу.
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        CookieManager.getInstance().setAcceptCookie(true);

        web.setWebViewClient(new PageClient());
        web.setWebChromeClient(new PageChrome());
        web.setDownloadListener(new PageDownloads());
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        root.addView(web, 0);
    }

    /** Страница упала (например, не хватило памяти) — поднимаем заново. */
    private void recreateWebView() {
        destroyPopups();
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        hideError();
        createWebView();
        web.loadUrl(PageServer.PAGE_URL);
    }

    // ─── Жизненный цикл ────────────────────────────────────────────────────

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShare(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.resumeTimers();
        }
        if (updates != null) updates.onResume();
    }

    @Override
    protected void onPause() {
        if (updates != null) updates.onPause();
        if (web != null) {
            web.onPause();
            web.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (updates != null) updates.release();
        destroyPopups();
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (fullscreenView != null) {
            exitFullscreen();
            return;
        }
        if (web != null && awayFromPage && !siteStarted) {
            // Чужая страница ещё не начала загружаться. WebView уже считает этот
            // переход историей, но goBack() его не отменяет — поэтому
            // останавливаем загрузку сами и открываем страницу приложения.
            returnToPage();
            return;
        }
        if (web != null && web.canGoBack()) {
            hideError();
            web.goBack();
            return;
        }
        if (web != null && awayFromPage) {
            returnToPage();
            return;
        }
        super.onBackPressed();
    }

    // ─── Меню ──────────────────────────────────────────────────────────────

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(0, MENU_UPDATES, 0, R.string.menu_check_updates);
        menu.add(0, MENU_RELOAD, 1, R.string.menu_reload);
        menu.add(0, MENU_BROWSER, 2, R.string.menu_open_in_browser);
        menu.add(0, MENU_ABOUT, 3, R.string.menu_about);
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        switch (item.getItemId()) {
            case MENU_UPDATES:
                if (updates != null) updates.checkManual();
                return true;
            case MENU_RELOAD:
                hideError();
                if (web != null) web.reload();
                return true;
            case MENU_BROWSER:
                openCurrentInBrowser();
                return true;
            case MENU_ABOUT:
                showAbout();
                return true;
            default:
                return super.onOptionsItemSelected(item);
        }
    }

    private void openCurrentInBrowser() {
        String url = web == null ? null : web.getUrl();
        if (url == null || url.startsWith(PageServer.BASE)) url = SITE_URL;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            Log.w(TAG, "cannot open browser", e);
            toast(getString(R.string.open_in_browser_failed));
        }
    }

    private void showAbout() {
        if (!canShowDialogs()) return;
        new AlertDialog.Builder(this)
                .setTitle(R.string.about_title)
                .setMessage(getString(R.string.about_message, BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE))
                .setPositiveButton(android.R.string.ok, null)
                .show();
    }

    // ─── Ссылки ────────────────────────────────────────────────────────────

    /** true — ссылку обработала система, false — грузим в WebView. */
    private boolean handleUrl(String url) {
        if (url == null) return false;
        String scheme;
        try {
            scheme = Uri.parse(url).getScheme();
        } catch (Exception e) {
            return false;
        }
        scheme = scheme == null ? "" : scheme.toLowerCase(Locale.ROOT);
        if (scheme.equals("http") || scheme.equals("https") || scheme.equals("about")
                || scheme.equals("javascript") || scheme.equals("data") || scheme.equals("blob")) {
            return false;
        }
        if (scheme.equals("intent")) {
            openIntentUri(url);
            return true;
        }
        if (scheme.equals("mailto")) {
            openExternal(new Intent(Intent.ACTION_SENDTO, Uri.parse(url)));
            return true;
        }
        if (scheme.equals("tel")) {
            openExternal(new Intent(Intent.ACTION_DIAL, Uri.parse(url)));
            return true;
        }
        // tg://, hiddify://, v2rayng://, vless://, market:// и прочие схемы приложений
        openExternal(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        return true;
    }

    private void openExternal(Intent intent) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            toast(getString(R.string.no_app_for_link));
        } catch (Exception e) {
            Log.w(TAG, "cannot open link", e);
            toast(getString(R.string.no_app_for_link));
        }
    }

    /**
     * intent://… — ссылка «открыть приложение». Страница так зовёт 1.1.1.1.
     * Чужой странице не даём запускать что попало: явные компоненты и
     * селекторы выкидываем, а «просто открыть приложение по имени пакета»
     * превращаем в запуск его главного экрана.
     */
    private void openIntentUri(String url) {
        Intent intent;
        try {
            intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
        } catch (Exception e) {
            Log.w(TAG, "bad intent uri", e);
            return;
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String pkg = intent.getPackage();
        String fallback = intent.getStringExtra("browser_fallback_url");
        boolean hasTarget = intent.getAction() != null || intent.getData() != null;
        if (!hasTarget && pkg != null) {
            Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                openExternal(launch);
                return;
            }
            if (isHttp(fallback)) {
                loadExternal(fallback);
            } else {
                toast(getString(R.string.no_app_for_link));
            }
            return;
        }
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        intent.setComponent(null);
        intent.setSelector(null);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            if (isHttp(fallback)) loadExternal(fallback);
            else toast(getString(R.string.no_app_for_link));
        } catch (Exception e) {
            Log.w(TAG, "intent failed", e);
            toast(getString(R.string.no_app_for_link));
        }
    }

    private static boolean isHttp(String url) {
        return url != null && (url.startsWith("https://") || url.startsWith("http://"));
    }

    /** Ссылкой поделились в «Антиблок» из другого приложения. */
    private void handleShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction()) || web == null) return;
        String type = intent.getType();
        if (type != null && !type.startsWith("text/")) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) return;
        web.loadUrl(PageServer.PAGE_URL + "?text=" + Uri.encode(text));
    }

    // ─── WebView ───────────────────────────────────────────────────────────

    private final class PageClient extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return server.serve(request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null) return false;
            String url = uri.toString();
            if (request.isForMainFrame() && web != null) {
                // Другой раздел витрины лежит в интернете: в APK его нет.
                String site = siteUrlForOtherSection(url);
                if (site != null) {
                    openOtherSection(site);
                    return true;
                }
                if (!url.startsWith(PageServer.BASE)) {
                    if (handleUrl(url)) return true;
                    // Чужая страница остаётся в нашем окне: запоминаем, что ушли
                    // со своей, — «Назад» должна вернуть в приложение.
                    awayFromPage = true;
                    siteStarted = false;
                    return false;
                }
            }
            return handleUrl(url);
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            if (url != null) {
                Log.i(TAG, "page started: " + url);
                if (url.startsWith(PageServer.BASE)) {
                    awayFromPage = false;
                    siteStarted = false;
                } else if (awayFromPage) {
                    siteStarted = true;
                } else {
                    // Переход на чужую страницу, который мы уже отменили, всё-таки
                    // начался. Остановить его нельзя — поднимаем WebView заново,
                    // чтобы приложение не показало чужое вместо своей страницы.
                    Log.w(TAG, "stale navigation → " + url);
                    final WebView stale = view;
                    root.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web == stale) recreateWebView();
                        }
                    });
                    return;
                }
            }
            hideError();
            progress.setVisibility(View.VISIBLE);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            progress.setVisibility(View.GONE);
            Log.i(TAG, "page loaded: " + url);
            view.evaluateJavascript(PAGE_STATE_JS, new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    Log.i(TAG, "page state: " + value);
                }
            });
            view.evaluateJavascript(PAGE_BRIDGE, null);
            Intent intent = getIntent();
            if (intent != null && intent.hasExtra(EXTRA_SELFCHECK)) {
                view.evaluateJavascript(SELFCHECK_JS, new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        Log.i(TAG, "selfcheck: " + value);
                    }
                });
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            if (isStale(request)) return;
            Log.w(TAG, "main frame error " + error.getErrorCode() + " " + error.getDescription()
                    + " " + request.getUrl());
            showError();
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (!request.isForMainFrame() || response.getStatusCode() < 400) return;
            if (isStale(request)) return;
            Log.w(TAG, "main frame http error " + response.getStatusCode() + " " + request.getUrl());
            showError();
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Метод есть только с Android 8; на более старых сюда не попадаем.
            boolean crashed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && detail.didCrash();
            Log.e(TAG, "render process gone, didCrash=" + crashed);
            recreateWebView();
            return true;
        }
    }

    private final class PageChrome extends WebChromeClient {

        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            progress.setProgress(newProgress);
            progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
        }

        @Override
        public void onShowCustomView(View view, WebChromeClient.CustomViewCallback callback) {
            if (fullscreenView != null) {
                callback.onCustomViewHidden();
                return;
            }
            fullscreenView = view;
            fullscreenCallback = callback;
            savedSystemUi = getWindow().getDecorView().getSystemUiVisibility();
            root.addView(view, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            if (web != null) web.setVisibility(View.GONE);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }

        @Override
        public void onHideCustomView() {
            exitFullscreen();
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            // Страница просит новое окно (target="_blank", window.open). Само
            // окно не показываем: ссылку разбираем здесь — приложение открывает
            // система, обычную страницу грузим в этом же WebView.
            final WebView popup = new WebView(MainActivity.this);
            popup.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    openPopup(uri == null ? null : uri.toString(), v);
                    return true;
                }
            });
            popup.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onCloseWindow(WebView window) {
                    closePopupLater(window);
                }
            });
            if (!(resultMsg.obj instanceof WebView.WebViewTransport)) {
                popup.destroy();
                return false;
            }
            popups.add(popup);
            ((WebView.WebViewTransport) resultMsg.obj).setWebView(popup);
            resultMsg.sendToTarget();
            return true;
        }

        @Override
        public void onCloseWindow(WebView window) {
            closePopupLater(window);
        }

        @Override
        public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
            if (!canShowDialogs()) {
                result.cancel();
                return true;
            }
            new AlertDialog.Builder(MainActivity.this)
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok, new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            result.confirm();
                        }
                    })
                    .setOnCancelListener(new DialogInterface.OnCancelListener() {
                        @Override
                        public void onCancel(DialogInterface dialog) {
                            result.cancel();
                        }
                    })
                    .show();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
            if (!canShowDialogs()) {
                result.cancel();
                return true;
            }
            new AlertDialog.Builder(MainActivity.this)
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok, new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            result.confirm();
                        }
                    })
                    .setNegativeButton(android.R.string.cancel, new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            result.cancel();
                        }
                    })
                    .setOnCancelListener(new DialogInterface.OnCancelListener() {
                        @Override
                        public void onCancel(DialogInterface dialog) {
                            result.cancel();
                        }
                    })
                    .show();
            return true;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage message) {
            Log.d(TAG, "console " + message.messageLevel() + ": " + message.message()
                    + " (" + message.sourceId() + ":" + message.lineNumber() + ")");
            return true;
        }
    }

    private final class PageDownloads implements DownloadListener {
        @Override
        public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                    String mimeType, long contentLength) {
            if (!isHttp(url)) {
                toast(getString(R.string.download_only_in_browser));
                return;
            }
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                toast(getString(R.string.download_in_browser));
            } catch (Exception e) {
                Log.w(TAG, "cannot open download url", e);
                toast(getString(R.string.open_in_browser_failed));
            }
        }
    }

    /** Ссылка из окна-пустышки: приложение — системой, страницу — в основном WebView. */
    private void openPopup(String url, final WebView popup) {
        boolean handled = false;
        if (url != null) {
            String site = siteUrlForOtherSection(url);
            if (site != null && web != null) {
                openOtherSection(site);
                handled = true;
            } else if (handleUrl(url)) {
                handled = true;
            } else if (isHttp(url) && web != null) {
                loadExternal(url);
                handled = true;
            }
        }
        if (handled) closePopupLater(popup);
    }

    /** Другой раздел витрины: в APK его нет, открываем из сети в этом же окне. */
    private void openOtherSection(String site) {
        Log.i(TAG, "other section → " + site);
        awayFromPage = true;
        siteStarted = false;
        web.loadUrl(site);
    }

    /**
     * Чужая страница в нашем окне. Приложение должно помнить, что ушло со своей
     * страницы: «Назад» вернёт в приложение, а зависший переход не покажет
     * чужое поверх своей страницы.
     */
    private void loadExternal(String url) {
        awayFromPage = true;
        siteStarted = false;
        web.loadUrl(url);
    }

    /** Возврат на страницу приложения: останавливаем чужую загрузку и открываем свою. */
    private void returnToPage() {
        Log.i(TAG, "back → page");
        awayFromPage = false;
        siteStarted = false;
        hideError();
        web.stopLoading();
        web.loadUrl(PageServer.PAGE_URL);
    }

    /** Ошибка зависшего перехода на чужую страницу, который мы уже отменили. */
    private boolean isStale(WebResourceRequest request) {
        Uri uri = request.getUrl();
        return uri != null && !awayFromPage && !uri.toString().startsWith(PageServer.BASE);
    }

    /**
     * Адрес другого раздела витрины (главная, VPN…) в интернете.
     *
     * В APK лежит только «Антиблок» и общие файлы, поэтому ссылка вида
     * appassets.androidplatform.net/assets/vpn/ внутри приложения дала бы
     * ошибку 404. Такой адрес переписываем на публичный: страница откроется
     * из сети в том же окне.
     *
     * @return публичный адрес раздела или null, если ссылка ведёт внутрь APK
     */
    private static String siteUrlForOtherSection(String url) {
        if (url == null) return null;
        Uri uri;
        try {
            uri = Uri.parse(url);
        } catch (Exception e) {
            return null;
        }
        if (!PageServer.HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if (path == null || !path.startsWith("/assets/")) return null;
        String rel = path.substring("/assets/".length());
        if (rel.isEmpty() || rel.contains("..")) return null;
        if (rel.startsWith("antiblock/") || rel.startsWith("shared/")
                || rel.startsWith("ratcore/") || rel.startsWith("site/")) return null;
        StringBuilder out = new StringBuilder(SITE_ROOT).append(rel);
        if (uri.getEncodedQuery() != null) out.append('?').append(uri.getEncodedQuery());
        if (uri.getEncodedFragment() != null) out.append('#').append(uri.getEncodedFragment());
        return out.toString();
    }

    /** Убираем окно не прямо в его обработчике, а следующим шагом. */
    private void closePopupLater(final WebView popup) {
        root.post(new Runnable() {
            @Override
            public void run() {
                destroyPopup(popup);
            }
        });
    }

    private void destroyPopup(WebView popup) {
        if (popup != null && popups.remove(popup)) popup.destroy();
    }

    private void destroyPopups() {
        for (WebView popup : popups) popup.destroy();
        popups.clear();
    }

    private void exitFullscreen() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        if (web != null) web.setVisibility(View.VISIBLE);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(savedSystemUi);
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (callback != null) callback.onCustomViewHidden();
    }

    // ─── Экран ошибки ──────────────────────────────────────────────────────

    private void showError() {
        if (errorView != null || web == null) return;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(24), dp(24), dp(24), dp(24));
        box.setBackgroundColor(getColor(R.color.window_bg));

        TextView title = new TextView(this);
        title.setText(R.string.error_title);
        title.setTextSize(20f);
        title.setTextColor(getColor(R.color.ink));
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView sub = new TextView(this);
        sub.setText(R.string.error_sub);
        sub.setTextSize(15f);
        sub.setTextColor(getColor(R.color.ink_dim));
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(12);
        slp.bottomMargin = dp(20);
        box.addView(sub, slp);

        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);

        Button retry = new Button(this);
        retry.setText(R.string.error_retry);
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                hideError();
                if (web != null) web.reload();
            }
        });
        box.addView(retry, blp);

        if (web.canGoBack()) {
            Button back = new Button(this);
            back.setText(R.string.error_back);
            back.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    hideError();
                    if (web != null) web.goBack();
                }
            });
            box.addView(back, blp);
        }

        errorView = box;
        root.addView(box, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void hideError() {
        if (errorView == null) return;
        root.removeView(errorView);
        errorView = null;
    }

    // ─── Мелочи ────────────────────────────────────────────────────────────

    private boolean canShowDialogs() {
        return !isFinishing() && !isDestroyed();
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }
}
