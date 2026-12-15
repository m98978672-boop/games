package com.antiblock.app.net;

import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.util.Locale;

/**
 * Обычные HTTP-запросы с телефона — так же, как страница делала fetch():
 * без прокси-посредников и без серверов «Антиблока». Всё, что скачивается
 * (списки прокси и инстансов, ответы API), приходит из публичных источников
 * и считается недоверенным вводом: разбирается в логике, а не выполняется.
 */
public final class Http {

    private Http() { }

    private static final String TAG = "AntiblockNet";
    public static final String UA = "Antiblock/1.0 (Android)";

    /** Ответ сервера. */
    public static final class Resp {
        /** Код ответа. */
        public final int code;
        /** Тело (не больше maxBytes) или null, если читать нечего. */
        public final String body;
        /** Куда перенаправляют (для 3xx) или null. */
        public final String location;
        /** Сколько миллисекунд занял запрос целиком. */
        public final long ms;

        Resp(int code, String body, String location, long ms) {
            this.code = code;
            this.body = body;
            this.location = location;
            this.ms = ms;
        }

        public boolean ok() {
            return code >= 200 && code < 300;
        }
    }

    private static long elapsed(long startedNs) {
        return (System.nanoTime() - startedNs) / 1_000_000L;
    }

    /**
     * GET. Возвращает null, если до ответа не дошло (DNS, сброс, таймаут).
     *
     * @param follow    идти ли по перенаправлениям
     * @param maxBytes  сколько байт тела максимум читать (0 — не читать)
     */
    public static Resp get(String url, int timeoutMs, boolean follow, int maxBytes) {
        return get(url, timeoutMs, follow, maxBytes, "*/*");
    }

    /** GET с заголовком Accept (для DoH — application/dns-json). */
    public static Resp get(String url, int timeoutMs, boolean follow, int maxBytes, String accept) {
        if (url == null || url.isEmpty()) return null;
        long started = System.nanoTime();
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setInstanceFollowRedirects(follow);
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setUseCaches(false);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", UA);
            conn.setRequestProperty("Accept", accept);
            conn.setRequestProperty("Cache-Control", "no-cache");
            if (maxBytes == 0) conn.setRequestProperty("Range", "bytes=0-0");
            int code = conn.getResponseCode();
            String body = maxBytes > 0 ? read(conn, code, maxBytes) : null;
            return new Resp(code, body, conn.getHeaderField("Location"), elapsed(started));
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** GET с перенаправлениями; тело или null, если ответ не 2xx. */
    public static String text(String url, int timeoutMs) {
        Resp r = get(url, timeoutMs, true, 4 * 1024 * 1024);
        return r != null && r.ok() ? r.body : null;
    }

    /** GET с перенаправлениями; тело или null при любой ошибке. */
    public static String textAny(String url, int timeoutMs, int maxBytes) {
        Resp r = get(url, timeoutMs, true, maxBytes);
        return r != null && r.body != null ? r.body : null;
    }

    /**
     * Жив ли адрес. Ответ сервера с любым кодом — жив: блокировка выглядит
     * иначе (сброс, таймаут, подмена DNS). Единственное исключение —
     * перенаправление с https на http: так выглядит заглушка провайдера.
     */
    public static boolean probe(String url, int timeoutMs) {
        Resp r = get(url, timeoutMs, false, 0);
        if (r == null) return false;
        if (r.code >= 300 && r.code < 400 && r.location != null) {
            String to = r.location.trim().toLowerCase(Locale.US);
            if (to.startsWith("http://") && url.regionMatches(true, 0, "https://", 0, 8)) return false;
        }
        return true;
    }

    /**
     * Открыт ли TCP-порт: без TLS и без HTTP. В белом списке соединение с
     * сервером VPN может проходить на уровне TCP, а может обрываться —
     * это и проверяем.
     */
    public static boolean tcp(String host, int port, int timeoutMs) {
        Socket socket = new Socket();
        try {
            socket.connect(new InetSocketAddress(host, port), timeoutMs);
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            try {
                socket.close();
            } catch (Exception ignored) {
                // сокет уже закрыт
            }
        }
    }

    private static String read(HttpURLConnection conn, int code, int maxBytes) {
        InputStream in = null;
        try {
            in = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream(Math.min(maxBytes, 64 * 1024));
            byte[] buf = new byte[8192];
            int total = 0;
            while (total < maxBytes) {
                int n = in.read(buf, 0, Math.min(buf.length, maxBytes - total));
                if (n < 0) break;
                out.write(buf, 0, n);
                total += n;
            }
            return new String(out.toByteArray(), "UTF-8");
        } catch (Exception e) {
            Log.w(TAG, "read failed: " + e);
            return null;
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (Exception ignored) {
                    // поток уже закрыт
                }
            }
        }
    }
}
