package com.antiblock.app.logic;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Поток до узла по протоколу VLESS: поверх TLS, транспорт — TCP или WebSocket.
 *
 * Открывается так: соединились с узлом по TLS, (для WebSocket — переключились
 * на WebSocket), отправили заголовок VLESS с адресом назначения, прочитали
 * двухбайтовый ответ — дальше идёт обычный поток байт.
 *
 * Класс чистый: Android не нужен, потоки ввода-вывода передаются снаружи.
 */
public final class VlessPipe implements TunRouter.Pipe {

    private static final int MAX_HTTP = 8 * 1024;

    private final InputStream in;
    private final OutputStream out;
    private final boolean ws;
    private final boolean datagram;
    private final TunnelLogic.WsReader frames = new TunnelLogic.WsReader();
    private final byte[] socketBuf = new byte[16 * 1024];
    private final Object writeLock = new Object();

    private boolean closed;
    private boolean eof;
    /** Терпеть ли молчание сокета (таймаут чтения) — для долгоживущих соединений. */
    private boolean patient;

    private VlessPipe(InputStream in, OutputStream out, boolean ws, boolean datagram) {
        this.in = in;
        this.out = out;
        this.ws = ws;
        this.datagram = datagram;
    }

    /**
     * Открыть поток до адреса через узел. command — {@link TunnelLogic#VLESS_TCP}
     * или {@link TunnelLogic#VLESS_UDP} (тогда каждый пакет идёт с префиксом длины).
     */
    public static VlessPipe open(VlessLogic.Node node, String host, int port, int command,
                                 InputStream in, OutputStream out) throws IOException {
        byte[] request = TunnelLogic.vlessRequest(node.uuid, host, port, command);
        if (request == null) throw new IOException("адрес назначения не подходит");
        boolean ws = "ws".equals(node.type);
        VlessPipe pipe = new VlessPipe(in, out, ws, command == TunnelLogic.VLESS_UDP);
        if (ws) pipe.upgrade(node);
        pipe.send(request, 0, request.length);
        pipe.out.flush();
        pipe.skipResponse();
        return pipe;
    }

    /** Переключиться на WebSocket: запрос, ответ «101 Switching Protocols». */
    private void upgrade(VlessLogic.Node node) throws IOException {
        byte[] keyBytes = new byte[16];
        TunnelLogic.nextMask(keyBytes);
        String host = node.host.isEmpty() ? TunnelLogic.sniOf(node) : node.host;
        byte[] request = TunnelLogic.wsHandshake(node.path, host, TunnelLogic.base64(keyBytes));
        out.write(request);
        out.flush();

        byte[] response = new byte[MAX_HTTP];
        int len = 0;
        while (len < response.length) {
            int n = in.read(response, len, response.length - len);
            if (n < 0) throw new IOException("узел закрыл соединение на переключении");
            len += n;
            int end = headerEnd(response, len);
            if (end < 0) continue;
            if (!status101(response, end)) {
                throw new IOException("узел не принял WebSocket: " + statusLine(response, end));
            }
            // Остаток ответа — это уже кадры WebSocket.
            if (end < len) frames.feed(response, end, len - end);
            return;
        }
        throw new IOException("слишком длинный ответ на переключение");
    }

    /** Где кончаются заголовки HTTP (после \r\n\r\n); -1 — ещё не дочитали. */
    public static int headerEnd(byte[] b, int len) {
        for (int i = 3; i < len; i++) {
            if (b[i] == '\n' && b[i - 1] == '\r' && b[i - 2] == '\n' && b[i - 3] == '\r') return i + 1;
        }
        return -1;
    }

    private static boolean status101(byte[] b, int end) {
        return end >= 12 && b[0] == 'H' && b[1] == 'T' && b[2] == 'T' && b[3] == 'P'
                && b[9] == '1' && b[10] == '0' && b[11] == '1';
    }

    private static String statusLine(byte[] b, int end) {
        int stop = 0;
        while (stop < end && b[stop] != '\r' && b[stop] != '\n') stop++;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < stop && sb.length() < 80; i++) sb.append((char) (b[i] & 0xFF));
        return sb.toString();
    }

    /** Прочитать и пропустить заголовок ответа VLESS. */
    private void skipResponse() throws IOException {
        byte[] first = new byte[2];
        if (!fill(first, 0, 2)) throw new IOException("узел не ответил");
        int skip = 2 + (first[1] & 0xFF);
        if (skip > 2) {
            byte[] rest = new byte[skip - 2];
            if (!fill(rest, 0, rest.length)) throw new IOException("ответ узла оборвался");
        }
    }

    /** Прочитать ровно len байт; false — поток закончился раньше. */
    private boolean fill(byte[] b, int off, int len) throws IOException {
        while (off < len) {
            int n = rawRead(b, off, len - off);
            if (n < 0) return false;
            off += n;
        }
        return true;
    }

    /** Байты потока: из сокета или из кадров WebSocket. */
    private int rawRead(byte[] b, int off, int len) throws IOException {
        if (eof || closed) return -1;
        if (!ws) {
            int n = in.read(b, off, len);
            if (n <= 0) {
                eof = true;
                return -1;
            }
            return n;
        }
        while (true) {
            int n = frames.read(b, off, len);
            // На ping отвечаем всегда — даже если сервер уже закрывает соединение.
            if (frames.takePing()) answerPing();
            if (n < 0 || frames.closed()) {
                eof = true;
                return -1;
            }
            if (n > 0) return n;
            int got;
            try {
                got = in.read(socketBuf, 0, socketBuf.length);
            } catch (java.io.InterruptedIOException e) {
                // Сокет молчит: возможно, пришёл ping, на который пора ответить.
                if (!patient) throw e;
                if (frames.takePing()) answerPing();
                continue;
            }
            if (got < 0) {
                eof = true;
                return -1;
            }
            frames.feed(socketBuf, 0, got);
        }
    }

    /** Ответить на ping; сбой записи не важен — соединение уже закрывается. */
    private void answerPing() {
        byte[] mask = new byte[4];
        TunnelLogic.nextMask(mask);
        byte[] frame = TunnelLogic.wsFrame(new byte[0], 0, 0, TunnelLogic.WS_PONG, mask);
        try {
            synchronized (writeLock) {
                out.write(frame);
                out.flush();
            }
        } catch (IOException e) {
            // сервер закрыл соединение
        }
    }

    @Override
    public int read(byte[] b) throws IOException {
        if (closed || eof) return -1;
        if (!datagram) return rawRead(b, 0, b.length);
        // Дейтаграмма: двухбайтовая длина, затем тело.
        byte[] two = new byte[2];
        if (!fill(two, 0, 2)) return -1;
        int len = TunnelLogic.u16(two, 0);
        if (len == 0) throw new IOException("пустая дейтаграмма");
        if (len > b.length) throw new IOException("дейтаграмма длиннее буфера");
        if (!fill(b, 0, len)) return -1;
        return len;
    }

    @Override
    public void write(byte[] b, int off, int len) throws IOException {
        if (closed) throw new IOException("поток закрыт");
        if (len <= 0) return;
        if (datagram) {
            if (len > 65535) throw new IOException("дейтаграмма слишком длинная");
            byte[] framed = new byte[2 + len];
            framed[0] = (byte) (len >> 8);
            framed[1] = (byte) len;
            System.arraycopy(b, off, framed, 2, len);
            send(framed, 0, framed.length);
            return;
        }
        send(b, off, len);
    }

    private void send(byte[] b, int off, int len) throws IOException {
        byte[] data = b;
        int from = off;
        int size = len;
        if (ws) {
            byte[] mask = new byte[4];
            TunnelLogic.nextMask(mask);
            data = TunnelLogic.wsFrame(b, off, len, TunnelLogic.WS_BINARY, mask);
            from = 0;
            size = data.length;
        }
        synchronized (writeLock) {
            out.write(data, from, size);
            out.flush();
        }
    }

    @Override
    public void close() {
        if (closed) return;
        closed = true;
        try {
            in.close();
        } catch (IOException e) {
            // уже закрыт
        }
        try {
            out.close();
        } catch (IOException e) {
            // уже закрыт
        }
    }

    /**
     * Долгоживущее соединение: молчание сокета не считается ошибкой (нужно,
     * чтобы отвечать на ping, пока данных нет). По умолчанию таймаут чтения —
     * ошибка: так проверка узла и DNS не висят.
     */
    public void patient(boolean value) {
        patient = value;
    }

    /** Закрыт ли поток. */
    public boolean isClosed() {
        return closed;
    }
}
