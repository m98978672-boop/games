package com.antiblock.app.logic;

import com.antiblock.app.util.Urls;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Разбор подписки VPN: список ссылок вида
 * {@code vless://<uuid>@<адрес>:<порт>?security=reality&sni=…&pbk=…#<имя>}.
 *
 * Подписка приходит либо обычным текстом, либо в base64 — здесь и то и
 * другое. Логика чистая: без Android и без сети, поэтому проверяется тестами.
 * Разбираем вручную, а не через {@code java.net.URI}: в именах узлов бывает
 * кириллица и другие символы, на которых URI ломается.
 */
public final class VlessLogic {

    private VlessLogic() { }

    /** Один узел подписки. */
    public static final class Node {
        /** Ссылка целиком — её копируют в VPN-клиент. */
        public final String raw;
        public final String name;
        public final String address;
        public final int port;
        /** reality | tls | none. */
        public final String security;
        /** Домен, под который маскируется соединение. */
        public final String sni;
        /** tcp | ws | grpc | http | … */
        public final String type;
        /** Host-заголовок (для ws/http). */
        public final String host;
        /** Есть ли публичный ключ Reality. */
        public final boolean hasPbk;
        /** Адрес — IP, а не домен (DNS не нужен). */
        public final boolean ip;
        /** Идентификатор пользователя: по нему сервер узнаёт своего. */
        public final String uuid;
        /** Путь WebSocket-соединения (для type=ws). */
        public final String path;
        /** Протоколы ALPN из ссылки, через запятую; "" — не указаны. */
        public final String alpn;
        /** Управление потоком XTLS (vision); такие узлы встроенный VPN не поднимает. */
        public final String flow;

        Node(String raw, String name, String address, int port, String security, String sni, String type,
             String host, boolean hasPbk, boolean ip, String uuid, String path, String alpn, String flow) {
            this.raw = raw;
            this.name = name;
            this.address = address;
            this.port = port;
            this.security = security;
            this.sni = sni;
            this.type = type;
            this.host = host;
            this.hasPbk = hasPbk;
            this.ip = ip;
            this.uuid = uuid;
            this.path = path;
            this.alpn = alpn;
            this.flow = flow;
        }

        /** Ключ для отсева одинаковых узлов. */
        public String key() {
            return address + ":" + port + "/" + security + "/" + sni;
        }

        /** Шифровано ли соединение (Reality или TLS). */
        public boolean secure() {
            return "reality".equals(security) || "tls".equals(security);
        }
    }

    /** Что получилось из текста подписки. */
    public static final class Parsed {
        public final List<Node> nodes;
        /** Строки других протоколов (vmess, trojan, ss…): их не разбираем. */
        public final int other;

        Parsed(List<Node> nodes, int other) {
            this.nodes = nodes;
            this.other = other;
        }
    }

    /**
     * Разобрать тело подписки: текст или base64. Кривые строки пропускаются,
     * пустая подписка даёт пустой список.
     */
    public static Parsed parse(String body) {
        List<Node> nodes = new ArrayList<Node>();
        int other = 0;
        String text = body == null ? "" : body.trim();
        if (!text.isEmpty() && !text.contains("://")) {
            String decoded = decodeBase64(text);
            if (decoded != null && decoded.contains("://")) text = decoded;
        }
        for (String line : text.split("\\r?\\n")) {
            String s = line.trim();
            if (s.isEmpty()) continue;
            String lower = s.toLowerCase();
            if (lower.startsWith("vless://")) {
                Node node = parseNode(s);
                if (node != null) nodes.add(node);
            } else if (lower.contains("://")) {
                other++;
            }
        }
        return new Parsed(nodes, other);
    }

    /** Разобрать одну ссылку; null — ссылка неполная или битая. */
    public static Node parseNode(String raw) {
        if (raw == null) return null;
        String s = raw.trim();
        if (!s.regionMatches(true, 0, "vless://", 0, 8)) return null;
        String rest = s.substring(8);
        String name = "";
        int hash = rest.indexOf('#');
        if (hash >= 0) {
            name = Urls.decodeComponent(rest.substring(hash + 1)).trim();
            rest = rest.substring(0, hash);
        }
        String query = "";
        int q = rest.indexOf('?');
        if (q >= 0) {
            query = rest.substring(q + 1);
            rest = rest.substring(0, q);
        }
        int at = rest.lastIndexOf('@');
        if (at <= 0 || at == rest.length() - 1) return null;
        String uuid = rest.substring(0, at).trim();
        String hostPort = rest.substring(at + 1);
        String address;
        int port;
        if (hostPort.startsWith("[")) {
            int close = hostPort.indexOf(']');
            if (close <= 1) return null;
            address = hostPort.substring(1, close);
            int colon = hostPort.indexOf(':', close);
            port = colon >= 0 ? toPort(hostPort.substring(colon + 1)) : 443;
        } else {
            int colon = hostPort.lastIndexOf(':');
            address = colon >= 0 ? hostPort.substring(0, colon) : hostPort;
            port = colon >= 0 ? toPort(hostPort.substring(colon + 1)) : 443;
        }
        if (address.isEmpty() || port < 1 || port > 65535) return null;

        Map<String, String> params = params(query);
        String security = lower(params.get("security"));
        if (security.isEmpty()) security = "none";
        String type = lower(params.get("type"));
        if (type.isEmpty()) type = "tcp";
        String sni = firstNonEmpty(params.get("sni"), params.get("peer"), params.get("host"));
        String host = params.get("host") == null ? "" : params.get("host").trim();
        boolean hasPbk = !firstNonEmpty(params.get("pbk")).isEmpty();
        String path = params.get("path") == null ? "" : params.get("path").trim();
        String alpn = params.get("alpn") == null ? "" : params.get("alpn").trim();
        String flow = lower(params.get("flow"));
        if (name.isEmpty()) name = address + ":" + port;
        return new Node(s, name, address, port, security, sni, type, host, hasPbk, isIp(address),
                uuid, path, alpn, flow);
    }

    private static Map<String, String> params(String query) {
        Map<String, String> out = new LinkedHashMap<String, String>();
        if (query == null || query.isEmpty()) return out;
        for (String pair : query.split("&")) {
            if (pair.isEmpty()) continue;
            int eq = pair.indexOf('=');
            String key = eq >= 0 ? pair.substring(0, eq) : pair;
            String value = eq >= 0 ? pair.substring(eq + 1) : "";
            out.put(lower(Urls.decodeComponent(key)), Urls.decodeComponent(value));
        }
        return out;
    }

    private static int toPort(String s) {
        try {
            return Integer.parseInt(s.trim());
        } catch (RuntimeException e) {
            return -1;
        }
    }

    private static String lower(String s) {
        return s == null ? "" : s.trim().toLowerCase();
    }

    private static String firstNonEmpty(String... values) {
        for (String v : values) {
            if (v != null && !v.trim().isEmpty()) return v.trim();
        }
        return "";
    }

    /** Похоже ли на IPv4 или IPv6 (без квадратных скобок). */
    public static boolean isIp(String host) {
        if (host == null || host.isEmpty()) return false;
        if (host.indexOf(':') >= 0) return true;
        String[] parts = host.split("\\.", -1);
        if (parts.length != 4) return false;
        for (String part : parts) {
            if (part.isEmpty() || part.length() > 3) return false;
            for (int i = 0; i < part.length(); i++) {
                if (part.charAt(i) < '0' || part.charAt(i) > '9') return false;
            }
            if (Integer.parseInt(part) > 255) return false;
        }
        return true;
    }

    /**
     * Base64 (обычный или URL-безопасный, с отступами и без). Возвращает
     * null, если текст не похож на base64.
     */
    public static String decodeBase64(String text) {
        if (text == null) return null;
        StringBuilder clean = new StringBuilder(text.length());
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\n' || c == '\r' || c == ' ' || c == '\t') continue;
            if (c == '=') break;
            if (c == '-') c = '+';
            else if (c == '_') c = '/';
            clean.append(c);
        }
        int n = clean.length();
        if (n < 4 || n % 4 == 1) return null;
        byte[] bytes = new byte[n * 3 / 4];
        int acc = 0;
        int bits = 0;
        int k = 0;
        for (int i = 0; i < n; i++) {
            int v = base64Value(clean.charAt(i));
            if (v < 0) return null;
            acc = (acc << 6) | v;
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                bytes[k++] = (byte) ((acc >> bits) & 0xFF);
            }
        }
        return utf8(bytes, k);
    }

    private static int base64Value(char c) {
        if (c >= 'A' && c <= 'Z') return c - 'A';
        if (c >= 'a' && c <= 'z') return c - 'a' + 26;
        if (c >= '0' && c <= '9') return c - '0' + 52;
        if (c == '+') return 62;
        if (c == '/') return 63;
        return -1;
    }

    /** UTF-8 → строка, без зависимости от кодировок платформы. */
    private static String utf8(byte[] b, int len) {
        StringBuilder sb = new StringBuilder(len);
        int i = 0;
        while (i < len) {
            int c = b[i] & 0xFF;
            if (c < 0x80) {
                sb.append((char) c);
                i++;
            } else if ((c & 0xE0) == 0xC0 && i + 1 < len) {
                sb.append((char) (((c & 0x1F) << 6) | (b[i + 1] & 0x3F)));
                i += 2;
            } else if ((c & 0xF0) == 0xE0 && i + 2 < len) {
                sb.append((char) (((c & 0x0F) << 12) | ((b[i + 1] & 0x3F) << 6) | (b[i + 2] & 0x3F)));
                i += 3;
            } else if ((c & 0xF8) == 0xF0 && i + 3 < len) {
                int cp = ((c & 0x07) << 18) | ((b[i + 1] & 0x3F) << 12) | ((b[i + 2] & 0x3F) << 6) | (b[i + 3] & 0x3F);
                cp -= 0x10000;
                sb.append((char) (0xD800 + (cp >> 10)));
                sb.append((char) (0xDC00 + (cp & 0x3FF)));
                i += 4;
            } else {
                sb.append('?');
                i++;
            }
        }
        return sb.toString();
    }
}
