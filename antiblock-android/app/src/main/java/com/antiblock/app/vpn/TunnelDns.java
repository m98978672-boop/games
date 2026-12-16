package com.antiblock.app.vpn;

import com.antiblock.app.logic.TunnelLogic;
import com.antiblock.app.logic.TunRouter;

import java.io.IOException;
import java.util.Arrays;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * DNS для встроенного VPN. В туннеле нет своего DNS-сервера: запросы
 * приложений приходят на виртуальный адрес, а здесь пересылаются через узел
 * на обычный публичный DNS (по TCP — так не нужна поддержка UDP на узле).
 *
 * Ответы ненадолго кэшируются, чтобы один и тот же домен не открывал новое
 * соединение до узла на каждый запрос.
 */
public final class TunnelDns implements TunRouter.Dns {

    /** Яндекс отвечает и из России, и из-за границы; Google — запасной. */
    private static final String[] SERVERS = { "77.88.8.8", "8.8.8.8" };
    private static final int DNS_PORT = 53;
    /** Больше этого в UDP не отдаём: иначе пакет не пролезет в MTU туннеля. */
    private static final int MAX_UDP = 1232;
    private static final int MAX_PENDING = 48;
    private static final int CACHE_SIZE = 128;
    private static final long TTL_OK_MS = 60_000L;
    private static final long TTL_FAIL_MS = 10_000L;

    private final VlessDialer dialer;
    private final TunRouter.Link link;
    private final int serverIp;
    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    /** Кэш ответов: не больше CACHE_SIZE записей, самые старые уходят первыми. */
    private final LinkedHashMap<String, Entry> cache = new LinkedHashMap<String, Entry>(64, 0.75f, true);
    private final Object pendingLock = new Object();
    private int pending;
    private volatile boolean closed;

    /** serverIp — адрес DNS-сервера, который приложение объявило в туннеле. */
    public TunnelDns(VlessDialer dialer, TunRouter.Link link, int serverIp) {
        this.dialer = dialer;
        this.link = link;
        this.serverIp = serverIp;
    }

    @Override
    public void query(byte[] q, int len, int clientIp, int clientPort) {
        if (closed || len < 12 || len > 4096) return;
        String key = TunnelLogic.dnsKey(q, len);
        if (key.isEmpty()) return;
        Entry cached = cached(key);
        if (cached != null && cached.until > System.currentTimeMillis()) {
            reply(withId(cached.response, TunnelLogic.dnsId(q, len)), clientIp, clientPort);
            return;
        }
        synchronized (pendingLock) {
            if (pending >= MAX_PENDING) return;
            pending++;
        }
        final byte[] query = Arrays.copyOf(q, len);
        try {
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        resolve(query, key, clientIp, clientPort);
                    } finally {
                        synchronized (pendingLock) {
                            pending--;
                        }
                    }
                }
            });
        } catch (RuntimeException e) {
            synchronized (pendingLock) {
                pending--;
            }
        }
    }

    private void resolve(byte[] q, String key, int clientIp, int clientPort) {
        byte[] answer = null;
        for (String server : SERVERS) {
            answer = ask(server, q);
            if (answer != null) break;
        }
        if (answer == null) {
            byte[] failed = servfail(q);
            if (failed != null) reply(failed, clientIp, clientPort);
            return;
        }
        int rcode = TunnelLogic.dnsRcode(answer, answer.length);
        boolean useful = rcode == 0 && TunnelLogic.dnsCount(answer, answer.length) > 1;
        remember(key, new Entry(answer, System.currentTimeMillis() + (useful ? TTL_OK_MS : TTL_FAIL_MS)));
        reply(withId(answer, TunnelLogic.dnsId(q, q.length)), clientIp, clientPort);
    }

    private Entry cached(String key) {
        synchronized (cache) {
            return cache.get(key);
        }
    }

    private void remember(String key, Entry entry) {
        synchronized (cache) {
            cache.put(key, entry);
            while (cache.size() > CACHE_SIZE) {
                Iterator<String> it = cache.keySet().iterator();
                if (!it.hasNext()) break;
                it.next();
                it.remove();
            }
        }
    }

    /** Один запрос через узел: длина, запрос, длина, ответ. */
    private byte[] ask(String server, byte[] q) {
        TunRouter.Pipe pipe = null;
        try {
            pipe = dialer.openDns(server, DNS_PORT);
            byte[] framed = new byte[2 + q.length];
            framed[0] = (byte) (q.length >> 8);
            framed[1] = (byte) q.length;
            System.arraycopy(q, 0, framed, 2, q.length);
            pipe.write(framed, 0, framed.length);
            byte[] two = new byte[2];
            if (!readFully(pipe, two, 2)) return null;
            int size = TunnelLogic.u16(two, 0);
            if (size < 12 || size > 65535) return null;
            byte[] response = new byte[size];
            if (!readFully(pipe, response, size)) return null;
            if (TunnelLogic.dnsId(response, size) != TunnelLogic.dnsId(q, q.length)) return null;
            if (!TunnelLogic.dnsQuestion(response, size).equals(TunnelLogic.dnsQuestion(q, q.length))) return null;
            return response;
        } catch (IOException e) {
            return null;
        } catch (RuntimeException e) {
            return null;
        } finally {
            if (pipe != null) pipe.close();
        }
    }

    /**
     * Прочитать ровно len байт. Поток читает в начало буфера, поэтому каждый
     * раз берём буфер ровно на остаток — так ни один байт не потеряется.
     */
    private static boolean readFully(TunRouter.Pipe pipe, byte[] b, int len) throws IOException {
        int off = 0;
        while (off < len) {
            byte[] chunk = new byte[len - off];
            int n = pipe.read(chunk);
            if (n <= 0) return false;
            System.arraycopy(chunk, 0, b, off, n);
            off += n;
        }
        return true;
    }

    private void reply(byte[] response, int clientIp, int clientPort) {
        if (response == null || closed) return;
        byte[] body = TunnelLogic.dnsTruncate(response, MAX_UDP);
        byte[] packet = TunnelLogic.udpPacket(serverIp, clientIp, DNS_PORT, clientPort, body, 0, body.length);
        link.send(packet, packet.length);
    }

    /** Тот же вопрос, но с ответом «сервер не смог». */
    static byte[] servfail(byte[] q) {
        int end = TunnelLogic.dnsQuestionEnd(q, q.length);
        if (end < 0) return null;
        byte[] out = Arrays.copyOf(q, end);
        out[2] = (byte) (q[2] | 0x80);
        out[3] = (byte) ((q[3] & 0xF0) | 0x02);
        out[4] = 0;
        out[5] = 1;
        out[6] = 0;
        out[7] = 0;
        out[8] = 0;
        out[9] = 0;
        out[10] = 0;
        out[11] = 0;
        return out;
    }

    /** Ответ с тем же идентификатором, что и в запросе. */
    static byte[] withId(byte[] response, int id) {
        byte[] out = Arrays.copyOf(response, response.length);
        out[0] = (byte) (id >> 8);
        out[1] = (byte) id;
        return out;
    }

    /** Остановить: новые запросы не принимаем, потоки закрываем. */
    public void close() {
        closed = true;
        pool.shutdownNow();
        synchronized (cache) {
            cache.clear();
        }
    }

    private static final class Entry {
        final byte[] response;
        final long until;

        Entry(byte[] response, long until) {
            this.response = response;
            this.until = until;
        }
    }
}
