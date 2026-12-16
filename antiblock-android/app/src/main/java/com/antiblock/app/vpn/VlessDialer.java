package com.antiblock.app.vpn;

import android.os.Build;

import com.antiblock.app.logic.TunnelLogic;
import com.antiblock.app.logic.TunRouter;
import com.antiblock.app.logic.VlessLogic;
import com.antiblock.app.logic.VlessPipe;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.Collections;

import javax.net.ssl.SNIHostName;
import javax.net.ssl.SNIServerName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Соединения до узла: TCP → TLS → (WebSocket) → VLESS.
 *
 * Сокет до узла уводится в обход туннеля ({@link Protector}), иначе он сам
 * попадёт в свой же туннель. Адрес узла — всегда IP: домены разрешаются
 * заранее, до включения туннеля.
 */
public final class VlessDialer implements TunRouter.Dialer {

    /** Кто уводит сокет в обход туннеля (это делает VpnService). */
    public interface Protector {
        boolean protect(Socket socket);
    }

    private static final int CONNECT_MS = 5000;
    private static final int HANDSHAKE_MS = 8000;
    private static final int DNS_MS = 6000;
    /** Молчание WebSocket-соединения, после которого ждём ping: не ошибка. */
    private static final int WS_IDLE_MS = 30_000;

    private final Protector protector;
    private final Object lock = new Object();
    private VlessLogic.Node node;
    private String ip;
    private int consecutiveFailures;
    private long opened;
    private long failed;

    public VlessDialer(Protector protector) {
        this.protector = protector;
    }

    /** Сделать узел рабочим: новые соединения пойдут через него. */
    public void select(VlessLogic.Node n, String address) {
        synchronized (lock) {
            node = n;
            ip = address;
            consecutiveFailures = 0;
        }
    }

    /** Текущий узел; null — не выбран. */
    public VlessLogic.Node current() {
        synchronized (lock) {
            return node;
        }
    }

    /** Сколько соединений подряд не удалось открыть. */
    public int failures() {
        synchronized (lock) {
            return consecutiveFailures;
        }
    }

    public long opened() {
        synchronized (lock) {
            return opened;
        }
    }

    public long failed() {
        synchronized (lock) {
            return failed;
        }
    }

    /** Поток до адреса через текущий узел: для всего трафика приложений. */
    @Override
    public TunRouter.Pipe dial(String host, int port) throws IOException {
        VlessLogic.Node n;
        String address;
        synchronized (lock) {
            n = node;
            address = ip;
        }
        if (n == null || address == null) throw new IOException("узел не выбран");
        TunRouter.Pipe pipe = connect(n, address, host, port, TunnelLogic.VLESS_TCP, -1, true);
        synchronized (lock) {
            opened++;
            consecutiveFailures = 0;
        }
        return pipe;
    }

    /** Поток до DNS-сервера через текущий узел: с таймаутом на чтение. */
    public TunRouter.Pipe openDns(String host, int port) throws IOException {
        VlessLogic.Node n;
        String address;
        synchronized (lock) {
            n = node;
            address = ip;
        }
        if (n == null || address == null) throw new IOException("узел не выбран");
        return connect(n, address, host, port, TunnelLogic.VLESS_TCP, DNS_MS, true);
    }

    /** Поток до адреса через указанный узел — для проверки кандидатов. */
    public TunRouter.Pipe open(VlessLogic.Node n, String address, String host, int port) throws IOException {
        return connect(n, address, host, port, TunnelLogic.VLESS_TCP, HANDSHAKE_MS, false);
    }

    /**
     * readTimeoutMs < 0 — долгоживущее соединение (трафик приложений): ждём
     * данных сколько угодно, отвечая на ping.
     */
    private TunRouter.Pipe connect(VlessLogic.Node n, String address, String host, int port, int command,
                                   int readTimeoutMs, boolean track) throws IOException {
        Socket raw = new Socket();
        try {
            if (!protector.protect(raw)) throw new IOException("не удалось увести сокет в обход туннеля");
            raw.connect(new InetSocketAddress(address, n.port), CONNECT_MS);
            raw.setTcpNoDelay(true);
            SSLSocket tls = wrap(raw, TunnelLogic.sniOf(n), alpnFor(n), n.port);
            VlessPipe pipe = VlessPipe.open(n, host, port, command, tls.getInputStream(), tls.getOutputStream());
            if (readTimeoutMs < 0) {
                pipe.patient(true);
                tls.setSoTimeout("ws".equals(n.type) ? WS_IDLE_MS : 0);
            } else {
                tls.setSoTimeout(readTimeoutMs);
            }
            return new SocketPipe(pipe, tls);
        } catch (IOException e) {
            if (track) countFailure();
            closeQuietly(raw);
            throw e;
        } catch (RuntimeException e) {
            if (track) countFailure();
            closeQuietly(raw);
            throw new IOException("сбой соединения с узлом", e);
        }
    }

    private void countFailure() {
        synchronized (lock) {
            failed++;
            consecutiveFailures++;
        }
    }

    private static void closeQuietly(Socket socket) {
        try {
            socket.close();
        } catch (IOException e) {
            // уже закрыт
        }
    }

    /** Протоколы, которые предлагаем узлу. Для WebSocket нужен HTTP/1.1. */
    static String alpnFor(VlessLogic.Node n) {
        if ("ws".equals(n.type)) return "http/1.1";
        return n.alpn;
    }

    /**
     * TLS поверх уже открытого сокета: имя сервера (SNI) и проверка, что
     * сертификат выдан именно этому имени.
     */
    static SSLSocket wrap(Socket raw, String sni, String alpn, int port) throws IOException {
        SSLSocketFactory factory = (SSLSocketFactory) SSLSocketFactory.getDefault();
        SSLSocket socket = (SSLSocket) factory.createSocket(raw, sni, port, true);
        try {
            socket.setUseClientMode(true);
            socket.setSoTimeout(HANDSHAKE_MS);
            SSLParameters params = socket.getSSLParameters();
            params.setEndpointIdentificationAlgorithm("HTTPS");
            if (!VlessLogic.isIp(sni)) {
                try {
                    params.setServerNames(Collections.<SNIServerName>singletonList(new SNIHostName(sni)));
                } catch (IllegalArgumentException e) {
                    // имя не похоже на домен — SNI не отправляем
                }
            }
            // ALPN появился в Android 10; на более старых оставляем то, что выберет сервер.
            if (alpn != null && !alpn.isEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                String[] protocols = alpn.split(",");
                for (int i = 0; i < protocols.length; i++) protocols[i] = protocols[i].trim();
                params.setApplicationProtocols(protocols);
            }
            socket.setSSLParameters(params);
            socket.startHandshake();
            return socket;
        } catch (IOException e) {
            closeQuietly(socket);
            throw e;
        } catch (RuntimeException e) {
            closeQuietly(socket);
            throw new IOException("TLS не установился", e);
        }
    }

    /** Поток VLESS, который при закрытии закрывает и сокет. */
    private static final class SocketPipe implements TunRouter.Pipe {
        private final TunRouter.Pipe pipe;
        private final Socket socket;

        SocketPipe(TunRouter.Pipe pipe, Socket socket) {
            this.pipe = pipe;
            this.socket = socket;
        }

        @Override
        public void write(byte[] b, int off, int len) throws IOException {
            pipe.write(b, off, len);
        }

        @Override
        public int read(byte[] b) throws IOException {
            return pipe.read(b);
        }

        @Override
        public void close() {
            pipe.close();
            closeQuietly(socket);
        }
    }
}
