package com.antiblock.app.logic;

import java.util.ArrayList;
import java.util.List;

/**
 * Протоколы встроенного VPN: пакеты IPv4/IPv6, TCP, UDP, ICMP, VLESS, WebSocket и DNS.
 *
 * Всё собирается и разбирается вручную: приложение получает от системы «сырые»
 * IP-пакеты (TUN-интерфейс), отвечает на них от имени сети и перекладывает
 * байты в соединение с узлом. Логика чистая — без Android и без сети, поэтому
 * покрыта тестами.
 */
public final class TunnelLogic {

    private TunnelLogic() { }

    public static final int PROTO_ICMP = 1;
    public static final int PROTO_TCP = 6;
    public static final int PROTO_UDP = 17;

    public static final int FIN = 0x01;
    public static final int SYN = 0x02;
    public static final int RST = 0x04;
    public static final int PSH = 0x08;
    public static final int ACK = 0x10;

    /** Команды VLESS: обычный поток и UDP. */
    public static final int VLESS_TCP = 1;
    public static final int VLESS_UDP = 2;

    public static final int WS_TEXT = 0x1;
    public static final int WS_BINARY = 0x2;
    public static final int WS_CLOSE = 0x8;
    public static final int WS_PING = 0x9;
    public static final int WS_PONG = 0xA;

    /** На сколько бит сдвигается окно, которое мы объявляем клиенту. */
    public static final int WINDOW_SHIFT = 2;

    /** DNS-порт: запросы на него приложение перехватывает и решает через DoH. */
    public static final int DNS_PORT = 53;

    private static int ipId;
    private static long maskState = System.nanoTime() | 1L;

    // ─── Какой узел подходит встроенному VPN ───────────────────────────────

    /**
     * Узел, который встроенный VPN умеет поднять сам: VLESS поверх обычного
     * TLS (не Reality и не XTLS), транспорт — TCP или WebSocket.
     */
    public static boolean supported(VlessLogic.Node n) {
        if (n == null) return false;
        if (!"tls".equals(n.security)) return false;
        if (!"tcp".equals(n.type) && !"ws".equals(n.type)) return false;
        if (!n.flow.isEmpty()) return false;
        if (uuidBytes(n.uuid) == null) return false;
        return !sniOf(n).isEmpty();
    }

    /** Домен, под который маскируется соединение с узлом. */
    public static String sniOf(VlessLogic.Node n) {
        if (!n.sni.isEmpty()) return n.sni;
        return n.host;
    }

    /** Ключ для отсева одинаковых узлов (с учётом uuid и пути). */
    public static String key(VlessLogic.Node n) {
        return n.address + ":" + n.port + "|" + n.uuid + "|" + n.type + "|" + n.path + "|" + sniOf(n);
    }

    /**
     * Насколько узел удобен для встроенного VPN: адрес без DNS, порт 443 и
     * домен маскировки из «белого списка» — такие соединения реже рвут.
     * Узлы с выходом в России — в самом конце: белый список они обходят, а
     * блокировки сайтов — нет.
     */
    public static int score(VlessLogic.Node n) {
        int score = 0;
        if (n.ip) score += 100;
        if (n.port == 443) score += 50;
        if (WhiteListLogic.allowedSni(sniOf(n))) score += 20;
        if ("tcp".equals(n.type)) score += 5;
        if (russianExit(n)) score -= 500;
        return score;
    }

    /** По подписи узла: выход в России. */
    public static boolean russianExit(VlessLogic.Node n) {
        String name = n.name;
        return name.contains("🇷🇺") || name.contains("Russia") || name.contains("Россия");
    }

    /** Оставить только подходящие узлы, без повторов, лучшие — первыми. */
    public static List<VlessLogic.Node> usable(List<VlessLogic.Node> nodes) {
        List<VlessLogic.Node> out = new ArrayList<VlessLogic.Node>();
        List<String> seen = new ArrayList<String>();
        for (VlessLogic.Node n : nodes) {
            if (!supported(n)) continue;
            String key = key(n);
            if (seen.contains(key)) continue;
            seen.add(key);
            out.add(n);
        }
        // Устойчивая сортировка: порядок в списке сохраняется для равных по весу.
        for (int i = 1; i < out.size(); i++) {
            VlessLogic.Node cur = out.get(i);
            int score = score(cur);
            int j = i - 1;
            while (j >= 0 && score(out.get(j)) < score) {
                out.set(j + 1, out.get(j));
                j--;
            }
            out.set(j + 1, cur);
        }
        return out;
    }

    // ─── Байты ─────────────────────────────────────────────────────────────

    public static int u16(byte[] b, int i) {
        return ((b[i] & 0xFF) << 8) | (b[i + 1] & 0xFF);
    }

    public static long u32(byte[] b, int i) {
        return ((long) (b[i] & 0xFF) << 24) | ((b[i + 1] & 0xFF) << 16) | ((b[i + 2] & 0xFF) << 8) | (b[i + 3] & 0xFF);
    }

    public static void put16(byte[] b, int i, int v) {
        b[i] = (byte) (v >> 8);
        b[i + 1] = (byte) v;
    }

    public static void put32(byte[] b, int i, long v) {
        b[i] = (byte) (v >> 24);
        b[i + 1] = (byte) (v >> 16);
        b[i + 2] = (byte) (v >> 8);
        b[i + 3] = (byte) v;
    }

    /** Контрольная сумма (дополнение до единицы) с начальным значением. */
    public static int checksum(byte[] b, int off, int len, int seed) {
        int sum = seed;
        int i = off;
        int end = off + len;
        while (i + 1 < end) {
            sum += ((b[i] & 0xFF) << 8) | (b[i + 1] & 0xFF);
            i += 2;
        }
        if (i < end) sum += (b[i] & 0xFF) << 8;
        while ((sum >>> 16) != 0) sum = (sum & 0xFFFF) + (sum >>> 16);
        return (~sum) & 0xFFFF;
    }

    /** Псевдозаголовок для контрольной суммы TCP и UDP. */
    public static int pseudo(int src, int dst, int proto, int length) {
        return ((src >>> 16) & 0xFFFF) + (src & 0xFFFF) + ((dst >>> 16) & 0xFFFF) + (dst & 0xFFFF)
                + proto + length;
    }

    /** UTF-8 в байты, без зависимости от кодировки платформы. */
    public static byte[] utf8(String s) {
        byte[] out = new byte[s.length() * 4];
        int k = 0;
        for (int i = 0; i < s.length(); i++) {
            int c = s.charAt(i);
            if (c < 0x80) {
                out[k++] = (byte) c;
            } else if (c < 0x800) {
                out[k++] = (byte) (0xC0 | (c >> 6));
                out[k++] = (byte) (0x80 | (c & 0x3F));
            } else if (Character.isHighSurrogate((char) c) && i + 1 < s.length()
                    && Character.isLowSurrogate(s.charAt(i + 1))) {
                int cp = Character.toCodePoint((char) c, s.charAt(i + 1));
                i++;
                out[k++] = (byte) (0xF0 | (cp >> 18));
                out[k++] = (byte) (0x80 | ((cp >> 12) & 0x3F));
                out[k++] = (byte) (0x80 | ((cp >> 6) & 0x3F));
                out[k++] = (byte) (0x80 | (cp & 0x3F));
            } else {
                out[k++] = (byte) (0xE0 | (c >> 12));
                out[k++] = (byte) (0x80 | ((c >> 6) & 0x3F));
                out[k++] = (byte) (0x80 | (c & 0x3F));
            }
        }
        byte[] exact = new byte[k];
        System.arraycopy(out, 0, exact, 0, k);
        return exact;
    }

    /**
     * Случайные байты для маски кадра WebSocket. Маска — не секрет: она нужна,
     * чтобы прокси не принимали кадр за кэшируемый ответ.
     */
    public static void nextMask(byte[] out) {
        for (int i = 0; i < out.length; i += 8) {
            maskState ^= maskState << 13;
            maskState ^= maskState >>> 7;
            maskState ^= maskState << 17;
            for (int k = 0; k < 8 && i + k < out.length; k++) out[i + k] = (byte) (maskState >>> (8 * k));
        }
    }

    /** Base64 (обычный, с отступами). */
    public static String base64(byte[] data) {
        final String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder sb = new StringBuilder((data.length + 2) / 3 * 4);
        for (int i = 0; i < data.length; i += 3) {
            int b0 = data[i] & 0xFF;
            int b1 = i + 1 < data.length ? data[i + 1] & 0xFF : 0;
            int b2 = i + 2 < data.length ? data[i + 2] & 0xFF : 0;
            sb.append(alphabet.charAt(b0 >> 2));
            sb.append(alphabet.charAt(((b0 & 0x03) << 4) | (b1 >> 4)));
            sb.append(i + 1 < data.length ? alphabet.charAt(((b1 & 0x0F) << 2) | (b2 >> 6)) : '=');
            sb.append(i + 2 < data.length ? alphabet.charAt(b2 & 0x3F) : '=');
        }
        return sb.toString();
    }

    /**
     * Все ссылки {@code vless://} из текста, по одной на строку. Нужно, когда
     * список приходит не файлом, а внутри страницы (зеркало через переводчик).
     */
    public static String extractLinks(String text) {
        if (text == null) return "";
        StringBuilder sb = new StringBuilder();
        int from = 0;
        while (true) {
            int i = text.indexOf("vless://", from);
            if (i < 0) break;
            int j = i;
            while (j < text.length() && !isBreak(text.charAt(j))) j++;
            String link = text.substring(i, j).replace("&amp;", "&");
            sb.append(link).append('\n');
            from = j;
        }
        return sb.toString();
    }

    private static boolean isBreak(char c) {
        return c <= ' ' || c == '<' || c == '>' || c == '"' || c == '\'';
    }

    // ─── IPv4 ──────────────────────────────────────────────────────────────

    /** Заголовок IPv4-пакета. */
    public static final class Ipv4 {
        public final int headerLength;
        /** Длина пакета по заголовку, но не больше того, что реально пришло. */
        public final int totalLength;
        public final int protocol;
        public final int src;
        public final int dst;
        /** Пакет — осколок: собрать его мы не умеем. */
        public final boolean fragment;

        Ipv4(int headerLength, int totalLength, int protocol, int src, int dst, boolean fragment) {
            this.headerLength = headerLength;
            this.totalLength = totalLength;
            this.protocol = protocol;
            this.src = src;
            this.dst = dst;
            this.fragment = fragment;
        }
    }

    /** Разобрать заголовок IPv4; null — это не IPv4 или пакет битый. */
    public static Ipv4 parseIpv4(byte[] p, int len) {
        if (len < 20) return null;
        if ((p[0] >> 4) != 4) return null;
        int ihl = (p[0] & 0x0F) * 4;
        if (ihl < 20 || ihl > len) return null;
        int total = u16(p, 2);
        if (total < ihl) return null;
        boolean fragment = (u16(p, 6) & 0x1FFF) != 0;
        return new Ipv4(ihl, Math.min(total, len), p[9] & 0xFF, (int) u32(p, 12), (int) u32(p, 16), fragment);
    }

    /** Заголовок IPv6: 40 байт, дальше — протокол и адреса. */
    public static boolean isIpv6(byte[] p, int len) {
        return len >= 40 && (p[0] >> 4) == 6;
    }

    public static String ipString(int ip) {
        return ((ip >>> 24) & 0xFF) + "." + ((ip >>> 16) & 0xFF) + "." + ((ip >>> 8) & 0xFF) + "." + (ip & 0xFF);
    }

    /** IPv4-адрес из строки; 0 — строка не адрес. */
    public static int ipInt(String s) {
        byte[] b = ipv4Bytes(s);
        if (b == null) return 0;
        return ((b[0] & 0xFF) << 24) | ((b[1] & 0xFF) << 16) | ((b[2] & 0xFF) << 8) | (b[3] & 0xFF);
    }

    /** Четыре байта адреса IPv4; null — это не IPv4. */
    public static byte[] ipv4Bytes(String s) {
        if (s == null) return null;
        String[] parts = s.split("\\.", -1);
        if (parts.length != 4) return null;
        byte[] out = new byte[4];
        for (int i = 0; i < 4; i++) {
            String part = parts[i];
            if (part.isEmpty() || part.length() > 3) return null;
            int v = 0;
            for (int k = 0; k < part.length(); k++) {
                char c = part.charAt(k);
                if (c < '0' || c > '9') return null;
                v = v * 10 + (c - '0');
            }
            if (v > 255) return null;
            out[i] = (byte) v;
        }
        return out;
    }

    /** Шестнадцать байт адреса IPv6 (с «::» и с IPv4 в конце); null — это не IPv6. */
    public static byte[] ipv6Bytes(String s) {
        if (s == null || s.indexOf(':') < 0) return null;
        String head = s;
        String tail = "";
        int dc = s.indexOf("::");
        if (dc >= 0) {
            head = s.substring(0, dc);
            tail = s.substring(dc + 2);
        }
        List<Integer> groups = new ArrayList<Integer>();
        if (!head.isEmpty() && !parseGroups(head, groups)) return null;
        int headSize = groups.size();
        if (!tail.isEmpty() && !parseGroups(tail, groups)) return null;
        int total = groups.size();
        if (dc < 0 ? total != 8 : total > 7) return null;
        byte[] out = new byte[16];
        int k = 0;
        for (int i = 0; i < headSize; i++) {
            out[k++] = (byte) (groups.get(i).intValue() >> 8);
            out[k++] = (byte) groups.get(i).intValue();
        }
        k = 16 - (total - headSize) * 2;
        for (int i = headSize; i < total; i++) {
            out[k++] = (byte) (groups.get(i).intValue() >> 8);
            out[k++] = (byte) groups.get(i).intValue();
        }
        return out;
    }

    private static boolean parseGroups(String s, List<Integer> out) {
        for (String part : s.split(":", -1)) {
            if (part.isEmpty()) return false;
            if (part.indexOf('.') >= 0) {
                byte[] v4 = ipv4Bytes(part);
                if (v4 == null) return false;
                out.add(Integer.valueOf(((v4[0] & 0xFF) << 8) | (v4[1] & 0xFF)));
                out.add(Integer.valueOf(((v4[2] & 0xFF) << 8) | (v4[3] & 0xFF)));
                continue;
            }
            if (part.length() > 4) return false;
            int v = 0;
            for (int i = 0; i < part.length(); i++) {
                int h = hexValue(part.charAt(i));
                if (h < 0) return false;
                v = (v << 4) | h;
            }
            out.add(Integer.valueOf(v));
        }
        return true;
    }

    private static int hexValue(char c) {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return -1;
    }

    private static void ipHeader(byte[] out, int src, int dst, int proto, int total) {
        out[0] = 0x45;
        out[1] = 0;
        put16(out, 2, total);
        put16(out, 4, ++ipId);
        put16(out, 6, 0x4000);
        out[8] = 64;
        out[9] = (byte) proto;
        put32(out, 12, src & 0xFFFFFFFFL);
        put32(out, 16, dst & 0xFFFFFFFFL);
        put16(out, 10, 0);
        put16(out, 10, checksum(out, 0, 20, 0));
    }

    // ─── TCP ───────────────────────────────────────────────────────────────

    /** Сегмент TCP. */
    public static final class Tcp {
        public final int srcPort;
        public final int dstPort;
        public final long seq;
        public final long ack;
        public final int flags;
        public final int window;
        public final int optionsOffset;
        public final int optionsLength;
        public final int payloadOffset;
        public final int payloadLength;

        Tcp(int srcPort, int dstPort, long seq, long ack, int flags, int window, int optionsOffset,
             int optionsLength, int payloadOffset, int payloadLength) {
            this.srcPort = srcPort;
            this.dstPort = dstPort;
            this.seq = seq;
            this.ack = ack;
            this.flags = flags;
            this.window = window;
            this.optionsOffset = optionsOffset;
            this.optionsLength = optionsLength;
            this.payloadOffset = payloadOffset;
            this.payloadLength = payloadLength;
        }
    }

    /** Разобрать сегмент TCP; null — сегмент битый. */
    public static Tcp parseTcp(byte[] p, int len, int offset) {
        if (len - offset < 20) return null;
        int dataOffset = ((p[offset + 12] >> 4) & 0x0F) * 4;
        if (dataOffset < 20 || offset + dataOffset > len) return null;
        return new Tcp(u16(p, offset), u16(p, offset + 2), u32(p, offset + 4), u32(p, offset + 8),
                p[offset + 13] & 0x3F, u16(p, offset + 14), offset + 20, dataOffset - 20,
                offset + dataOffset, len - offset - dataOffset);
    }

    /** Смещение значения опции TCP; -1 — такой опции нет. */
    public static int tcpOption(byte[] p, int off, int len, int kind) {
        int i = off;
        int end = off + len;
        while (i < end) {
            int k = p[i] & 0xFF;
            if (k == 0) return -1;
            if (k == 1) {
                i++;
                continue;
            }
            if (i + 1 >= end) return -1;
            int l = p[i + 1] & 0xFF;
            if (l < 2 || i + l > end) return -1;
            if (k == kind) return i + 2;
            i += l;
        }
        return -1;
    }

    /** Опции ответа на установку соединения: максимальный размер сегмента и масштаб окна. */
    public static byte[] synOptions(int mss) {
        return new byte[] { 2, 4, (byte) (mss >> 8), (byte) mss, 3, 3, (byte) WINDOW_SHIFT, 1 };
    }

    /** Собрать сегмент TCP (с заголовком IPv4). options может быть null. */
    public static byte[] tcpPacket(int srcIp, int dstIp, int srcPort, int dstPort, long seq, long ack, int flags,
                                   int window, byte[] options, byte[] payload, int off, int len) {
        int optLen = options == null ? 0 : options.length;
        int total = 40 + optLen + len;
        byte[] out = new byte[total];
        ipHeader(out, srcIp, dstIp, PROTO_TCP, total);
        int t = 20;
        put16(out, t, srcPort);
        put16(out, t + 2, dstPort);
        put32(out, t + 4, seq);
        put32(out, t + 8, ack);
        out[t + 12] = (byte) (((20 + optLen) / 4) << 4);
        out[t + 13] = (byte) flags;
        put16(out, t + 14, window);
        if (optLen > 0) System.arraycopy(options, 0, out, t + 20, optLen);
        if (len > 0) System.arraycopy(payload, off, out, t + 20 + optLen, len);
        put16(out, t + 16, checksum(out, t, total - 20, pseudo(srcIp, dstIp, PROTO_TCP, total - 20)));
        return out;
    }

    /** Сравнение номеров последовательности по модулю 2^32. */
    public static boolean seqLt(long a, long b) {
        return (int) (a - b) < 0;
    }

    public static boolean seqGt(long a, long b) {
        return (int) (a - b) > 0;
    }

    // ─── UDP ───────────────────────────────────────────────────────────────

    /** Дейтаграмма UDP. */
    public static final class Udp {
        public final int srcPort;
        public final int dstPort;
        public final int payloadOffset;
        public final int payloadLength;

        Udp(int srcPort, int dstPort, int payloadOffset, int payloadLength) {
            this.srcPort = srcPort;
            this.dstPort = dstPort;
            this.payloadOffset = payloadOffset;
            this.payloadLength = payloadLength;
        }
    }

    /** Разобрать дейтаграмму UDP; null — дейтаграмма битая. */
    public static Udp parseUdp(byte[] p, int len, int offset) {
        if (len - offset < 8) return null;
        int declared = u16(p, offset + 4);
        if (declared < 8) return null;
        int payload = Math.min(declared, len - offset) - 8;
        return new Udp(u16(p, offset), u16(p, offset + 2), offset + 8, payload);
    }

    /** Собрать дейтаграмму UDP (с заголовком IPv4). */
    public static byte[] udpPacket(int srcIp, int dstIp, int srcPort, int dstPort, byte[] payload, int off, int len) {
        int total = 28 + len;
        byte[] out = new byte[total];
        ipHeader(out, srcIp, dstIp, PROTO_UDP, total);
        put16(out, 20, srcPort);
        put16(out, 22, dstPort);
        put16(out, 24, 8 + len);
        if (len > 0) System.arraycopy(payload, off, out, 28, len);
        int sum = checksum(out, 20, 8 + len, pseudo(srcIp, dstIp, PROTO_UDP, 8 + len));
        put16(out, 26, sum == 0 ? 0xFFFF : sum);
        return out;
    }

    // ─── ICMP ──────────────────────────────────────────────────────────────

    /** «Порт недоступен» в ответ на пакет, который мы переслать не можем. */
    public static byte[] icmpUnreachable(int srcIp, int dstIp, byte[] original, int len) {
        int quote = Math.min(len, 28);
        int total = 28 + quote;
        byte[] out = new byte[total];
        ipHeader(out, srcIp, dstIp, PROTO_ICMP, total);
        out[20] = 3;
        out[21] = 3;
        System.arraycopy(original, 0, out, 28, quote);
        put16(out, 22, 0);
        put16(out, 22, checksum(out, 20, total - 20, 0));
        return out;
    }

    /** Ответ на ping: то же сообщение, но с типом «эхо-ответ». */
    public static byte[] icmpEchoReply(int srcIp, int dstIp, byte[] original, int offset, int len) {
        int total = 20 + len;
        byte[] out = new byte[total];
        ipHeader(out, srcIp, dstIp, PROTO_ICMP, total);
        System.arraycopy(original, offset, out, 20, len);
        out[20] = 0;
        out[21] = 0;
        put16(out, 22, 0);
        put16(out, 22, checksum(out, 20, len, 0));
        return out;
    }

    /**
     * «Адрес недоступен» для IPv6: приложение сразу переходит на IPv4, а не
     * ждёт таймаута. В ответе — начало исходного пакета, как требует RFC 4443.
     */
    public static byte[] icmpv6Unreachable(byte[] original, int len) {
        if (len < 40) return null;
        int quote = Math.min(len, 1280 - 48);
        int payload = 8 + quote;
        byte[] out = new byte[40 + payload];
        out[0] = 0x60;
        put16(out, 4, payload);
        out[6] = 58;
        out[7] = 64;
        System.arraycopy(original, 16, out, 8, 16);
        System.arraycopy(original, 8, out, 24, 16);
        out[40] = 1;
        out[41] = 0;
        System.arraycopy(original, 0, out, 48, quote);
        int sum = 0;
        for (int i = 8; i < 40; i += 2) sum += ((out[i] & 0xFF) << 8) | (out[i + 1] & 0xFF);
        sum += (payload >>> 16) & 0xFFFF;
        sum += payload & 0xFFFF;
        sum += 58;
        put16(out, 42, checksum(out, 40, payload, sum));
        return out;
    }

    // ─── VLESS ─────────────────────────────────────────────────────────────

    /** 16 байт идентификатора пользователя; null — строка не UUID. */
    public static byte[] uuidBytes(String uuid) {
        if (uuid == null) return null;
        StringBuilder hex = new StringBuilder(32);
        for (int i = 0; i < uuid.length(); i++) {
            char c = uuid.charAt(i);
            if (c == '-' || c == ' ' || c == '{' || c == '}') continue;
            if (hexValue(c) < 0) return null;
            hex.append(c);
        }
        if (hex.length() != 32) return null;
        byte[] out = new byte[16];
        for (int i = 0; i < 16; i++) {
            out[i] = (byte) ((hexValue(hex.charAt(i * 2)) << 4) | hexValue(hex.charAt(i * 2 + 1)));
        }
        return out;
    }

    /**
     * Заголовок запроса VLESS: версия, uuid, команда и адрес назначения.
     * null — uuid или адрес не годятся.
     */
    public static byte[] vlessRequest(String uuid, String host, int port, int command) {
        byte[] id = uuidBytes(uuid);
        if (id == null || host == null || host.isEmpty() || port < 1 || port > 65535) return null;
        byte[] addr;
        int type;
        byte[] v4 = ipv4Bytes(host);
        if (v4 != null) {
            addr = v4;
            type = 1;
        } else if (host.indexOf(':') >= 0) {
            addr = ipv6Bytes(host);
            type = 3;
        } else {
            byte[] domain = utf8(host);
            if (domain.length > 255) return null;
            addr = new byte[1 + domain.length];
            addr[0] = (byte) domain.length;
            System.arraycopy(domain, 0, addr, 1, domain.length);
            type = 2;
        }
        if (addr == null) return null;
        byte[] out = new byte[22 + addr.length];
        out[0] = 0;
        System.arraycopy(id, 0, out, 1, 16);
        out[17] = 0;
        out[18] = (byte) command;
        out[19] = (byte) (port >> 8);
        out[20] = (byte) port;
        out[21] = (byte) type;
        System.arraycopy(addr, 0, out, 22, addr.length);
        return out;
    }

    /**
     * Сколько байт занимает заголовок ответа VLESS (версия + длина дополнений
     * + сами дополнения); -1 — данных ещё не хватает.
     */
    public static int vlessResponseSkip(byte[] b, int len) {
        if (len < 2) return -1;
        int skip = 2 + (b[1] & 0xFF);
        return skip > len ? -1 : skip;
    }

    // ─── WebSocket ─────────────────────────────────────────────────────────

    /** Запрос на переключение соединения на WebSocket. key — base64 из 16 случайных байт. */
    public static byte[] wsHandshake(String path, String host, String key) {
        String p = path == null || path.isEmpty() ? "/" : path;
        if (!p.startsWith("/")) p = "/" + p;
        String h = host == null || host.isEmpty() ? "localhost" : host;
        StringBuilder sb = new StringBuilder();
        sb.append("GET ").append(p).append(" HTTP/1.1\r\n");
        sb.append("Host: ").append(h).append("\r\n");
        sb.append("Upgrade: websocket\r\n");
        sb.append("Connection: Upgrade\r\n");
        sb.append("Sec-WebSocket-Key: ").append(key).append("\r\n");
        sb.append("Sec-WebSocket-Version: 13\r\n");
        sb.append("User-Agent: Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) "
                + "Chrome/120.0.0.0 Mobile Safari/537.36\r\n");
        sb.append("\r\n");
        return utf8(sb.toString());
    }

    /** Кадр WebSocket от клиента: с маской, как требует RFC 6455. */
    public static byte[] wsFrame(byte[] payload, int off, int len, int opcode, byte[] mask) {
        int header = 6 + (len < 126 ? 0 : len <= 65535 ? 2 : 8);
        byte[] out = new byte[header + len];
        out[0] = (byte) (0x80 | opcode);
        int i = 2;
        if (len < 126) {
            out[1] = (byte) (0x80 | len);
        } else if (len <= 65535) {
            out[1] = (byte) (0x80 | 126);
            out[2] = (byte) (len >> 8);
            out[3] = (byte) len;
            i = 4;
        } else {
            out[1] = (byte) (0x80 | 127);
            for (int k = 0; k < 8; k++) out[2 + k] = (byte) ((len >>> (56 - 8 * k)) & 0xFF);
            i = 10;
        }
        System.arraycopy(mask, 0, out, i, 4);
        i += 4;
        for (int k = 0; k < len; k++) out[i + k] = (byte) (payload[off + k] ^ mask[k & 3]);
        return out;
    }

    /**
     * Сборка кадров WebSocket, которые приходят от сервера: склеивает куски
     * сообщения, отвечает на ping, замечает закрытие.
     */
    public static final class WsReader {
        private byte[] buf = new byte[0];
        private int pos;
        private byte[] message = new byte[0];
        private int msgPos;
        private byte[] partial = new byte[0];
        private boolean partialOpen;
        private boolean closed;
        private boolean ping;

        /** Добавить байты, прочитанные из сокета. */
        public void feed(byte[] data, int off, int len) {
            if (len <= 0) return;
            if (pos > 0 && pos == buf.length) {
                buf = new byte[0];
                pos = 0;
            } else if (pos > 4096) {
                byte[] rest = new byte[buf.length - pos];
                System.arraycopy(buf, pos, rest, 0, rest.length);
                buf = rest;
                pos = 0;
            }
            byte[] merged = new byte[buf.length - pos + len];
            System.arraycopy(buf, pos, merged, 0, buf.length - pos);
            System.arraycopy(data, off, merged, buf.length - pos, len);
            buf = merged;
            pos = 0;
        }

        /** Байты сообщения; 0 — данных пока нет; -1 — сервер закрыл соединение. */
        public int read(byte[] out) {
            return read(out, 0, out.length);
        }

        /** То же, но в заданное место буфера. */
        public int read(byte[] out, int off, int len) {
            while (true) {
                if (msgPos < message.length) {
                    int n = Math.min(len, message.length - msgPos);
                    System.arraycopy(message, msgPos, out, off, n);
                    msgPos += n;
                    return n;
                }
                if (closed) return -1;
                if (!next()) return 0;
            }
        }

        /** Пришёл ли ping, на который нужно ответить pong. */
        public boolean takePing() {
            boolean was = ping;
            ping = false;
            return was;
        }

        public boolean closed() {
            return closed;
        }

        private boolean next() {
            int avail = buf.length - pos;
            if (avail < 2) return false;
            int b0 = buf[pos] & 0xFF;
            int b1 = buf[pos + 1] & 0xFF;
            boolean fin = (b0 & 0x80) != 0;
            int opcode = b0 & 0x0F;
            boolean masked = (b1 & 0x80) != 0;
            long len = b1 & 0x7F;
            int header = 2;
            if (len == 126) {
                if (avail < 4) return false;
                len = u16(buf, pos + 2);
                header = 4;
            } else if (len == 127) {
                if (avail < 10) return false;
                len = 0;
                for (int k = 0; k < 8; k++) len = (len << 8) | (buf[pos + 2 + k] & 0xFF);
                header = 10;
            }
            if (masked) header += 4;
            if (len < 0 || len > (1 << 20)) {
                closed = true;
                return true;
            }
            if (avail < header + len) return false;
            byte[] payload = new byte[(int) len];
            System.arraycopy(buf, pos + header, payload, 0, (int) len);
            if (masked) {
                for (int i = 0; i < payload.length; i++) payload[i] ^= buf[pos + header - 4 + (i & 3)];
            }
            pos += header + (int) len;
            if (opcode == WS_CLOSE) {
                closed = true;
                return true;
            }
            if (opcode == WS_PING) {
                ping = true;
                return true;
            }
            if (opcode == WS_PONG) return true;
            if (opcode == WS_TEXT || opcode == WS_BINARY) {
                if (fin) {
                    message = payload;
                    msgPos = 0;
                } else {
                    partial = payload;
                    partialOpen = true;
                }
                return true;
            }
            // Продолжение разбитого сообщения.
            if (!partialOpen) {
                closed = true;
                return true;
            }
            byte[] merged = new byte[partial.length + payload.length];
            System.arraycopy(partial, 0, merged, 0, partial.length);
            System.arraycopy(payload, 0, merged, partial.length, payload.length);
            partial = merged;
            if (fin) {
                partialOpen = false;
                message = partial;
                msgPos = 0;
                partial = new byte[0];
            }
            return true;
        }
    }

    // ─── DNS ───────────────────────────────────────────────────────────────

    /** Идентификатор DNS-запроса. */
    public static int dnsId(byte[] q, int len) {
        return len >= 2 ? u16(q, 0) : 0;
    }

    /** Где кончается секция вопроса; -1 — запрос битый. */
    public static int dnsQuestionEnd(byte[] q, int len) {
        if (len < 12) return -1;
        int i = 12;
        while (i < len) {
            int l = q[i] & 0xFF;
            if (l == 0) {
                i++;
                break;
            }
            if (l > 63) return -1;
            i += 1 + l;
            if (i > len) return -1;
        }
        int end = i + 4;
        return end <= len ? end : -1;
    }

    /** Имя, которое спрашивают (в нижнем регистре); "" — разобрать не удалось. */
    public static String dnsQuestion(byte[] q, int len) {
        if (len < 12) return "";
        StringBuilder sb = new StringBuilder();
        int i = 12;
        while (i < len) {
            int l = q[i] & 0xFF;
            if (l == 0) break;
            if (l > 63 || i + 1 + l > len) return "";
            if (sb.length() > 0) sb.append('.');
            for (int k = 1; k <= l; k++) {
                char c = (char) (q[i + k] & 0xFF);
                sb.append(c >= 'A' && c <= 'Z' ? (char) (c + 32) : c);
            }
            i += 1 + l;
        }
        return sb.toString();
    }

    /** Ключ кэша: секция вопроса в шестнадцатеричном виде. */
    public static String dnsKey(byte[] q, int len) {
        int end = dnsQuestionEnd(q, len);
        if (end < 0) return "";
        StringBuilder sb = new StringBuilder((end - 12) * 2);
        for (int i = 12; i < end; i++) {
            int v = q[i] & 0xFF;
            sb.append(Character.forDigit(v >> 4, 16));
            sb.append(Character.forDigit(v & 0x0F, 16));
        }
        return sb.toString();
    }

    /** Код ответа DNS (0 — без ошибки). */
    public static int dnsRcode(byte[] response, int len) {
        return len >= 4 ? response[3] & 0x0F : -1;
    }

    /** Сколько записей в ответе (вопросы + ответы + авторитетные + дополнительные). */
    public static int dnsCount(byte[] response, int len) {
        if (len < 12) return 0;
        return u16(response, 4) + u16(response, 6) + u16(response, 8) + u16(response, 10);
    }

    /** Обрезать ответ до максимального размера, выставив флаг «ответ обрезан». */
    public static byte[] dnsTruncate(byte[] response, int max) {
        if (response.length <= max) return response;
        byte[] out = new byte[max];
        System.arraycopy(response, 0, out, 0, max);
        out[2] |= 0x02;
        return out;
    }

    /** Собрать DNS-запрос: удобно для проверки. */
    public static byte[] dnsQuery(int id, String name, int type) {
        byte[] q = new byte[12 + name.length() + 2 + 4];
        put16(q, 0, id);
        put16(q, 2, 0x0100);
        put16(q, 4, 1);
        int i = 12;
        for (String label : name.split("\\.")) {
            byte[] l = utf8(label);
            q[i++] = (byte) l.length;
            System.arraycopy(l, 0, q, i, l.length);
            i += l.length;
        }
        q[i++] = 0;
        put16(q, i, type);
        put16(q, i + 2, 1);
        return q;
    }
}
