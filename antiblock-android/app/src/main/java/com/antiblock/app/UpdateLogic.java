package com.antiblock.app;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Логика обновлений без Android: разбор ответа GitHub, выбор нашего релиза,
 * сравнение версий. Вынесено отдельно, чтобы проверять обычными JUnit-тестами
 * на компьютере, без телефона и эмулятора.
 */
public final class UpdateLogic {

    /** Наши релизы помечаются тегом apk-vX.Y.Z: в репозитории есть и чужие. */
    public static final String TAG_PREFIX = "apk-v";
    /** Файл приложения в релизе называется antiblock-X.Y.Z.apk. */
    public static final String ASSET_PREFIX = "antiblock-";
    /** Сколько релизов приходит на одной странице GitHub API. */
    public static final int PAGE_SIZE = 30;
    /** Список релизов репозитория с приложением. */
    public static final String RELEASES_URL =
            "https://api.github.com/repos/m98978672-boop/games/releases?per_page=" + PAGE_SIZE;
    /** Репозиторий с приложением. */
    public static final String REPO_URL = "https://github.com/m98978672-boop/games";
    /**
     * Список всех меток репозитория, как его отдаёт git-сервер: без API, без
     * лимита запросов и без ограничения на число релизов. Запасной путь, когда
     * API недоступен, упёрся в лимит (60 в час на один IP, а IP у мобильных
     * операторов общий) или наш релиз оказался дальше первых страниц.
     */
    public static final String REFS_URL = REPO_URL + ".git/info/refs?service=git-upload-pack";
    private static final String DOWNLOAD_BASE = REPO_URL + "/releases/download/";
    private static final String TAG_REF = "refs/tags/";

    private UpdateLogic() { }

    /** Релиз, в котором лежит наш APK. */
    public static final class Apk {
        public final String tag;
        public final String version;
        public final String url;
        public final String name;
        public final long size;
        public final String notes;

        public Apk(String tag, String version, String url, String name, long size, String notes) {
            this.tag = tag;
            this.version = version;
            this.url = url;
            this.name = name;
            this.size = size;
            this.notes = notes;
        }
    }

    /** «apk-v1.2.3» → «1.2.3». */
    public static String versionOf(String tag) {
        if (tag == null) return "";
        String s = tag.trim();
        if (s.startsWith(TAG_PREFIX)) {
            s = s.substring(TAG_PREFIX.length());
        } else if (s.length() > 1 && (s.charAt(0) == 'v' || s.charAt(0) == 'V') && Character.isDigit(s.charAt(1))) {
            s = s.substring(1);
        }
        return s.trim();
    }

    /**
     * Сравнение версий: -1 (a старше b), 0 (равны), 1 (a новее b).
     * «1.10» новее «1.9», «1.0» равно «1.0.0», «1.0.0-beta» старше «1.0.0».
     */
    public static int compare(String a, String b) {
        String[] pa = parts(a);
        String[] pb = parts(b);
        int n = Math.max(pa.length, pb.length);
        for (int i = 0; i < n; i++) {
            long x = i < pa.length ? toLong(pa[i]) : 0L;
            long y = i < pb.length ? toLong(pb[i]) : 0L;
            if (x != y) return x < y ? -1 : 1;
        }
        String sa = suffix(a);
        String sb = suffix(b);
        if (sa.isEmpty() && sb.isEmpty()) return 0;
        if (sa.isEmpty()) return 1;
        if (sb.isEmpty()) return -1;
        int c = sa.compareTo(sb);
        return c < 0 ? -1 : (c > 0 ? 1 : 0);
    }

    /** «1.2.3-beta» → [«1», «2», «3»]: всё после первого «-» или «+» отбрасывается. */
    private static String[] parts(String version) {
        if (version == null) return new String[0];
        String s = version.trim();
        int cut = cutAt(s);
        s = s.substring(0, cut);
        if (s.isEmpty()) return new String[0];
        return s.split("\\.");
    }

    private static String suffix(String version) {
        if (version == null) return "";
        String s = version.trim();
        return s.substring(cutAt(s));
    }

    private static int cutAt(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '-' || c == '+') return i;
        }
        return s.length();
    }

    private static final Pattern DIGITS = Pattern.compile("\\d+");

    private static long toLong(String part) {
        Matcher m = DIGITS.matcher(part);
        if (!m.find()) return 0L;
        String digits = m.group();
        if (digits.length() > 18) return Long.MAX_VALUE;
        try {
            return Long.parseLong(digits);
        } catch (NumberFormatException e) {
            return 0L;
        }
    }

    /**
     * Ищет в ответе GitHub самый новый релиз с нашим APK.
     * Возвращает null, если такого релиза нет или ответ не разобрать.
     */
    public static Apk pickLatest(String json) {
        Object root = MiniJson.parse(json);
        if (!(root instanceof List)) return null;
        Apk best = null;
        for (Object item : (List<?>) root) {
            if (!(item instanceof Map)) continue;
            Map<?, ?> rel = (Map<?, ?>) item;
            if (Boolean.TRUE.equals(rel.get("draft")) || Boolean.TRUE.equals(rel.get("prerelease"))) continue;
            String tag = text(rel.get("tag_name"));
            if (!tag.startsWith(TAG_PREFIX)) continue;
            String version = versionOf(tag);
            if (version.isEmpty()) continue;
            Object assets = rel.get("assets");
            if (!(assets instanceof List)) continue;
            Map<?, ?> asset = null;
            for (Object a : (List<?>) assets) {
                if (!(a instanceof Map)) continue;
                String name = text(((Map<?, ?>) a).get("name")).toLowerCase(Locale.ROOT);
                if (name.startsWith(ASSET_PREFIX) && name.endsWith(".apk")) {
                    asset = (Map<?, ?>) a;
                    break;
                }
            }
            if (asset == null) continue;
            String url = text(asset.get("browser_download_url"));
            if (!isReleaseDownload(url)) continue;
            if (best != null && compare(version, best.version) <= 0) continue;
            best = new Apk(tag, version, url, text(asset.get("name")), number(asset.get("size")), text(rel.get("body")));
        }
        return best;
    }

    /** Сколько релизов в ответе: нужно, чтобы понять, есть ли следующая страница. */
    public static int countReleases(String json) {
        Object root = MiniJson.parse(json);
        return root instanceof List ? ((List<?>) root).size() : -1;
    }

    /** Тег вида apk-v1.2.3: из него собирается адрес файла, поэтому ничего лишнего. */
    private static final Pattern SAFE_TAG = Pattern.compile("apk-v[0-9]+(?:\\.[0-9]+)*");

    /**
     * Ищет самую новую нашу метку в ответе git-сервера (info/refs).
     * Списка файлов там нет, поэтому адрес APK собираем по правилам, которым
     * следует сборка: antiblock-<версия>.apk в релизе apk-v<версия>.
     * Возвращает null, если нашей метки нет или ответ не разобран.
     */
    public static Apk pickLatestFromRefs(String refs) {
        if (refs == null || refs.isEmpty()) return null;
        Apk best = null;
        int pos = 0;
        int guard = 0;
        while (pos + 4 <= refs.length() && guard++ < 100000) {
            int len;
            try {
                len = Integer.parseInt(refs.substring(pos, pos + 4), 16);
            } catch (NumberFormatException e) {
                break;
            }
            if (len == 0) { // пустой пакет-разделитель
                pos += 4;
                continue;
            }
            if (len < 4 || len > 8192 || pos + len > refs.length()) break;
            String line = refs.substring(pos + 4, pos + len);
            pos += len;
            int sp = line.indexOf(' ');
            if (sp < 0) continue;
            int end = line.length();
            for (int i = sp + 1; i < line.length(); i++) {
                char c = line.charAt(i);
                if (c == '\n' || c == '\0') {
                    end = i;
                    break;
                }
            }
            String ref = line.substring(sp + 1, end);
            // В имени метки пробелов и табов быть не может: такая строка битая.
            if (ref.indexOf(' ') >= 0 || ref.indexOf('\t') >= 0 || ref.indexOf('\r') >= 0) continue;
            if (!ref.startsWith(TAG_REF + TAG_PREFIX)) continue;
            String tag = ref.substring(TAG_REF.length());
            if (!SAFE_TAG.matcher(tag).matches()) continue;
            String version = versionOf(tag);
            if (version.isEmpty()) continue;
            if (best != null && compare(version, best.version) <= 0) continue;
            String name = ASSET_PREFIX + version + ".apk";
            String url = DOWNLOAD_BASE + tag + "/" + name;
            if (!isReleaseDownload(url)) continue;
            best = new Apk(tag, version, url, name, 0L, "");
        }
        return best;
    }

    /** Ссылка на файл релиза: только https и только github.com. */
    public static boolean isReleaseDownload(String url) {
        if (url == null) return false;
        try {
            URI u = new URI(url);
            if (!"https".equalsIgnoreCase(u.getScheme())) return false;
            String host = u.getHost();
            if (host == null || !host.equalsIgnoreCase("github.com")) return false;
            String path = u.getPath();
            return path != null && path.contains("/releases/download/");
        } catch (Exception e) {
            return false;
        }
    }

    /** «1,2 МБ» для диалога обновления. */
    public static String formatSize(long bytes) {
        if (bytes <= 0L) return "";
        if (bytes < 1024L) return bytes + " Б";
        double kb = bytes / 1024.0;
        if (kb < 1024.0) return String.format(Locale.ROOT, "%.0f КБ", kb);
        return String.format(Locale.ROOT, "%.1f МБ", kb / 1024.0).replace('.', ',');
    }

    /** Текст релиза без markdown-разметки и не длиннее max символов. */
    public static String shortenNotes(String body, int max) {
        if (body == null || max <= 0) return "";
        String s = body.replace("\r\n", "\n").replace('\r', '\n');
        s = s.replaceAll("(?m)^#{1,6}\\s*", "");
        s = s.replace("**", "").replace("__", "");
        s = s.replaceAll("`{1,3}", "");
        s = s.replaceAll("\\[([^\\]]+)]\\([^)]+\\)", "$1");
        s = s.replaceAll("(?m)^\\s*[-*+]\\s+", "• ");
        s = s.replaceAll("(?m)^>\\s?", "");
        s = s.replaceAll("\n{3,}", "\n\n").trim();
        if (s.length() <= max) return s;
        int cut = s.lastIndexOf(' ', max);
        if (cut < max / 2) cut = max;
        return s.substring(0, cut).trim() + "…";
    }

    private static String text(Object o) {
        return o instanceof String ? (String) o : "";
    }

    private static long number(Object o) {
        return o instanceof Number ? ((Number) o).longValue() : 0L;
    }

    /**
     * Маленький разбор JSON: объекты → Map, массивы → List, строки, числа,
     * true/false/null. Сломанный JSON даёт null, а не исключение.
     */
    static final class MiniJson {
        private static final int MAX_DEPTH = 64;
        private static final Pattern NUMBER = Pattern.compile("-?(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?");

        private final String src;
        private int pos;
        private int depth;

        private MiniJson(String src) {
            this.src = src;
        }

        static Object parse(String json) {
            if (json == null) return null;
            try {
                MiniJson p = new MiniJson(json);
                p.ws();
                Object value = p.value();
                p.ws();
                if (p.pos != p.src.length()) return null; // хвост — не доверяем
                return value;
            } catch (RuntimeException e) {
                return null;
            }
        }

        private void ws() {
            while (pos < src.length()) {
                char c = src.charAt(pos);
                if (c != ' ' && c != '\t' && c != '\n' && c != '\r') break;
                pos++;
            }
        }

        private char peek() {
            if (pos >= src.length()) throw new IllegalArgumentException("конец JSON");
            return src.charAt(pos);
        }

        private Object value() {
            char c = peek();
            if (c == '{') return object();
            if (c == '[') return array();
            if (c == '"') return string();
            if (c == 't') { expect("true"); return Boolean.TRUE; }
            if (c == 'f') { expect("false"); return Boolean.FALSE; }
            if (c == 'n') { expect("null"); return null; }
            return number();
        }

        private Map<String, Object> object() {
            enter();
            Map<String, Object> map = new LinkedHashMap<String, Object>();
            pos++; // {
            ws();
            if (peek() == '}') { pos++; depth--; return map; }
            while (true) {
                ws();
                String key = string();
                ws();
                if (peek() != ':') throw new IllegalArgumentException("нет двоеточия");
                pos++;
                ws();
                map.put(key, value());
                ws();
                char c = peek();
                if (c == ',') { pos++; continue; }
                if (c == '}') { pos++; depth--; return map; }
                throw new IllegalArgumentException("плохой объект");
            }
        }

        private List<Object> array() {
            enter();
            List<Object> list = new ArrayList<Object>();
            pos++; // [
            ws();
            if (peek() == ']') { pos++; depth--; return list; }
            while (true) {
                ws();
                list.add(value());
                ws();
                char c = peek();
                if (c == ',') { pos++; continue; }
                if (c == ']') { pos++; depth--; return list; }
                throw new IllegalArgumentException("плохой массив");
            }
        }

        private void enter() {
            if (++depth > MAX_DEPTH) throw new IllegalArgumentException("слишком глубоко");
        }

        private String string() {
            if (peek() != '"') throw new IllegalArgumentException("нет кавычки");
            pos++;
            StringBuilder out = new StringBuilder();
            while (true) {
                if (pos >= src.length()) throw new IllegalArgumentException("строка не закрыта");
                char c = src.charAt(pos++);
                if (c == '"') return out.toString();
                if (c != '\\') { out.append(c); continue; }
                if (pos >= src.length()) throw new IllegalArgumentException("плохой escape");
                char e = src.charAt(pos++);
                switch (e) {
                    case '"': out.append('"'); break;
                    case '\\': out.append('\\'); break;
                    case '/': out.append('/'); break;
                    case 'b': out.append('\b'); break;
                    case 'f': out.append('\f'); break;
                    case 'n': out.append('\n'); break;
                    case 'r': out.append('\r'); break;
                    case 't': out.append('\t'); break;
                    case 'u':
                        if (pos + 4 > src.length()) throw new IllegalArgumentException("плохой \\u");
                        out.append((char) Integer.parseInt(src.substring(pos, pos + 4), 16));
                        pos += 4;
                        break;
                    default:
                        throw new IllegalArgumentException("неизвестный escape");
                }
            }
        }

        private Object number() {
            Matcher m = NUMBER.matcher(src);
            m.region(pos, src.length());
            if (!m.lookingAt()) throw new IllegalArgumentException("плохое число");
            pos = m.end();
            return Double.valueOf(m.group());
        }

        private void expect(String word) {
            if (!src.startsWith(word, pos)) throw new IllegalArgumentException("ожидалось " + word);
            pos += word.length();
        }
    }
}
