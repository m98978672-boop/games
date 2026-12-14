package com.antiblock.app.util;

import java.io.ByteArrayOutputStream;
import java.net.MalformedURLException;
import java.net.URL;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Разбор и сборка адресов — так же, как это делает браузер (URL и
 * URLSearchParams), но без Android и без сторонних библиотек.
 *
 * java.net.URI для этой задачи слишком строг (ругается на пробелы и часть
 * символов, которые браузер спокойно принимает), поэтому разбираем
 * java.net.URL, а проценты и параметры запроса декодируем сами.
 */
public final class Urls {

    private Urls() { }

    private static final char[] HEX = "0123456789ABCDEF".toCharArray();

    /** Разобранный http(s)-адрес. */
    public static final class Parsed {
        /** Нормализованный адрес: схема и хост в нижнем регистре, путь всегда есть. */
        public final String url;
        public final String scheme;
        /** Хост без порта, в нижнем регистре. */
        public final String host;
        /** Хост с портом, если порт нестандартный. */
        public final String hostPort;
        /** Схема + хост (+ порт). */
        public final String origin;
        /** Путь как есть, с процентами (не пустой). */
        public final String path;
        /** Строка запроса без «?»; null — если запроса нет. */
        public final String query;
        /** Якорь без «#»; null — если его нет. */
        public final String fragment;
        /** Сегменты пути без пустых, уже декодированные. */
        public final List<String> segments;

        Parsed(String url, String scheme, String host, String hostPort, String origin,
               String path, String query, String fragment, List<String> segments) {
            this.url = url;
            this.scheme = scheme;
            this.host = host;
            this.hostPort = hostPort;
            this.origin = origin;
            this.path = path;
            this.query = query;
            this.fragment = fragment;
            this.segments = segments;
        }

        /** Путь вместе с запросом — как pathname + search в браузере. */
        public String pathAndQuery() {
            return query == null ? path : path + "?" + query;
        }

        public String segment(int index) {
            return index >= 0 && index < segments.size() ? segments.get(index) : "";
        }

        public boolean hasSegment(int index) {
            return index >= 0 && index < segments.size();
        }
    }

    /** Разбор http(s)-адреса; null — если это не он или адрес битый. */
    public static Parsed parse(String raw) {
        if (raw == null) return null;
        String s = raw.trim();
        if (s.isEmpty()) return null;
        URL u;
        try {
            u = new URL(s);
        } catch (MalformedURLException e) {
            return null;
        }
        String scheme = u.getProtocol() == null ? "" : u.getProtocol().toLowerCase(Locale.US);
        if (!"http".equals(scheme) && !"https".equals(scheme)) return null;
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.US);
        if (host.isEmpty()) return null;
        int port = u.getPort();
        boolean standard = port == -1
                || ("https".equals(scheme) && port == 443)
                || ("http".equals(scheme) && port == 80);
        String hostPort = standard ? host : host + ":" + port;
        String origin = scheme + "://" + hostPort;
        String path = u.getPath() == null ? "" : u.getPath();
        if (path.isEmpty()) path = "/";
        String query = u.getQuery();
        String fragment = u.getRef();
        String userInfo = u.getUserInfo();

        StringBuilder normalized = new StringBuilder(origin.length() + path.length() + 16);
        normalized.append(scheme).append("://");
        if (userInfo != null && !userInfo.isEmpty()) normalized.append(userInfo).append('@');
        normalized.append(hostPort).append(path);
        if (query != null) normalized.append('?').append(query);
        if (fragment != null) normalized.append('#').append(fragment);

        List<String> segments = new ArrayList<String>();
        for (String part : path.split("/")) {
            if (!part.isEmpty()) segments.add(decodeComponent(part));
        }
        return new Parsed(normalized.toString(), scheme, host, hostPort, origin, path, query, fragment, segments);
    }

    /** Только https-адреса: всё остальное (http, javascript, data) — пустая строка. */
    public static String httpsOnly(String url) {
        if (url == null) return "";
        String s = url.trim();
        if (!s.regionMatches(true, 0, "https://", 0, 8)) return "";
        Parsed p = parse(s);
        return p != null && "https".equals(p.scheme) ? s : "";
    }

    /** База инстанса для API: только https, без хвостового слэша и без параметров. */
    public static String apiBase(String url) {
        Parsed p = parse(url);
        if (p == null || !"https".equals(p.scheme)) return "";
        int end = p.path.length();
        while (end > 0 && p.path.charAt(end - 1) == '/') end--;
        return p.origin + p.path.substring(0, end);
    }

    /** Хост адреса (с портом, если он нестандартный); для подписей. */
    public static String hostOf(String url) {
        Parsed p = parse(url);
        if (p != null) return p.hostPort;
        String s = url == null ? "" : url;
        s = s.replaceFirst("(?i)^https?://", "");
        int slash = s.indexOf('/');
        return slash >= 0 ? s.substring(0, slash) : s;
    }

    /** Дописать параметр к адресу. */
    public static String addParam(String url, String key, String value) {
        if (url == null) return "";
        return url + (url.indexOf('?') >= 0 ? '&' : '?') + formEscape(key) + '=' + formEscape(value);
    }

    /**
     * Дописать путь к базе инстанса. База может нести свои параметры
     * (Piped: ?instance=API) — тогда параметры пути и базы сливаются.
     */
    public static String join(String base, String suffix) {
        String clean = stripTrailingSlashes(base == null ? "" : base);
        int qi = clean.indexOf('?');
        if (qi < 0) return clean + suffix;
        String basePath = stripTrailingSlashes(clean.substring(0, qi));
        String baseQuery = clean.substring(qi + 1);
        int si = suffix.indexOf('?');
        String suffixPath = si < 0 ? suffix : suffix.substring(0, si);
        String suffixQuery = si < 0 ? "" : suffix.substring(si + 1);
        String query;
        if (suffixQuery.isEmpty()) query = baseQuery;
        else if (baseQuery.isEmpty()) query = suffixQuery;
        else query = suffixQuery + "&" + baseQuery;
        return basePath + suffixPath + (query.isEmpty() ? "" : "?" + query);
    }

    private static String stripTrailingSlashes(String s) {
        int end = s.length();
        while (end > 0 && s.charAt(end - 1) == '/') end--;
        return s.substring(0, end);
    }

    // ─── Параметры запроса ─────────────────────────────────────────────────

    /** Параметры запроса: get — первое значение, all — все пары. */
    public static final class Query {
        private final List<String[]> entries = new ArrayList<String[]>();

        void add(String key, String value) {
            entries.add(new String[] { key, value });
        }

        public String get(String name) {
            for (String[] e : entries) {
                if (e[0].equals(name)) return e[1];
            }
            return null;
        }

        public int size() {
            return entries.size();
        }
    }

    /** Разбор строки запроса: «+» — пробел, проценты декодируются. */
    public static Query query(String raw) {
        Query out = new Query();
        if (raw == null || raw.isEmpty()) return out;
        for (String part : raw.split("&")) {
            if (part.isEmpty()) continue;
            int eq = part.indexOf('=');
            String key = decodeQuery(eq < 0 ? part : part.substring(0, eq));
            String value = eq < 0 ? "" : decodeQuery(part.substring(eq + 1));
            out.add(key, value);
        }
        return out;
    }

    /** Сборка строки запроса из пар — как URLSearchParams.toString(). */
    public static String formEncode(Map<String, String> params) {
        StringBuilder out = new StringBuilder();
        for (String key : params.keySet()) {
            if (out.length() > 0) out.append('&');
            out.append(formEscape(key)).append('=').append(formEscape(params.get(key)));
        }
        return out.toString();
    }

    /** application/x-www-form-urlencoded: пробел — «+», остальное — процентами. */
    public static String formEscape(String s) {
        return escape(s, true);
    }

    private static boolean isFormSafe(int c) {
        return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')
                || c == '*' || c == '-' || c == '.' || c == '_';
    }

    /**
     * Процентное кодирование UTF-8. Байты считаем сами, без обращения к
     * кодировке платформы: результат одинаков на любом устройстве.
     */
    private static String escape(String s, boolean form) {
        if (s == null) return "";
        StringBuilder out = new StringBuilder(s.length() + 8);
        int i = 0;
        while (i < s.length()) {
            int cp = s.charAt(i);
            int step = 1;
            if (Character.isHighSurrogate((char) cp) && i + 1 < s.length()
                    && Character.isLowSurrogate(s.charAt(i + 1))) {
                cp = Character.toCodePoint((char) cp, s.charAt(i + 1));
                step = 2;
            }
            if (cp < 0x80) {
                if (isFormSafe(cp) || (!form && isComponentSafe(cp))) {
                    out.append((char) cp);
                } else if (form && cp == ' ') {
                    out.append('+');
                } else {
                    hexByte(out, cp);
                }
            } else if (cp < 0x800) {
                hexByte(out, 0xC0 | (cp >> 6));
                hexByte(out, 0x80 | (cp & 0x3F));
            } else if (cp < 0x10000) {
                hexByte(out, 0xE0 | (cp >> 12));
                hexByte(out, 0x80 | ((cp >> 6) & 0x3F));
                hexByte(out, 0x80 | (cp & 0x3F));
            } else {
                hexByte(out, 0xF0 | (cp >> 18));
                hexByte(out, 0x80 | ((cp >> 12) & 0x3F));
                hexByte(out, 0x80 | ((cp >> 6) & 0x3F));
                hexByte(out, 0x80 | (cp & 0x3F));
            }
            i += step;
        }
        return out.toString();
    }

    /** «%XX» для одного байта. */
    private static void hexByte(StringBuilder out, int b) {
        out.append('%').append(HEX[(b >> 4) & 15]).append(HEX[b & 15]);
    }

    /** encodeURIComponent: не трогает A-Za-z0-9-_.!~*'(). */
    public static String encodeComponent(String s) {
        return escape(s, false);
    }

    private static boolean isComponentSafe(int c) {
        return c == '!' || c == '~' || c == '\'' || c == '(' || c == ')';
    }

    /** Сегмент пути: encodeURIComponent, но «@» (хэндлы YouTube) оставляем как есть. */
    public static String segment(String s) {
        return encodeComponent(s).replace("%40", "@");
    }

    // ─── Декодирование ─────────────────────────────────────────────────────

    /** decodeURIComponent для сегмента пути: «+» остаётся плюсом. */
    public static String decodeComponent(String s) {
        return decode(s, false);
    }

    /** Декодирование параметра запроса: «+» — пробел. */
    public static String decodeQuery(String s) {
        return decode(s, true);
    }

    private static String decode(String s, boolean plusIsSpace) {
        if (s == null) return "";
        boolean needed = s.indexOf('%') >= 0 || (plusIsSpace && s.indexOf('+') >= 0);
        if (!needed) return s;
        ByteArrayOutputStream out = new ByteArrayOutputStream(s.length());
        int i = 0;
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == '%' && i + 2 < s.length() && isHex(s.charAt(i + 1)) && isHex(s.charAt(i + 2))) {
                out.write((hex(s.charAt(i + 1)) << 4) | hex(s.charAt(i + 2)));
                i += 3;
                continue;
            }
            if (plusIsSpace && c == '+') {
                out.write(' ');
                i++;
                continue;
            }
            int cp = c;
            int step = 1;
            if (Character.isHighSurrogate(c) && i + 1 < s.length() && Character.isLowSurrogate(s.charAt(i + 1))) {
                cp = Character.toCodePoint(c, s.charAt(i + 1));
                step = 2;
            }
            if (cp < 0x80) {
                out.write(cp);
            } else if (cp < 0x800) {
                out.write(0xC0 | (cp >> 6));
                out.write(0x80 | (cp & 0x3F));
            } else if (cp < 0x10000) {
                out.write(0xE0 | (cp >> 12));
                out.write(0x80 | ((cp >> 6) & 0x3F));
                out.write(0x80 | (cp & 0x3F));
            } else {
                out.write(0xF0 | (cp >> 18));
                out.write(0x80 | ((cp >> 12) & 0x3F));
                out.write(0x80 | ((cp >> 6) & 0x3F));
                out.write(0x80 | (cp & 0x3F));
            }
            i += step;
        }
        return fromUtf8(out.toByteArray(), out.size());
    }

    /** Байты UTF-8 → строка. Нераспознанная последовательность — U+FFFD. */
    private static String fromUtf8(byte[] b, int len) {
        StringBuilder out = new StringBuilder(len);
        int i = 0;
        while (i < len) {
            int c = b[i] & 0xFF;
            int cp;
            if (c < 0x80) {
                cp = c;
                i += 1;
            } else if ((c & 0xE0) == 0xC0 && i + 1 < len) {
                cp = ((c & 0x1F) << 6) | (b[i + 1] & 0x3F);
                i += 2;
            } else if ((c & 0xF0) == 0xE0 && i + 2 < len) {
                cp = ((c & 0x0F) << 12) | ((b[i + 1] & 0x3F) << 6) | (b[i + 2] & 0x3F);
                i += 3;
            } else if ((c & 0xF8) == 0xF0 && i + 3 < len) {
                cp = ((c & 0x07) << 18) | ((b[i + 1] & 0x3F) << 12) | ((b[i + 2] & 0x3F) << 6) | (b[i + 3] & 0x3F);
                i += 4;
            } else {
                cp = 0xFFFD;
                i += 1;
            }
            if (cp < 0x10000) {
                out.append((char) cp);
            } else {
                cp -= 0x10000;
                out.append((char) (0xD800 | (cp >> 10))).append((char) (0xDC00 | (cp & 0x3FF)));
            }
        }
        return out.toString();
    }

    private static boolean isHex(char c) {
        return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
    }

    private static int hex(char c) {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        return c - 'A' + 10;
    }

    /** Удобная пара «имя → значение» с сохранением порядка. */
    public static Map<String, String> params(String... pairs) {
        Map<String, String> out = new LinkedHashMap<String, String>();
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            out.put(pairs[i], pairs[i + 1]);
        }
        return out;
    }
}
