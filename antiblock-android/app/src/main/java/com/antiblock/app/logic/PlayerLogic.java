package com.antiblock.app.logic;

import com.antiblock.app.util.Json;
import com.antiblock.app.util.Urls;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Встроенный плеер YouTube: разбор ссылок, адреса API, выбор потока.
 *
 * Источники данных — публичные API альтернативных клиентов:
 *   • Invidious: /api/v1/videos/&lt;id&gt;?local=true и /api/v1/search;
 *   • Piped:     /streams/&lt;id&gt; и /search.
 * Ответы приходят со сторонних инстансов — это недоверенный ввод: адреса
 * потоков и картинок принимаются только https.
 *
 * Чистая логика (нативный порт player.js): сеть приходит через Fetcher, пул
 * потоков — через Tasks.Pool, поэтому всё проверяется тестами без телефона.
 */
public final class PlayerLogic {

    private PlayerLogic() { }

    public static final Pattern VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");
    private static final Pattern URL_IN_TEXT = Pattern.compile("https?://[^\\s<>\"'«»]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern TRAILING = Pattern.compile("[),.;!?\\]}]+$");
    private static final Pattern HEIGHT = Pattern.compile("(\\d{3,4})\\s*p", Pattern.CASE_INSENSITIVE);
    private static final Pattern BARE_YT = Pattern.compile(
            "^(?:www\\.|m\\.|music\\.)?(?:youtube\\.com|youtu\\.be|youtube-nocookie\\.com)/", Pattern.CASE_INSENSITIVE);
    private static final Pattern PIPED_ID = Pattern.compile("[?&]v=([A-Za-z0-9_-]{11})(?:&|$)");
    private static final Pattern LOCAL_PARAM = Pattern.compile("(^|[?&])local=true(&|$)");
    private static final List<String> VIDEO_PATHS = Arrays.asList("shorts", "embed", "live", "v", "e");
    private static final List<String> THUMB_ORDER = Arrays.asList("medium", "high", "sddefault", "maxres", "default");
    private static final List<String> POSTER_ORDER = Arrays.asList("maxres", "sddefault", "high", "medium");

    public static final String KIND_INVIDIOUS = "invidious";
    public static final String KIND_PIPED = "piped";

    // ─── Мелкие помощники ──────────────────────────────────────────────────

    public static boolean isVideoId(String s) {
        return s != null && VIDEO_ID.matcher(s).matches();
    }

    private static String seg(List<String> segs, int index) {
        return index >= 0 && index < segs.size() ? segs.get(index) : "";
    }

    /** Значение как строка; не строка, не число и не булево — пустая строка. */
    static String text(Json.Value v) {
        if (v == null) return "";
        if (v.isString()) return v.asString("");
        if (v.isNumber() || v.isBoolean()) return Json.stringify(v);
        return "";
    }

    /** Число; всё, что не число, — ноль. */
    static double num(Json.Value v) {
        if (v == null) return 0.0;
        if (v.isNumber()) {
            double d = v.asNumber(0.0);
            return Double.isNaN(d) || Double.isInfinite(d) ? 0.0 : d;
        }
        if (v.isString()) {
            try {
                double d = Double.parseDouble(v.asString("").trim());
                return Double.isNaN(d) || Double.isInfinite(d) ? 0.0 : d;
            } catch (NumberFormatException e) {
                return 0.0;
            }
        }
        return 0.0;
    }

    private static String mimeOf(String type) {
        int semi = type.indexOf(';');
        return (semi >= 0 ? type.substring(0, semi) : type).trim().toLowerCase(java.util.Locale.US);
    }

    /** «720p60» / «1080p» / «360p» → высота в пикселях; иначе 0. */
    public static int parseHeight(String label) {
        if (label == null) return 0;
        Matcher m = HEIGHT.matcher(label);
        if (!m.find()) return 0;
        try {
            return Integer.parseInt(m.group(1));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** Invidious с local=true переписывает адреса плейлистов и сегментов на сам инстанс. */
    private static String withLocal(String url) {
        String s = Urls.httpsOnly(url);
        if (s.isEmpty()) return "";
        if (LOCAL_PARAM.matcher(s).find()) return s;
        return s + (s.indexOf('?') >= 0 ? "&" : "?") + "local=true";
    }

    private static boolean hasError(Json.Value data) {
        Json.Value e = data.get("error");
        if (e == null || e.isNull()) return false;
        if (e.isString()) return !e.asString("").isEmpty();
        if (e.isBoolean()) return e.asBoolean(true);
        if (e.isNumber()) return e.asNumber(0.0) != 0.0;
        return true;
    }

    // ─── Разбор ввода: ссылка YouTube или голый id ─────────────────────────

    public static String videoIdFrom(String input) {
        String s = input == null ? "" : input.trim();
        if (VIDEO_ID.matcher(s).matches()) return s;
        String raw = "";
        Matcher m = URL_IN_TEXT.matcher(s);
        if (m.find()) raw = TRAILING.matcher(m.group()).replaceFirst("");
        if (raw.isEmpty() && BARE_YT.matcher(s).find()) raw = "https://" + s;
        if (raw.isEmpty()) return "";
        Urls.Parsed u = Urls.parse(raw);
        if (u == null) return "";
        String host = u.host.replaceFirst("^(?:www|m|music)\\.", "");
        List<String> segs = u.segments;
        String id = "";
        if ("youtu.be".equals(host)) {
            id = seg(segs, 0);
        } else if ("youtube.com".equals(host) || "youtube-nocookie.com".equals(host)) {
            if ("watch".equals(seg(segs, 0))) {
                String v = Urls.query(u.query).get("v");
                id = v == null ? "" : v;
            } else if (VIDEO_PATHS.contains(seg(segs, 0))) {
                id = seg(segs, 1);
            }
        }
        return VIDEO_ID.matcher(id).matches() ? id : "";
    }

    // ─── Адреса API ────────────────────────────────────────────────────────

    public static String invidiousVideoUrl(String base, String id) {
        String b = Urls.apiBase(base);
        return !b.isEmpty() && isVideoId(id) ? b + "/api/v1/videos/" + id + "?local=true" : "";
    }

    public static String invidiousSearchUrl(String base, String query) {
        String b = Urls.apiBase(base);
        String q = query == null ? "" : query.trim();
        return !b.isEmpty() && !q.isEmpty()
                ? b + "/api/v1/search?q=" + Urls.encodeComponent(q) + "&type=video&sort_by=relevance" : "";
    }

    public static String pipedVideoUrl(String base, String id) {
        String b = Urls.apiBase(base);
        return !b.isEmpty() && isVideoId(id) ? b + "/streams/" + id : "";
    }

    public static String pipedSearchUrl(String base, String query) {
        String b = Urls.apiBase(base);
        String q = query == null ? "" : query.trim();
        return !b.isEmpty() && !q.isEmpty() ? b + "/search?q=" + Urls.encodeComponent(q) + "&filter=videos" : "";
    }

    // ─── Модель ────────────────────────────────────────────────────────────

    /** Кто отдал данные: вид клиента, база и время отклика. */
    public static final class Source {
        public final String kind;
        public final String base;
        public final long ms;

        public Source(String kind, String base, long ms) {
            this.kind = kind;
            this.base = base;
            this.ms = ms;
        }

        /** «Invidious yewtu.be (120 мс)». */
        public String label() {
            String host = base == null ? "" : base.replaceFirst("^https://", "").replaceFirst("/.*$", "");
            return (KIND_PIPED.equals(kind) ? "Piped " : "Invidious ") + host + " (" + ms + " мс)";
        }
    }

    /** Поток для плеера. */
    public static final class Stream {
        public final String url;
        public final String mime;
        public final String itag;
        public final int height;
        public final String label;
        public final long bitrate;
        public final long size;
        public final boolean audioOnly;
        public final boolean hls;

        Stream(String url, String mime, String itag, int height, String label, long bitrate, long size,
               boolean audioOnly, boolean hls) {
            this.url = url;
            this.mime = mime;
            this.itag = itag;
            this.height = height;
            this.label = label;
            this.bitrate = bitrate;
            this.size = size;
            this.audioOnly = audioOnly;
            this.hls = hls;
        }
    }

    /** Карточка видео в списке (поиск, похожие). */
    public static final class Item {
        public final String id;
        public final String title;
        public final String author;
        public final long duration;
        public final long views;
        public final String thumb;

        Item(String id, String title, String author, long duration, long views, String thumb) {
            this.id = id;
            this.title = title;
            this.author = author;
            this.duration = duration;
            this.views = views;
            this.thumb = thumb;
        }
    }

    /** Видео с потоками. */
    public static final class Video implements Sourced {
        public final String id;
        public final String title;
        public final String author;
        public final long duration;
        public final long views;
        public final String thumb;
        public final String poster;
        /** Адрес HLS-манифеста (может быть пустым). */
        public final String hls;
        /** Прогрессивные потоки со звуком. */
        public final List<Stream> video;
        /** Только звук. */
        public final List<Stream> audio;
        public final List<Item> related;
        public Source source;

        Video(String id, String title, String author, long duration, long views, String thumb, String poster,
              String hls, List<Stream> video, List<Stream> audio, List<Item> related) {
            this.id = id;
            this.title = title;
            this.author = author;
            this.duration = duration;
            this.views = views;
            this.thumb = thumb;
            this.poster = poster;
            this.hls = hls;
            this.video = video;
            this.audio = audio;
            this.related = related;
        }

        @Override
        public void setSource(Source s) {
            source = s;
        }
    }

    /** Значение, у которого есть источник. */
    public interface Sourced {
        void setSource(Source source);
    }

    // ─── Нормализация ответов ──────────────────────────────────────────────

    private static String normThumb(Json.Value list, List<String> prefer) {
        if (list == null || !list.isArray()) return "";
        List<Json.Value> items = list.items();
        for (String q : prefer) {
            for (Json.Value t : items) {
                if (t == null || !q.equals(text(t.get("quality")))) continue;
                String u = Urls.httpsOnly(text(t.get("url")));
                if (!u.isEmpty()) return u;
            }
        }
        for (Json.Value t : items) {
            if (t == null) continue;
            String u = Urls.httpsOnly(text(t.get("url")));
            if (!u.isEmpty()) return u;
        }
        return "";
    }

    private static Stream invStream(Json.Value f) {
        if (f == null || !f.isObject()) return null;
        String url = Urls.httpsOnly(text(f.get("url")));
        if (url.isEmpty()) return null;
        String label = text(f.get("qualityLabel"));
        if (label.isEmpty()) label = text(f.get("resolution"));
        int height = parseHeight(label);
        return new Stream(url, mimeOf(text(f.get("type"))), text(f.get("itag")), height,
                height > 0 ? height + "p" : "", (long) num(f.get("bitrate")), (long) num(f.get("clen")), false, false);
    }

    private static Item normInvidiousItem(Json.Value it) {
        if (it == null || !it.isObject()) return null;
        Json.Value type = it.get("type");
        if (type != null && !type.isNull() && !"video".equals(text(type))) return null;
        String id = text(it.get("videoId"));
        if (!VIDEO_ID.matcher(id).matches()) return null;
        return new Item(id, text(it.get("title")), text(it.get("author")),
                (long) num(it.get("lengthSeconds")), (long) num(it.get("viewCount")),
                normThumb(it.get("videoThumbnails"), THUMB_ORDER));
    }

    /**
     * Видео Invidious → потоки и похожие. null — если потоков нет: такой
     * инстанс не подходит, пробуем следующий.
     */
    public static Video normInvidiousVideo(Json.Value data, String id) {
        if (data == null || !data.isObject() || hasError(data)) return null;
        String vid = text(data.get("videoId"));
        if (vid.isEmpty()) vid = id == null ? "" : id;
        if (!VIDEO_ID.matcher(vid).matches()) return null;
        List<Stream> video = new ArrayList<Stream>();
        List<Stream> audio = new ArrayList<Stream>();
        Json.Value formatStreams = data.get("formatStreams");
        if (formatStreams != null && formatStreams.isArray()) {
            for (Json.Value f : formatStreams.items()) {
                Stream s = invStream(f);
                if (s != null) video.add(s);
            }
        }
        Json.Value adaptive = data.get("adaptiveFormats");
        if (adaptive != null && adaptive.isArray()) {
            for (Json.Value f : adaptive.items()) {
                if (f == null || !mimeOf(text(f.get("type"))).startsWith("audio/")) continue;
                Stream s = invStream(f);
                if (s != null) audio.add(s);
            }
        }
        String hls = withLocal(text(data.get("hlsUrl")));
        if (video.isEmpty() && audio.isEmpty() && hls.isEmpty()) return null;
        List<Item> related = new ArrayList<Item>();
        Json.Value recommended = data.get("recommendedVideos");
        if (recommended != null && recommended.isArray()) {
            for (Json.Value it : recommended.items()) {
                Item n = normInvidiousItem(it);
                if (n != null) related.add(n);
            }
        }
        String title = text(data.get("title"));
        return new Video(vid, title.isEmpty() ? "Видео" : title, text(data.get("author")),
                (long) num(data.get("lengthSeconds")), (long) num(data.get("viewCount")),
                normThumb(data.get("videoThumbnails"), THUMB_ORDER),
                normThumb(data.get("videoThumbnails"), POSTER_ORDER),
                hls, video, audio, related);
    }

    /** Результаты поиска Invidious; null — если ответ не массив. */
    public static List<Item> normInvidiousSearch(Json.Value data) {
        if (data == null || !data.isArray()) return null;
        List<Item> out = new ArrayList<Item>();
        for (Json.Value it : data.items()) {
            Item n = normInvidiousItem(it);
            if (n != null) out.add(n);
        }
        return out;
    }

    private static Stream pipedStream(Json.Value f, boolean audio) {
        if (f == null || !f.isObject()) return null;
        String url = Urls.httpsOnly(text(f.get("url")));
        if (url.isEmpty()) return null;
        int height = audio ? 0 : (int) num(f.get("height"));
        if (!audio && height <= 0) height = parseHeight(text(f.get("quality")));
        String fmt = text(f.get("format")).toUpperCase(java.util.Locale.US);
        String mime = mimeOf(text(f.get("mimeType")));
        if (mime.isEmpty()) {
            boolean webm = "WEBM".equals(fmt);
            mime = audio ? (webm ? "audio/webm" : "audio/mp4") : (webm ? "video/webm" : "video/mp4");
        }
        return new Stream(url, mime, text(f.get("itag")), height, !audio && height > 0 ? height + "p" : "",
                (long) num(f.get("bitrate")), (long) num(f.get("contentLength")), audio, false);
    }

    private static Item normPipedItem(Json.Value it) {
        if (it == null || !it.isObject()) return null;
        Json.Value type = it.get("type");
        if (type != null && !type.isNull() && !"stream".equals(text(type))) return null;
        Matcher m = PIPED_ID.matcher(text(it.get("url")));
        if (!m.find()) return null;
        String author = text(it.get("uploaderName"));
        if (author.isEmpty()) author = text(it.get("uploader"));
        return new Item(m.group(1), text(it.get("title")), author,
                (long) num(it.get("duration")), (long) num(it.get("views")), Urls.httpsOnly(text(it.get("thumbnail"))));
    }

    public static Video normPipedVideo(Json.Value data, String id) {
        if (data == null || !data.isObject() || hasError(data)) return null;
        String vid = id == null ? "" : id;
        if (!VIDEO_ID.matcher(vid).matches()) return null;
        List<Stream> video = new ArrayList<Stream>();
        List<Stream> audio = new ArrayList<Stream>();
        Json.Value videoStreams = data.get("videoStreams");
        if (videoStreams != null && videoStreams.isArray()) {
            for (Json.Value f : videoStreams.items()) {
                Json.Value only = f == null ? null : f.get("videoOnly");
                if (only != null && only.isBoolean() && only.asBoolean(false)) continue; // без звука — плеер так не сыграет
                Stream s = pipedStream(f, false);
                if (s != null) video.add(s);
            }
        }
        Json.Value audioStreams = data.get("audioStreams");
        if (audioStreams != null && audioStreams.isArray()) {
            for (Json.Value f : audioStreams.items()) {
                Stream s = pipedStream(f, true);
                if (s != null) audio.add(s);
            }
        }
        String hls = Urls.httpsOnly(text(data.get("hls")));
        if (video.isEmpty() && audio.isEmpty() && hls.isEmpty()) return null;
        List<Item> related = new ArrayList<Item>();
        Json.Value relatedStreams = data.get("relatedStreams");
        if (relatedStreams != null && relatedStreams.isArray()) {
            for (Json.Value it : relatedStreams.items()) {
                Item n = normPipedItem(it);
                if (n != null) related.add(n);
            }
        }
        String thumb = Urls.httpsOnly(text(data.get("thumbnailUrl")));
        String title = text(data.get("title"));
        return new Video(vid, title.isEmpty() ? "Видео" : title, text(data.get("uploader")),
                (long) num(data.get("duration")), (long) num(data.get("views")),
                thumb, thumb, hls, video, audio, related);
    }

    /** Результаты поиска Piped; null — если в ответе нет массива items. */
    public static List<Item> normPipedSearch(Json.Value data) {
        if (data == null || !data.isObject()) return null;
        Json.Value items = data.get("items");
        if (items == null || !items.isArray()) return null;
        List<Item> out = new ArrayList<Item>();
        for (Json.Value it : items.items()) {
            Item n = normPipedItem(it);
            if (n != null) out.add(n);
        }
        return out;
    }

    // ─── Выбор потока ──────────────────────────────────────────────────────

    private static List<Stream> preferMp4(List<Stream> list) {
        List<Stream> mp4 = new ArrayList<Stream>();
        for (Stream s : list) {
            if (s.mime.toLowerCase(java.util.Locale.US).contains("mp4")) mp4.add(s);
        }
        return mp4.isEmpty() ? list : mp4;
    }

    private static final Comparator<Stream> BY_HEIGHT = new Comparator<Stream>() {
        @Override
        public int compare(Stream a, Stream b) {
            if (a.height != b.height) return b.height - a.height;
            return a.bitrate == b.bitrate ? 0 : (a.bitrate < b.bitrate ? 1 : -1);
        }
    };

    private static final Comparator<Stream> BY_BITRATE = new Comparator<Stream>() {
        @Override
        public int compare(Stream a, Stream b) {
            return a.bitrate == b.bitrate ? 0 : (a.bitrate < b.bitrate ? 1 : -1);
        }
    };

    /**
     * Какой поток отдать плееру.
     *
     * Качество «auto» — лучшее не выше 720p; при экономии трафика — самое
     * лёгкое; конкретное «720p» — оно или ближайшее ниже; «только звук» —
     * лучший по битрейту аудиопоток. MP4 предпочитается WebM. Если
     * прогрессивных потоков нет, а плеер понимает HLS — отдаём манифест.
     */
    public static Stream pickStream(Video info, boolean audioOnly, String quality, boolean saveData, boolean hlsAllowed) {
        if (info == null) return null;
        if (audioOnly) {
            List<Stream> a = preferMp4(new ArrayList<Stream>(info.audio));
            Collections.sort(a, BY_BITRATE);
            if (a.isEmpty()) return null;
            Stream s = a.get(0);
            return new Stream(s.url, s.mime, s.itag, s.height, s.label, s.bitrate, s.size, true, false);
        }
        List<Stream> v = preferMp4(new ArrayList<Stream>(info.video));
        Collections.sort(v, BY_HEIGHT);
        if (v.isEmpty()) {
            if (hlsAllowed && info.hls != null && !info.hls.isEmpty()) {
                return new Stream(info.hls, "application/vnd.apple.mpegurl", "", 0, "HLS", 0L, 0L, false, true);
            }
            return null;
        }
        int want = quality != null && !"auto".equals(quality) ? parseHeight(quality) : 0;
        if (want > 0) {
            for (Stream s : v) {
                if (s.height == want) return s;
            }
            List<Stream> lower = new ArrayList<Stream>();
            for (Stream s : v) {
                if (s.height <= want) lower.add(s);
            }
            v = lower;
        } else if (saveData) {
            Collections.reverse(v);
        } else {
            List<Stream> capped = new ArrayList<Stream>();
            for (Stream s : v) {
                if (s.height <= 720) capped.add(s);
            }
            if (!capped.isEmpty()) v = capped;
        }
        return v.isEmpty() ? null : v.get(0);
    }

    /** Что показывать в выборе качества: «Авто» + все доступные высоты. */
    public static List<String> qualityOptions(Video info) {
        List<Integer> heights = new ArrayList<Integer>();
        if (info != null) {
            for (Stream s : info.video) {
                if (s.height > 0 && !heights.contains(s.height)) heights.add(s.height);
            }
        }
        Collections.sort(heights, Collections.reverseOrder());
        List<String> out = new ArrayList<String>();
        out.add("auto");
        for (int h : heights) out.add(h + "p");
        return out;
    }

    // ─── Сеть: спросить инстансы, взять первый внятный ответ ───────────────

    /** Тело ответа или null, если инстанс не ответил. */
    public interface Fetcher {
        String get(String url, int timeoutMs) throws Exception;
    }

    /** Кандидат: вид клиента и база API. */
    public static final class Candidate {
        public final String kind;
        public final String base;

        public Candidate(String kind, String base) {
            this.kind = kind;
            this.base = base;
        }
    }

    /** Бюджеты опроса. */
    public static final class Opts {
        /** Сколько инстансов спрашиваем одновременно. */
        public int parallel = 3;
        /** Таймаут одного запроса. */
        public int timeoutMs = 8000;
        /** Общий бюджет на все попытки. */
        public int deadlineMs = 15000;
        /** Сколько источников нужно всего (по умолчанию 1 — только первый). */
        public int max = 1;
    }

    private interface Norm<T> {
        T apply(Json.Value data, String base);
    }

    private interface JobMaker<T> {
        Job<T> make(String kind, String base);
    }

    private static final class Job<T> {
        final String kind;
        final String base;
        final String url;
        final Norm<T> norm;

        Job(String kind, String base, String url, Norm<T> norm) {
            this.kind = kind;
            this.base = base;
            this.url = url;
            this.norm = norm;
        }
    }

    private static final class Found<T> {
        final T value;
        final Source source;

        Found(T value, Source source) {
            this.value = value;
            this.source = source;
        }
    }

    private static final class Slot<T> {
        volatile Found<T> found;
    }

    /** Первый ответивший источник, запасные из той же партии и остальные партии. */
    public static final class Hit<T> {
        public final T value;
        public final Source source;
        public final List<T> alts;
        /** Остальные инстансы, которые ещё отвечают; null — их нет. */
        public final Tasks.Pending<List<T>> more;

        Hit(T value, Source source, List<T> alts, Tasks.Pending<List<T>> more) {
            this.value = value;
            this.source = source;
            this.alts = alts;
            this.more = more;
        }
    }

    /** Инфо о видео: первый источник, запасные и обещание остальных. */
    public static final class VideoResult {
        public final Video info;
        public final List<Video> alts;
        public final Tasks.Pending<List<Video>> more;

        VideoResult(Video info, List<Video> alts, Tasks.Pending<List<Video>> more) {
            this.info = info;
            this.alts = alts;
            this.more = more;
        }
    }

    /** Результаты поиска и кто их отдал. */
    public static final class SearchResult {
        public final List<Item> items;
        public final Source source;

        SearchResult(List<Item> items, Source source) {
            this.items = items;
            this.source = source;
        }
    }

    /** Сколько после первого ответа ждём остальных из партии (запасные источники). */
    private static final long GRACE_MS = 1500L;

    private static long elapsedMs(long startedNs) {
        return (System.nanoTime() - startedNs) / 1_000_000L;
    }

    private static <T> Found<T> probe(Job<T> job, Fetcher fetcher, int timeoutMs) {
        long started = System.nanoTime();
        String body;
        try {
            body = fetcher.get(job.url, timeoutMs);
        } catch (Exception e) {
            return null;
        }
        if (body == null) return null;
        Json.Value data = Json.parseOrNull(body);
        if (data == null) return null;
        T value;
        try {
            value = job.norm.apply(data, job.base);
        } catch (Exception e) {
            return null;
        }
        if (value == null) return null;
        return new Found<T>(value, new Source(job.kind, job.base, elapsedMs(started)));
    }

    /** Первый ответивший источник в партии (гонка). */
    private static final class First<T> {
        volatile Found<T> found;
    }

    /**
     * Запустить партию опросов. С first != null — гонка: ждём первого
     * ответившего, потом недолго (graceMs) остальных из партии, чтобы были
     * запасные источники. Возвращает ответивших: победитель первым, дальше —
     * остальные в порядке кандидатов.
     */
    private static <T> List<Found<T>> runBatch(List<Job<T>> batch, final Fetcher fetcher, Tasks.Pool pool,
                                               final int timeoutMs, long waitMs, long graceMs, final First<T> first) {
        final int size = batch.size();
        final Tasks.Latch latch = new Tasks.Latch(size);
        final List<Slot<T>> slots = new ArrayList<Slot<T>>(size);
        for (int i = 0; i < size; i++) slots.add(new Slot<T>());
        for (int i = 0; i < size; i++) {
            final int index = i;
            final Job<T> job = batch.get(i);
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    Found<T> f = probe(job, fetcher, timeoutMs);
                    slots.get(index).found = f;
                    if (f != null && first != null && first.found == null) first.found = f;
                    latch.done();
                }
            });
        }
        long end = System.nanoTime() + Math.max(0L, waitMs) * 1_000_000L;
        if (first != null) {
            while (first.found == null && !latch.isDone() && System.nanoTime() < end) Tasks.pause(10L);
            end = Math.min(end, System.nanoTime() + Math.max(0L, graceMs) * 1_000_000L);
        }
        while (!latch.isDone() && System.nanoTime() < end) Tasks.pause(10L);
        List<Found<T>> hits = new ArrayList<Found<T>>();
        Found<T> winner = first != null ? first.found : null;
        if (winner != null) hits.add(winner);
        for (Slot<T> s : slots) {
            if (s.found != null && s.found != winner) hits.add(s.found);
        }
        return hits;
    }

    private static <T> Tasks.Pending<List<T>> rest(final List<Job<T>> jobs, final int from, final int need,
                                                    final Fetcher fetcher, final Tasks.Pool pool, final Opts o,
                                                    final long startedNs) {
        final Tasks.Pending<List<T>> pending = new Tasks.Pending<List<T>>();
        pool.execute(new Runnable() {
            @Override
            public void run() {
                List<T> out = new ArrayList<T>();
                int parallel = Math.max(1, o.parallel);
                for (int i = from; i < jobs.size() && out.size() < need; i += parallel) {
                    long left = o.deadlineMs - elapsedMs(startedNs);
                    if (left <= 0L) break;
                    List<Job<T>> batch = jobs.subList(i, Math.min(i + parallel, jobs.size()));
                    for (Found<T> f : runBatch(batch, fetcher, pool, (int) Math.min((long) o.timeoutMs, Math.max(left, 500L)),
                            left + 500L, 0L, null)) {
                        if (out.size() < need) {
                            attach(f);
                            out.add(f.value);
                        }
                    }
                }
                pending.set(out);
            }
        });
        return pending;
    }

    private static <T> void attach(Found<T> f) {
        if (f.value instanceof Sourced) ((Sourced) f.value).setSource(f.source);
    }

    /**
     * Опрос инстансов партиями. Возвращает первый ответивший источник, а с ним —
     * остальные ответившие из той же партии (alts) и обещание с остальными
     * партиями (more): если первый источник не заиграет, плееру есть на что
     * переключиться, не повторяя запросы.
     */
    private static <T> Hit<T> fetchFirst(List<Candidate> candidates, JobMaker<T> maker, Fetcher fetcher,
                                         Tasks.Pool pool, Opts o) {
        List<Job<T>> jobs = new ArrayList<Job<T>>();
        for (Candidate c : candidates) {
            if (c == null) continue;
            if (!KIND_INVIDIOUS.equals(c.kind) && !KIND_PIPED.equals(c.kind)) continue;
            String base = Urls.apiBase(c.base);
            if (base.isEmpty()) continue;
            Job<T> job = maker.make(c.kind, base);
            if (job != null && job.url != null && !job.url.isEmpty()) jobs.add(job);
        }
        int parallel = Math.max(1, o.parallel);
        int max = Math.max(1, o.max);
        long started = System.nanoTime();
        for (int i = 0; i < jobs.size(); i += parallel) {
            long left = o.deadlineMs - elapsedMs(started);
            if (left <= 0L) break;
            List<Job<T>> batch = jobs.subList(i, Math.min(i + parallel, jobs.size()));
            final First<T> first = new First<T>();
            List<Found<T>> hits = runBatch(batch, fetcher, pool, (int) Math.min((long) o.timeoutMs, Math.max(left, 500L)),
                    left + 500L, max > 1 ? GRACE_MS : 0L, first);
            if (hits.isEmpty()) continue;
            for (Found<T> f : hits) attach(f);
            List<T> alts = new ArrayList<T>();
            for (int k = 1; k < hits.size() && alts.size() < max - 1; k++) {
                alts.add(hits.get(k).value);
            }
            int need = max - 1 - alts.size();
            Tasks.Pending<List<T>> more = need > 0 && i + parallel < jobs.size()
                    ? rest(jobs, i + parallel, need, fetcher, pool, o, started) : null;
            return new Hit<T>(hits.get(0).value, hits.get(0).source, alts, more);
        }
        return null;
    }

    /** Инфо о видео или null, если никто не отдал потоки. */
    public static VideoResult fetchVideo(List<Candidate> candidates, final String id, Fetcher fetcher,
                                         Tasks.Pool pool, Opts opts) {
        if (!isVideoId(id)) return null;
        Opts o = opts != null ? opts : new Opts();
        Hit<Video> hit = fetchFirst(candidates, new JobMaker<Video>() {
            @Override
            public Job<Video> make(final String kind, String base) {
                String url = KIND_INVIDIOUS.equals(kind) ? invidiousVideoUrl(base, id) : pipedVideoUrl(base, id);
                return new Job<Video>(kind, base, url, new Norm<Video>() {
                    @Override
                    public Video apply(Json.Value data, String b) {
                        return KIND_INVIDIOUS.equals(kind) ? normInvidiousVideo(data, id) : normPipedVideo(data, id);
                    }
                });
            }
        }, fetcher, pool, o);
        if (hit == null) return null;
        return new VideoResult(hit.value, hit.alts, hit.more);
    }

    /** Поиск или null, если никто не ответил. */
    public static SearchResult fetchSearch(List<Candidate> candidates, final String query, Fetcher fetcher,
                                           Tasks.Pool pool, Opts opts) {
        final String q = query == null ? "" : query.trim();
        if (q.isEmpty()) return null;
        Opts o = opts != null ? opts : new Opts();
        Hit<List<Item>> hit = fetchFirst(candidates, new JobMaker<List<Item>>() {
            @Override
            public Job<List<Item>> make(final String kind, String base) {
                String url = KIND_INVIDIOUS.equals(kind) ? invidiousSearchUrl(base, q) : pipedSearchUrl(base, q);
                return new Job<List<Item>>(kind, base, url, new Norm<List<Item>>() {
                    @Override
                    public List<Item> apply(Json.Value data, String b) {
                        return KIND_INVIDIOUS.equals(kind) ? normInvidiousSearch(data) : normPipedSearch(data);
                    }
                });
            }
        }, fetcher, pool, o);
        if (hit == null) return null;
        return new SearchResult(hit.value, hit.source);
    }
}
