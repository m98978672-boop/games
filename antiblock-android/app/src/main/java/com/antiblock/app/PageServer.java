package com.antiblock.app;

import android.content.Context;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Отдаёт страницу «Антиблок» из APK.
 *
 * Страница лежит в assets/antiblock и открывается по адресу
 * https://appassets.androidplatform.net/assets/antiblock/index.html.
 * Это настоящий https, поэтому внутри работают всё, что требует защищённого
 * контекста: WebCrypto, буфер обмена, localStorage. Сеть для оболочки не нужна:
 * приложение открывается даже там, где GitHub Pages заблокирован.
 *
 * Живые данные (списки прокси, статус проверок, инстансы плеера) берём с того
 * же сайта, что и в браузере; если сеть недоступна — из снимка в APK.
 */
final class PageServer {

    private static final String TAG = "AntiblockPage";
    static final String HOST = "appassets.androidplatform.net";
    static final String BASE = "https://" + HOST + "/assets/";
    static final String PAGE_URL = BASE + "antiblock/index.html";

    /** Откуда берём живые данные, если сеть есть. */
    private static final String LIVE_BASE = "https://m98978672-boop.github.io/games/antiblock/";
    private static final String[] LIVE_FILES = {
            "antiblock/proxies.json",
            "antiblock/status.json",
            "antiblock/instances.json",
    };
    /** Service worker в приложении не нужен: оболочка и так лежит в APK. */
    private static final String NO_SERVICE_WORKER = "antiblock/sw.js";
    private static final String ASSET_PREFIX = "/assets/";
    private static final int LIVE_CONNECT_MS = 4000;
    private static final int LIVE_READ_MS = 6000;
    private static final int LIVE_MAX_BYTES = 8 * 1024 * 1024;
    /** Если сайт недоступен, не мучаем сеть на каждом запросе: 10 минут отдаём снимок. */
    private static final long LIVE_RETRY_MS = 10L * 60L * 1000L;

    private final Context context;
    /** До какого момента считаем сайт недоступным (0 — пробуем снова). */
    private volatile long liveDownUntil;

    PageServer(Context context) {
        this.context = context.getApplicationContext();
    }

    /** Ответ для запроса страницы или null, если запрос не наш. */
    WebResourceResponse serve(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (uri == null || !HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if (path == null || !path.startsWith(ASSET_PREFIX)) return notFound();
        if (!"GET".equalsIgnoreCase(request.getMethod())) return notFound();
        String rel = path.substring(ASSET_PREFIX.length());
        if (rel.isEmpty() || rel.contains("..") || rel.startsWith("/")) return notFound();
        if (NO_SERVICE_WORKER.equals(rel)) return notFound();
        for (String live : LIVE_FILES) {
            if (live.equals(rel)) {
                WebResourceResponse fresh = fetchLive(live, uri.getEncodedQuery());
                if (fresh != null) return fresh;
                break;
            }
        }
        return fromAssets(rel);
    }

    private WebResourceResponse fromAssets(String rel) {
        try {
            InputStream in = context.getAssets().open(rel);
            String mime = mimeOf(rel);
            return response(mime, 200, "OK", in);
        } catch (IOException e) {
            Log.w(TAG, "нет файла в APK: " + rel);
            return notFound();
        }
    }

    /** Свежие данные с сайта; null — сеть недоступна, отдаём снимок из APK. */
    private WebResourceResponse fetchLive(String rel, String encodedQuery) {
        if (System.currentTimeMillis() < liveDownUntil) return null;
        HttpURLConnection conn = null;
        try {
            String name = rel.substring(rel.lastIndexOf('/') + 1);
            URL url = new URL(LIVE_BASE + name + (encodedQuery != null ? "?" + encodedQuery : ""));
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(LIVE_CONNECT_MS);
            conn.setReadTimeout(LIVE_READ_MS);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("Cache-Control", "no-cache");
            if (conn.getResponseCode() != 200) {
                liveDownUntil = System.currentTimeMillis() + LIVE_RETRY_MS;
                return null;
            }
            byte[] body = readAll(conn.getInputStream(), LIVE_MAX_BYTES);
            liveDownUntil = 0L;
            return response("application/json", 200, "OK", new ByteArrayInputStream(body));
        } catch (Exception e) {
            liveDownUntil = System.currentTimeMillis() + LIVE_RETRY_MS;
            Log.d(TAG, "живые данные недоступны (" + rel + "): " + e);
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static WebResourceResponse response(String mime, int status, String reason, InputStream in) {
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Cache-Control", "no-store");
        boolean text = mime.startsWith("text/") || mime.contains("json") || mime.contains("javascript") || mime.contains("xml");
        return new WebResourceResponse(mime, text ? "UTF-8" : null, status, reason, headers, in);
    }

    private static WebResourceResponse notFound() {
        byte[] body = "not found".getBytes(StandardCharsets.UTF_8);
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(body));
    }

    private static String mimeOf(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".txt") || p.endsWith(".md")) return "text/plain";
        return "application/octet-stream";
    }

    private static byte[] readAll(InputStream in, int max) throws IOException {
        try (InputStream stream = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = stream.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > max) throw new IOException("файл слишком большой");
            }
            return out.toByteArray();
        }
    }
}
