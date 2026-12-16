package com.antiblock.app.logic;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;

/**
 * Маршрутизатор встроенного VPN: превращает IP-пакеты от системы в потоки к
 * узлу и обратно.
 *
 * Система отдаёт приложению «сырые» пакеты (TUN-интерфейс). Здесь — свой
 * маленький сетевой стек:
 *   TCP — отвечаем на установку соединения, принимаем и отправляем данные,
 *         следим за окном и подтверждениями, закрываем соединение;
 *   UDP/53 — запросы DNS отдаём наружу (их решает DoH через туннель);
 *   остальной UDP и IPv6 — отвечаем «недоступно», чтобы приложения сразу
 *         переходили на TCP и IPv4, а не ждали таймаута.
 *
 * Класс чистый: Android не нужен. Связь с внешним миром — через интерфейсы
 * {@link Link}, {@link Dialer} и {@link Dns}. Ожидание — на блокирующей очереди
 * и на паузах платформы ({@link Tasks#pause(long)}).
 */
public final class TunRouter {

    /** Куда отдавать пакеты для системы. Не должно блокироваться надолго. */
    public interface Link {
        void send(byte[] packet, int length);
    }

    /** Поток байт до узла: запись, чтение, закрытие. */
    public interface Pipe {
        void write(byte[] b, int off, int len) throws IOException;

        /** Байты; -1 — поток закрыт. */
        int read(byte[] b) throws IOException;

        void close();
    }

    /** Как открыть поток до адреса через узел. */
    public interface Dialer {
        Pipe dial(String host, int port) throws IOException;
    }

    /** Кто решает DNS-запросы (асинхронно, ответ — через {@link Link}). */
    public interface Dns {
        void query(byte[] query, int length, int clientIp, int clientPort);
    }

    private static final int MAX_FLOWS = 256;
    /** Сколько байт от клиента ждёт отправки в узел. */
    private static final int QUEUE_CAP = 64 * 1024;
    /** Больше этого в одно соединение не досылаем, даже если клиент готов принять. */
    private static final int MAX_SEND_WINDOW = 128 * 1024;
    private static final long IDLE_MS = 180_000L;
    private static final long SYN_TIMEOUT_MS = 30_000L;
    private static final long FIN_TIMEOUT_MS = 15_000L;
    private static final long RTO_MS = 1500L;
    private static final int MAX_RETRIES = 5;
    /** Сколько раз по 5 мс ждём, пока клиент освободит окно (≈2 минуты). */
    private static final int WINDOW_WAIT_MAX = 24_000;

    private static final int SYN_RCVD = 1;
    private static final int ESTABLISHED = 2;
    private static final int FIN_SENT = 3;

    private final Link link;
    private final Dialer dialer;
    private final Dns dns;
    private final int mss;
    private final Map<String, Flow> flows = new HashMap<String, Flow>();
    private final Object flowsLock = new Object();
    private volatile boolean closed;
    private volatile long bytesUp;
    private volatile long bytesDown;

    /** mtu — размер пакета на TUN-интерфейсе. */
    public TunRouter(Link link, Dialer dialer, Dns dns, int mtu) {
        this.link = link;
        this.dialer = dialer;
        this.dns = dns;
        this.mss = Math.max(536, mtu - 40);
    }

    /** Сколько соединений сейчас открыто. */
    public int flowCount() {
        synchronized (flowsLock) {
            return flows.size();
        }
    }

    public long bytesUp() {
        return bytesUp;
    }

    public long bytesDown() {
        return bytesDown;
    }

    /** Закрыть все соединения (сам TUN закрывает вызывающий). */
    public void close() {
        closed = true;
        List<Flow> snapshot;
        synchronized (flowsLock) {
            snapshot = new ArrayList<Flow>(flows.values());
        }
        for (Flow f : snapshot) f.close();
    }

    /** Обработать пакет от системы. Вызывается из потока чтения TUN. */
    public void handle(byte[] p, int len) {
        if (closed || len < 20) return;
        int version = (p[0] >> 4) & 0x0F;
        if (version == 6) {
            send(TunnelLogic.icmpv6Unreachable(p, len));
            return;
        }
        TunnelLogic.Ipv4 ip = TunnelLogic.parseIpv4(p, len);
        if (ip == null || ip.fragment) return;
        if (ip.protocol == TunnelLogic.PROTO_TCP) {
            handleTcp(p, ip);
        } else if (ip.protocol == TunnelLogic.PROTO_UDP) {
            handleUdp(p, ip);
        } else if (ip.protocol == TunnelLogic.PROTO_ICMP) {
            handleIcmp(p, ip);
        } else {
            send(TunnelLogic.icmpUnreachable(ip.dst, ip.src, p, ip.totalLength));
        }
    }

    private void send(byte[] packet) {
        if (packet != null) link.send(packet, packet.length);
    }

    private void handleIcmp(byte[] p, TunnelLogic.Ipv4 ip) {
        int off = ip.headerLength;
        int size = ip.totalLength - off;
        if (size < 8) return;
        if ((p[off] & 0xFF) == 8) {
            send(TunnelLogic.icmpEchoReply(ip.dst, ip.src, p, off, size));
        } else {
            send(TunnelLogic.icmpUnreachable(ip.dst, ip.src, p, ip.totalLength));
        }
    }

    private void handleUdp(byte[] p, TunnelLogic.Ipv4 ip) {
        TunnelLogic.Udp u = TunnelLogic.parseUdp(p, ip.totalLength, ip.headerLength);
        if (u == null) return;
        if (u.dstPort == TunnelLogic.DNS_PORT && dns != null) {
            byte[] q = new byte[u.payloadLength];
            System.arraycopy(p, u.payloadOffset, q, 0, u.payloadLength);
            dns.query(q, u.payloadLength, ip.src, u.srcPort);
            return;
        }
        // QUIC и прочий UDP не пересылаем: приложение сразу попробует TCP.
        send(TunnelLogic.icmpUnreachable(ip.dst, ip.src, p, ip.totalLength));
    }

    private void handleTcp(byte[] p, TunnelLogic.Ipv4 ip) {
        TunnelLogic.Tcp t = TunnelLogic.parseTcp(p, ip.totalLength, ip.headerLength);
        if (t == null) return;
        String key = ip.src + ":" + t.srcPort + ">" + ip.dst + ":" + t.dstPort;
        Flow f;
        synchronized (flowsLock) {
            f = flows.get(key);
        }
        long now = System.currentTimeMillis();
        boolean syn = (t.flags & TunnelLogic.SYN) != 0 && (t.flags & TunnelLogic.ACK) == 0;
        if (syn) {
            if (t.dstPort == TunnelLogic.DNS_PORT) {
                // DNS по TCP не обслуживаем: клиент сразу повторит по UDP.
                sendRst(ip, t);
                return;
            }
            if (f != null) {
                boolean same = false;
                synchronized (f) {
                    same = f.state == SYN_RCVD && t.seq + 1 == f.rcvNext;
                }
                if (same) {
                    f.sendSynAck();
                    return;
                }
                f.close();
            }
            boolean full;
            synchronized (flowsLock) {
                full = flows.size() >= MAX_FLOWS;
            }
            if (full) {
                sendRst(ip, t);
                return;
            }
            f = new Flow(key, p, ip, t, now);
            synchronized (flowsLock) {
                flows.put(key, f);
            }
            f.sendSynAck();
            f.start();
            return;
        }
        if (f == null) {
            if ((t.flags & TunnelLogic.RST) == 0) sendRst(ip, t);
            return;
        }
        f.onSegment(p, t, now);
    }

    /** Сброс для соединения, которого у нас нет. */
    private void sendRst(TunnelLogic.Ipv4 ip, TunnelLogic.Tcp t) {
        long seq = (t.flags & TunnelLogic.ACK) != 0 ? t.ack : 0;
        long ack = t.seq + t.payloadLength
                + ((t.flags & TunnelLogic.SYN) != 0 ? 1 : 0)
                + ((t.flags & TunnelLogic.FIN) != 0 ? 1 : 0);
        send(TunnelLogic.tcpPacket(ip.dst, ip.src, t.dstPort, t.srcPort, seq, ack,
                TunnelLogic.RST | TunnelLogic.ACK, 0, null, null, 0, 0));
    }

    /** Периодическая уборка: зависшие соединения, повтор неподтверждённого. */
    public void sweep(long now) {
        List<Flow> snapshot;
        synchronized (flowsLock) {
            snapshot = new ArrayList<Flow>(flows.values());
        }
        for (Flow f : snapshot) {
            if (f.closed) continue;
            byte[] resend = null;
            int action = 0;
            synchronized (f) {
                if (f.state == SYN_RCVD && now - f.created > SYN_TIMEOUT_MS) {
                    action = 1;
                } else if (f.state == FIN_SENT && now - f.finSentAt > FIN_TIMEOUT_MS) {
                    action = 2;
                } else if (now - f.lastActive > IDLE_MS) {
                    action = 1;
                } else if (!f.unacked.isEmpty() && now - f.lastSent > RTO_MS) {
                    Sent s = f.unacked.get(0);
                    s.retries++;
                    if (s.retries > MAX_RETRIES) {
                        action = 1;
                    } else {
                        resend = f.packet(s.seq, f.rcvNext, TunnelLogic.ACK | TunnelLogic.PSH,
                                s.data, 0, s.data.length);
                        f.lastSent = now;
                    }
                }
            }
            if (resend != null) {
                send(resend);
            } else if (action == 1) {
                f.abort();
            } else if (action == 2) {
                f.close();
            }
        }
    }

    // ─── Очередь байт от клиента к узлу ────────────────────────────────────

    /**
     * Байты, которые клиент уже прислал, но узел ещё не забрал. Пустой массив
     * в очереди — знак «закрыто», чтобы ожидающий поток проснулся.
     */
    private static final class Queue {
        private final ArrayBlockingQueue<byte[]> q;
        private final int cap;
        private int bytes;
        private volatile boolean closed;

        Queue(int cap) {
            this.cap = cap;
            // Запас под мелкие пакеты: 64 КБ по одному байту — это 65 536 кусков.
            this.q = new ArrayBlockingQueue<byte[]>(cap / 32 + 2);
        }

        /** Добавить; false — места нет (тогда пакет не подтверждаем, клиент повторит). */
        boolean offer(byte[] b, int off, int len) {
            byte[] copy = new byte[len];
            System.arraycopy(b, off, copy, 0, len);
            synchronized (this) {
                if (closed || bytes + len > cap || !q.offer(copy)) return false;
                bytes += len;
            }
            return true;
        }

        /** Взять байты для отправки; -1 — очередь закрыта и пуста. */
        int take(byte[] out) {
            while (true) {
                byte[] chunk;
                try {
                    chunk = q.take();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return -1;
                }
                if (chunk.length == 0) return -1;
                synchronized (this) {
                    bytes -= chunk.length;
                }
                if (chunk.length > out.length) {
                    // Такого не бывает: пакет от TUN не больше out (16 КБ).
                    return -1;
                }
                System.arraycopy(chunk, 0, out, 0, chunk.length);
                return chunk.length;
            }
        }

        int free() {
            synchronized (this) {
                return cap - bytes;
            }
        }

        void close() {
            synchronized (this) {
                if (closed) return;
                closed = true;
                // Маркер «закрыто» должен попасть в очередь, даже если она забита:
                // иначе пишущий поток останется ждать навсегда.
                while (!q.offer(new byte[0])) {
                    if (q.poll() == null) break;
                }
            }
        }
    }

    private static final class Sent {
        final long seq;
        final byte[] data;
        int retries;

        Sent(long seq, byte[] data) {
            this.seq = seq;
            this.data = data;
        }
    }

    // ─── Одно соединение ───────────────────────────────────────────────────

    private final class Flow {
        private final String key;
        private final int clientIp;
        private final int serverIp;
        private final int clientPort;
        private final int serverPort;
        private final String serverHost;
        private final long created;
        private final long isn;
        private final Queue out = new Queue(QUEUE_CAP);
        private final List<Sent> unacked = new ArrayList<Sent>();

        private int state = SYN_RCVD;
        private long rcvNext;
        private long sndNext;
        private long sndUna;
        private int sndWnd = 65535;
        private int clientShift;
        private int clientMss;
        private int lastAdvertised;
        private boolean finReceived;
        private boolean finSent;
        private long lastActive;
        private long finSentAt;
        private long lastSent;
        private volatile boolean closed;
        private Pipe pipe;

        Flow(String key, byte[] p, TunnelLogic.Ipv4 ip, TunnelLogic.Tcp t, long now) {
            this.key = key;
            this.clientIp = ip.src;
            this.serverIp = ip.dst;
            this.clientPort = t.srcPort;
            this.serverPort = t.dstPort;
            this.serverHost = TunnelLogic.ipString(ip.dst);
            this.created = now;
            this.lastActive = now;
            this.rcvNext = t.seq + 1;
            this.isn = (System.nanoTime() * 2654435761L) & 0xFFFFFFFFL;
            // SYN занимает один номер в нашей последовательности.
            this.sndNext = isn + 1;
            this.sndUna = isn;
            this.clientMss = mss;
            // Опции клиента: максимальный размер сегмента и масштаб окна.
            if (t.optionsLength > 0) {
                int at = TunnelLogic.tcpOption(p, t.optionsOffset, t.optionsLength, 2);
                if (at >= 0) {
                    int offered = TunnelLogic.u16(p, at);
                    if (offered > 0 && offered < clientMss) clientMss = offered;
                }
                int ws = TunnelLogic.tcpOption(p, t.optionsOffset, t.optionsLength, 3);
                if (ws >= 0) clientShift = Math.min(14, p[ws] & 0x7F);
            }
        }

        private byte[] packet(long seq, long ack, int flags, byte[] payload, int off, int len) {
            return TunnelLogic.tcpPacket(serverIp, clientIp, serverPort, clientPort, seq, ack, flags,
                    windowField(), null, payload, off, len);
        }

        /** Окно, которое мы объявляем клиенту (в единицах до сдвига). */
        private int windowField() {
            int w = out.free() >> TunnelLogic.WINDOW_SHIFT;
            if (w > 65535) w = 65535;
            lastAdvertised = w << TunnelLogic.WINDOW_SHIFT;
            return w;
        }

        void sendSynAck() {
            byte[] pkt;
            synchronized (this) {
                if (closed) return;
                pkt = TunnelLogic.tcpPacket(serverIp, clientIp, serverPort, clientPort, isn, rcvNext,
                        TunnelLogic.SYN | TunnelLogic.ACK, windowField(), TunnelLogic.synOptions(mss),
                        null, 0, 0);
            }
            send(pkt);
        }

        void start() {
            Thread t = new Thread(new Runnable() {
                @Override
                public void run() {
                    dial();
                }
            }, "vpn-dial");
            t.setDaemon(true);
            t.start();
        }

        private void dial() {
            Pipe p;
            try {
                p = dialer.dial(serverHost, serverPort);
            } catch (Throwable e) {
                abort();
                return;
            }
            synchronized (this) {
                if (closed) {
                    p.close();
                    return;
                }
                pipe = p;
                if (state == SYN_RCVD) state = ESTABLISHED;
            }
            Thread w = new Thread(new Runnable() {
                @Override
                public void run() {
                    writeLoop();
                }
            }, "vpn-write");
            Thread r = new Thread(new Runnable() {
                @Override
                public void run() {
                    readLoop();
                }
            }, "vpn-read");
            w.setDaemon(true);
            r.setDaemon(true);
            w.start();
            r.start();
        }

        private void writeLoop() {
            byte[] buf = new byte[16 * 1024];
            try {
                while (!closed) {
                    int n = out.take(buf);
                    if (n < 0) break;
                    pipe.write(buf, 0, n);
                    windowUpdate();
                }
            } catch (Throwable e) {
                abort();
            }
        }

        /** Окно освободилось — сообщить клиенту, чтобы он не ждал. */
        private void windowUpdate() {
            byte[] pkt = null;
            synchronized (this) {
                if (closed || finSent) return;
                int free = out.free();
                if (free - lastAdvertised >= 32 * 1024 || (lastAdvertised < mss && free >= mss)) {
                    pkt = packet(sndNext, rcvNext, TunnelLogic.ACK, null, 0, 0);
                }
            }
            send(pkt);
        }

        private void readLoop() {
            byte[] buf = new byte[16 * 1024];
            try {
                while (!closed) {
                    int n = pipe.read(buf);
                    if (n < 0) break;
                    if (n == 0) continue;
                    bytesDown += n;
                    sendData(buf, n);
                }
                sendFin();
            } catch (Throwable e) {
                abort();
            }
        }

        /** Отправить данные клиенту, не превышая его окно. */
        private void sendData(byte[] buf, int len) {
            int off = 0;
            int waited = 0;
            boolean abort = false;
            while (off < len) {
                byte[] pkt = null;
                synchronized (this) {
                    if (closed) return;
                    int inFlight = (int) (sndNext - sndUna);
                    int space = Math.min(sndWnd, MAX_SEND_WINDOW) - inFlight;
                    if (space > 0) {
                        waited = 0;
                        int n = Math.min(Math.min(len - off, space), clientMss);
                        pkt = packet(sndNext, rcvNext, TunnelLogic.ACK | TunnelLogic.PSH, buf, off, n);
                        long seq = sndNext;
                        sndNext += n;
                        byte[] copy = new byte[n];
                        System.arraycopy(buf, off, copy, 0, n);
                        unacked.add(new Sent(seq, copy));
                        lastSent = System.currentTimeMillis();
                        off += n;
                    }
                }
                if (pkt != null) {
                    send(pkt);
                    continue;
                }
                // Окно клиента закрыто: ждём подтверждения.
                waited++;
                if (waited > WINDOW_WAIT_MAX) {
                    abort = true;
                    break;
                }
                Tasks.pause(5);
                synchronized (this) {
                    if (closed) return;
                }
            }
            if (abort) abort();
        }

        private void sendFin() {
            byte[] pkt = null;
            synchronized (this) {
                if (closed || finSent) return;
                pkt = packet(sndNext, rcvNext, TunnelLogic.FIN | TunnelLogic.ACK, null, 0, 0);
                sndNext++;
                finSent = true;
                state = FIN_SENT;
                finSentAt = System.currentTimeMillis();
            }
            send(pkt);
        }

        /** Сегмент от клиента. */
        void onSegment(byte[] p, TunnelLogic.Tcp t, long now) {
            boolean closeNow = false;
            byte[] ackPkt = null;
            synchronized (this) {
                if (closed) return;
                lastActive = now;
                if ((t.flags & TunnelLogic.RST) != 0) {
                    closeNow = true;
                } else {
                    if ((t.flags & TunnelLogic.ACK) != 0) {
                        if (state == SYN_RCVD && t.ack == sndNext) state = ESTABLISHED;
                        if (TunnelLogic.seqGt(t.ack, sndUna) && !TunnelLogic.seqGt(t.ack, sndNext)) {
                            sndUna = t.ack;
                            dropAcked(t.ack);
                        }
                        sndWnd = t.window << clientShift;
                        if (finSent && t.ack == sndNext) closeNow = true;
                    }
                    if (t.payloadLength > 0 && !finReceived) {
                        int off = t.payloadOffset;
                        int len = t.payloadLength;
                        if (t.seq == rcvNext) {
                            if (out.offer(p, off, len)) {
                                rcvNext += len;
                                bytesUp += len;
                            }
                        } else if (TunnelLogic.seqLt(t.seq, rcvNext)) {
                            // Повтор: берём только ту часть, которой ещё не было.
                            long overlap = rcvNext - t.seq;
                            if (overlap < len) {
                                int rest = len - (int) overlap;
                                if (out.offer(p, off + (int) overlap, rest)) {
                                    rcvNext += rest;
                                    bytesUp += rest;
                                }
                            }
                        }
                        ackPkt = packet(sndNext, rcvNext, TunnelLogic.ACK, null, 0, 0);
                    }
                    if ((t.flags & TunnelLogic.FIN) != 0 && !finReceived
                            && t.seq + t.payloadLength == rcvNext) {
                        rcvNext++;
                        finReceived = true;
                        out.close();
                        ackPkt = packet(sndNext, rcvNext, TunnelLogic.ACK, null, 0, 0);
                    }
                }
            }
            send(ackPkt);
            if (closeNow) close();
        }

        private void dropAcked(long ack) {
            while (!unacked.isEmpty()) {
                Sent s = unacked.get(0);
                long end = s.seq + s.data.length;
                if (ack == end || TunnelLogic.seqGt(ack, end)) {
                    unacked.remove(0);
                } else {
                    break;
                }
            }
        }

        /** Сбросить соединение: клиент узнает, что связи больше нет. */
        void abort() {
            byte[] pkt = null;
            synchronized (this) {
                if (closed || finSent) return;
                pkt = packet(sndNext, rcvNext, TunnelLogic.RST | TunnelLogic.ACK, null, 0, 0);
            }
            send(pkt);
            close();
        }

        void close() {
            Pipe p;
            synchronized (this) {
                if (closed) return;
                closed = true;
                p = pipe;
            }
            out.close();
            if (p != null) {
                try {
                    p.close();
                } catch (Throwable e) {
                    // поток уже закрыт
                }
            }
            synchronized (flowsLock) {
                flows.remove(key);
            }
        }
    }
}
