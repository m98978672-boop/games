package com.antiblock.app.logic;

import com.antiblock.app.model.LinkTarget;
import com.antiblock.app.model.Method;
import com.antiblock.app.util.Urls;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * «Открой любую ссылку»: разобрать адрес, который не открывается, и собрать
 * способы добраться именно до него — приложение, официальный сайт,
 * альтернативный клиент, ретранслятор.
 *
 * Чистая логика без Android и без сети (нативный порт opener.js страницы):
 * проверяется обычными JUnit-тестами.
 */
public final class LinkLogic {

    private LinkLogic() { }

    private static final Pattern URL_IN_TEXT = Pattern.compile("https?://[^\\s<>\"'«»]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern TRAILING = Pattern.compile("[),.;!?\\]}]+$");
    private static final Pattern YT_ID = Pattern.compile("^[A-Za-z0-9_-]{6,20}$");
    private static final Pattern YT_LIST = Pattern.compile("^[A-Za-z0-9_-]{6,40}$");
    private static final Pattern YT_START = Pattern.compile("^\\d+s?$");
    private static final Pattern TG_START = Pattern.compile("^[\\w-]{1,64}$");
    private static final Pattern DIGITS = Pattern.compile("^\\d+$");
    private static final Pattern IG_CODE = Pattern.compile("^[A-Za-z0-9_-]{5,24}$");
    private static final Pattern TT_ID = Pattern.compile("^\\d{6,25}$");
    private static final Pattern X_TWEET = Pattern.compile("^\\d{5,25}$");
    private static final Pattern X_USER = Pattern.compile("^[A-Za-z0-9_]{1,20}$");

    private static final List<String> YT_HOSTS = Arrays.asList("youtube.com", "youtu.be", "youtube-nocookie.com", "music.youtube.com");
    private static final List<String> YT_VIDEO_PATHS = Arrays.asList("shorts", "embed", "live", "v", "e");
    private static final List<String> TG_HOSTS = Arrays.asList("t.me", "telegram.me", "telegram.dog");
    private static final List<String> TG_RESERVED = Arrays.asList("iv", "boost", "nft", "contact", "share", "login", "dl",
            "bg", "setlanguage", "confirmphone", "nogroups", "post", "hashtag", "search", "c", "s", "joinchat",
            "addstickers", "addemoji", "proxy", "socks");
    private static final List<String> IG_HOSTS = Arrays.asList("instagram.com", "instagr.am");
    private static final List<String> IG_RESERVED = Arrays.asList("explore", "accounts", "direct", "stories", "p", "reel",
            "reels", "tv", "about", "legal", "developer", "graphql", "api", "static", "embed", "help", "web", "challenge");
    private static final List<String> TT_HOSTS = Arrays.asList("tiktok.com", "vm.tiktok.com", "vt.tiktok.com");
    private static final List<String> X_HOSTS = Arrays.asList("x.com", "twitter.com");
    private static final List<String> X_RESERVED = Arrays.asList("i", "home", "explore", "search", "notifications",
            "messages", "settings", "login", "logout", "signup", "tos", "privacy", "intent", "share", "hashtag",
            "compose", "jobs", "grok");
    private static final List<String> DISCORD_HOSTS = Arrays.asList("discord.com", "discord.gg", "discordapp.com",
            "canary.discord.com", "ptb.discord.com");

    private static final String TG_NOTE = "Если приложение не подключается — сначала тапни автопрокси в карточке "
            + "Telegram: он добавится в приложение, и ссылка откроется.";
    private static final String IG_NOTE = "Вьюеры показывают только открытые аккаунты; вход, лайки и закрытые "
            + "профили недоступны нигде.";
    private static final String TT_NOTE = "Вьюеры и загрузчики показывают только открытые видео; вход, лайки и "
            + "подписки через них недоступны.";
    private static final String X_NOTE = "Альтернативных клиентов X сейчас нет: проект Nitter закрыт по требованию "
            + "X Corp (осень 2026), старые зеркала не отвечают. Остаются официальный сайт, приложение и ретранслятор.";
    private static final String DC_NOTE = "Discord — тяжёлое веб-приложение: через ретранслятор может открыться "
            + "только оболочка. Надёжнее приложение или VPN.";
    private static final String OTHER_NOTE = "Для этого сайта запасных клиентов нет: только прямой вход и ретранслятор.";
    private static final String RELAY_LABEL = "Ретранслятор (Supabase) — крайний случай";
    private static final String APP_LABEL = "Открыть в приложении Telegram";

    /** Что известно об окружении: живые инстансы и ретранслятор. */
    public static final class Env {
        public List<String> invidious = new ArrayList<String>();
        public List<String> piped = new ArrayList<String>();
        public boolean relayEnabled;
        public String relayBase = "";
        public String relayKey = "";

        public String relayWrap(String target) {
            return relayBase + "?key=" + Urls.encodeComponent(relayKey) + "&url=" + Urls.encodeComponent(target);
        }
    }

    /** Способы для ссылки и схемы запуска приложения. */
    public static final class Built {
        public final List<Method> methods = new ArrayList<Method>();
        public final List<String> android = new ArrayList<String>();
        public final List<String> ios = new ArrayList<String>();
        public final List<String> any = new ArrayList<String>();
        /** Схемы для текущей платформы (заполняет build). */
        public final List<String> schemes = new ArrayList<String>();
        public String note = "";
    }

    // ─── Мелкие помощники ──────────────────────────────────────────────────

    /** Короткие ссылки и текст из «Поделиться» часто приходят с мусором вокруг адреса. */
    public static String extractUrl(String text) {
        if (text == null) return "";
        java.util.regex.Matcher m = URL_IN_TEXT.matcher(text);
        if (!m.find()) return "";
        return TRAILING.matcher(m.group()).replaceFirst("");
    }

    private static boolean in(List<String> list, String value) {
        return list.contains(value);
    }

    private static String seg(List<String> segs, int index) {
        return index >= 0 && index < segs.size() ? segs.get(index) : "";
    }

    private static String query(Urls.Parsed u, String name) {
        String v = Urls.query(u.query).get(name);
        return v == null ? "" : v;
    }

    private static void add(Built out, String id, String label, String url) {
        out.methods.add(new Method(id, label, url));
    }

    private static void addApp(Built out, String id, String label, String url) {
        out.methods.add(new Method(id, label, url, true, null));
    }

    private static void addRelay(Built out, Env env, String target) {
        if (env.relayEnabled) {
            out.methods.add(new Method("relay", RELAY_LABEL, env.relayWrap(target), false, env.relayBase));
        }
    }

    private static void addAlts(Built out, Env env, String suffix) {
        for (int i = 0; i < Math.min(4, env.invidious.size()); i++) {
            String inst = env.invidious.get(i);
            add(out, "inv-" + i, "Альтернативный клиент Invidious: " + Urls.hostOf(inst), Urls.join(inst, suffix));
        }
        for (int i = 0; i < Math.min(4, env.piped.size()); i++) {
            String inst = env.piped.get(i);
            add(out, "piped-" + i, "Альтернативный клиент Piped: " + Urls.hostOf(inst), Urls.join(inst, suffix));
        }
    }

    // ─── Разбор адреса ─────────────────────────────────────────────────────

    public static LinkTarget parse(String input) {
        LinkTarget base = new LinkTarget();
        String raw = extractUrl(input);
        if (raw.isEmpty()) {
            base.err = "Не нашёл ссылку. Вставь адрес, который начинается с https://";
            return base;
        }
        Urls.Parsed u = Urls.parse(raw);
        if (u == null) {
            base.err = "Это не похоже на веб-адрес";
            return base;
        }
        base.ok = true;
        base.url = u.url;
        base.host = u.host;
        base.label = u.host;
        String bare = u.host.replaceFirst("^(www|m|mobile)\\.", "");
        List<String> segs = u.segments;
        if (in(YT_HOSTS, bare)) return parseYouTube(u, segs, base);
        if (in(TG_HOSTS, bare)) return parseTelegram(u, segs, base);
        if (in(IG_HOSTS, bare)) return parseInstagram(u, segs, base);
        if (in(TT_HOSTS, bare)) return parseTikTok(u, segs, base);
        if (in(X_HOSTS, bare)) return parseX(u, segs, base);
        if (in(DISCORD_HOSTS, u.host)) return parseDiscord(u, segs, base);
        return base;
    }

    private static LinkTarget parseYouTube(Urls.Parsed u, List<String> segs, LinkTarget base) {
        base.kind = "youtube";
        base.svcId = "youtube";
        String videoId = "";
        if ("youtu.be".equals(u.host)) {
            videoId = seg(segs, 0);
        } else if ("watch".equals(seg(segs, 0))) {
            videoId = query(u, "v");
        } else if (in(YT_VIDEO_PATHS, seg(segs, 0))) {
            videoId = seg(segs, 1);
        }
        String listId = query(u, "list");
        String start = query(u, "t");
        if (!videoId.isEmpty() && YT_ID.matcher(videoId).matches()) {
            base.parts.put("videoId", videoId);
            base.parts.put("listId", listId);
            base.parts.put("start", start);
            base.label = "YouTube · видео " + videoId;
            return base;
        }
        if (!listId.isEmpty() && YT_LIST.matcher(listId).matches()) {
            base.parts.put("listId", listId);
            base.label = "YouTube · плейлист";
            return base;
        }
        String first = seg(segs, 0);
        if (!first.isEmpty() && first.charAt(0) == '@') {
            base.parts.put("handle", first);
            base.label = "YouTube · канал " + first;
            return base;
        }
        if ("channel".equals(first) && !seg(segs, 1).isEmpty()) {
            base.parts.put("channelId", seg(segs, 1));
            base.label = "YouTube · канал";
            return base;
        }
        if (("c".equals(first) || "user".equals(first)) && !seg(segs, 1).isEmpty()) {
            base.parts.put("channelName", seg(segs, 1));
            base.parts.put("channelKind", first);
            base.label = "YouTube · канал " + seg(segs, 1);
            return base;
        }
        base.parts.put("path", u.pathAndQuery());
        base.label = "YouTube · страница";
        return base;
    }

    private static LinkTarget parseTelegram(Urls.Parsed u, List<String> segs, LinkTarget base) {
        base.kind = "telegram";
        base.svcId = "telegram";
        List<String> s = new ArrayList<String>(segs);
        if (!s.isEmpty() && "s".equals(s.get(0))) s.remove(0); // публичный предпросмотр t.me/s/…
        String first = s.isEmpty() ? "" : s.get(0);
        if (first.isEmpty()) {
            base.parts.put("home", "1");
            base.label = "Telegram";
            return base;
        }
        if ("joinchat".equals(first) || first.charAt(0) == '+') {
            String hash = "joinchat".equals(first) ? seg(s, 1) : first.substring(1);
            base.parts.put("invite", hash);
            base.label = "Telegram · приглашение";
            return base;
        }
        if ("addstickers".equals(first) || "addemoji".equals(first)) {
            base.parts.put("sticker", seg(s, 1));
            if ("addemoji".equals(first)) base.parts.put("emoji", "1");
            base.label = "Telegram · набор стикеров";
            return base;
        }
        if ("proxy".equals(first) || "socks".equals(first)) {
            base.parts.put("proxyKind", first);
            base.parts.put("params", u.query == null ? "" : u.query);
            base.label = "Telegram · прокси";
            return base;
        }
        if ("c".equals(first) && !seg(s, 1).isEmpty()) {
            base.parts.put("privateId", seg(s, 1));
            base.parts.put("post", DIGITS.matcher(seg(s, 2)).matches() ? seg(s, 2) : "");
            base.label = "Telegram · приватный канал";
            return base;
        }
        if (in(TG_RESERVED, first)) {
            base.parts.put("path", u.pathAndQuery());
            base.label = "Telegram · страница";
            return base;
        }
        base.parts.put("slug", first);
        base.parts.put("post", DIGITS.matcher(seg(s, 1)).matches() ? seg(s, 1) : "");
        base.parts.put("start", query(u, "start"));
        base.label = "Telegram · " + (base.has("post") ? "пост " + base.part("post") : "канал @" + first);
        return base;
    }

    private static LinkTarget parseInstagram(Urls.Parsed u, List<String> segs, LinkTarget base) {
        base.kind = "instagram";
        base.svcId = "instagram";
        String user = "";
        String shortcode = "";
        boolean story = false;
        int iStory = segs.indexOf("stories");
        int iPost = -1;
        for (int i = 0; i < segs.size(); i++) {
            String x = segs.get(i);
            if ("p".equals(x) || "reel".equals(x) || "reels".equals(x) || "tv".equals(x)) {
                iPost = i;
                break;
            }
        }
        if (iStory == 0 && !seg(segs, 1).isEmpty()) {
            user = seg(segs, 1);
            story = true;
        } else if (iPost == 0 && IG_CODE.matcher(seg(segs, 1)).matches()) {
            shortcode = seg(segs, 1);
        } else if (iPost > 0 && IG_CODE.matcher(seg(segs, iPost + 1)).matches()) {
            user = seg(segs, 0);
            shortcode = seg(segs, iPost + 1);
        } else if (!seg(segs, 0).isEmpty() && !in(IG_RESERVED, seg(segs, 0)) && IG_CODE.matcher(seg(segs, 0)).matches()) {
            user = seg(segs, 0);
        }
        if (!shortcode.isEmpty()) {
            base.parts.put("shortcode", shortcode);
            base.parts.put("user", user);
            base.label = "Instagram · публикация";
        } else if (!user.isEmpty()) {
            base.parts.put("user", user);
            if (story) base.parts.put("story", "1");
            base.label = story ? "Instagram · сторис @" + user : "Instagram · профиль @" + user;
        } else {
            base.parts.put("path", u.pathAndQuery());
            base.label = "Instagram · страница";
        }
        return base;
    }

    private static LinkTarget parseTikTok(Urls.Parsed u, List<String> segs, LinkTarget base) {
        base.kind = "tiktok";
        base.svcId = "tiktok";
        if ("vm.tiktok.com".equals(u.host) || "vt.tiktok.com".equals(u.host)) {
            base.parts.put("short", "1");
            base.label = "TikTok · короткая ссылка";
            return base;
        }
        String user = "";
        String videoId = "";
        String first = seg(segs, 0);
        if (!first.isEmpty() && first.charAt(0) == '@') {
            user = first.substring(1);
            String second = seg(segs, 1);
            if (("video".equals(second) || "photo".equals(second)) && TT_ID.matcher(seg(segs, 2)).matches()) {
                videoId = seg(segs, 2);
            }
        } else if ("v".equals(first)) {
            String second = seg(segs, 1).replaceFirst("(?i)\\.html?$", "");
            if (TT_ID.matcher(second).matches()) videoId = second;
        }
        if (!videoId.isEmpty()) {
            base.parts.put("user", user);
            base.parts.put("videoId", videoId);
            base.label = "TikTok · видео " + videoId;
        } else if (!user.isEmpty()) {
            base.parts.put("user", user);
            base.label = "TikTok · профиль @" + user;
        } else {
            base.parts.put("path", u.pathAndQuery());
            base.label = "TikTok · страница";
        }
        return base;
    }

    private static LinkTarget parseX(Urls.Parsed u, List<String> segs, LinkTarget base) {
        base.kind = "x";
        base.svcId = "x";
        String user = "";
        String tweetId = "";
        int i = -1;
        for (int k = 0; k < segs.size(); k++) {
            String x = segs.get(k);
            if ("status".equals(x) || "statuses".equals(x)) {
                i = k;
                break;
            }
        }
        if (i >= 0 && X_TWEET.matcher(seg(segs, i + 1)).matches()) {
            tweetId = seg(segs, i + 1);
            if (i > 0 && !in(X_RESERVED, seg(segs, 0))) user = seg(segs, 0);
        } else if (!seg(segs, 0).isEmpty() && !in(X_RESERVED, seg(segs, 0)) && X_USER.matcher(seg(segs, 0)).matches()) {
            user = seg(segs, 0);
        }
        if (!tweetId.isEmpty()) {
            base.parts.put("user", user);
            base.parts.put("tweetId", tweetId);
            base.label = "X · пост " + tweetId;
        } else if (!user.isEmpty()) {
            base.parts.put("user", user);
            base.label = "X · профиль @" + user;
        } else {
            base.parts.put("path", u.pathAndQuery());
            base.label = "X · страница";
        }
        return base;
    }

    private static LinkTarget parseDiscord(Urls.Parsed u, List<String> segs, LinkTarget base) {
        base.kind = "discord";
        base.svcId = "discord";
        String invite = "";
        if ("discord.gg".equals(u.host) && !seg(segs, 0).isEmpty()) invite = seg(segs, 0);
        else if ("invite".equals(seg(segs, 0)) && !seg(segs, 1).isEmpty()) invite = seg(segs, 1);
        base.parts.put("path", u.pathAndQuery());
        base.parts.put("invite", invite);
        base.label = invite.isEmpty() ? "Discord · страница" : "Discord · приглашение";
        return base;
    }

    // ─── Способы для разобранного адреса ───────────────────────────────────

    public static Built methods(LinkTarget t, Env env) {
        Built out = new Built();
        if (t == null || !t.ok) return out;
        if ("youtube".equals(t.kind)) return youtube(t, env);
        if ("telegram".equals(t.kind)) return telegram(t, env);
        if ("instagram".equals(t.kind)) return instagram(t, env);
        if ("tiktok".equals(t.kind)) return tiktok(t, env);
        if ("x".equals(t.kind)) return x(t, env);
        if ("discord".equals(t.kind)) return discord(t, env);
        return other(t, env);
    }

    /**
     * Полная сборка для экрана: способы + схемы текущей платформы. Если
     * приложение есть, а отдельной кнопки «приложение» в списке нет — она
     * добавляется первой.
     */
    public static Built build(LinkTarget t, Env env, String platform) {
        Built built = methods(t, env);
        built.schemes.addAll(schemes(built, platform));
        boolean hasAppMethod = false;
        for (Method m : built.methods) {
            if ("app".equals(m.id) || m.id.endsWith("-app")) hasAppMethod = true;
        }
        if (!built.schemes.isEmpty() && !hasAppMethod) {
            built.methods.add(0, new Method("app", "Приложение (если установлено)", built.schemes.get(0), true, null));
        }
        return built;
    }

    /** Схемы приложений для платформы: свои, затем общие — без повторов. */
    public static List<String> schemes(Built built, String platform) {
        List<String> out = new ArrayList<String>();
        if ("android".equals(platform)) out.addAll(built.android);
        else if ("ios".equals(platform)) out.addAll(built.ios);
        for (String s : built.any) {
            if (!out.contains(s)) out.add(s);
        }
        return out;
    }

    private static Built youtube(LinkTarget t, Env env) {
        Built out = new Built();
        String start = t.part("start");
        String tq = !start.isEmpty() && YT_START.matcher(start).matches() ? "&t=" + Urls.encodeComponent(start) : "";
        if (t.has("videoId")) {
            String raw = t.part("videoId");
            String v = Urls.encodeComponent(raw);
            add(out, "yt-m", "Мобильный YouTube", "https://m.youtube.com/watch?v=" + v + tq);
            add(out, "yt-www", "YouTube (официальный сайт)", "https://www.youtube.com/watch?v=" + v + tq);
            add(out, "yt-nc", "Плеер YouTube без cookie (другой домен; скорость видео не чинит)",
                    "https://www.youtube-nocookie.com/embed/" + v);
            addAlts(out, env, "/watch?v=" + v + tq);
            addRelay(out, env, "https://www.youtube.com/watch?v=" + v);
            out.android.add("vnd.youtube:" + raw);
            out.ios.add("youtube://watch?v=" + v);
        } else if (t.has("listId")) {
            String l = Urls.encodeComponent(t.part("listId"));
            add(out, "yt-m", "Мобильный YouTube", "https://m.youtube.com/playlist?list=" + l);
            add(out, "yt-www", "YouTube (официальный сайт)", "https://www.youtube.com/playlist?list=" + l);
            addAlts(out, env, "/playlist?list=" + l);
            addRelay(out, env, "https://www.youtube.com/playlist?list=" + l);
        } else if (t.has("handle") || t.has("channelId") || t.has("channelName")) {
            String enc;
            if (t.has("handle")) {
                enc = "/" + Urls.segment(t.part("handle"));
            } else if (t.has("channelId")) {
                enc = "/channel/" + Urls.segment(t.part("channelId"));
            } else {
                enc = "/" + Urls.segment(t.part("channelKind")) + "/" + Urls.segment(t.part("channelName"));
            }
            add(out, "yt-m", "Мобильный YouTube", "https://m.youtube.com" + enc);
            add(out, "yt-www", "YouTube (официальный сайт)", "https://www.youtube.com" + enc);
            addAlts(out, env, enc);
            addRelay(out, env, "https://www.youtube.com" + enc);
        } else {
            String path = t.part("path");
            add(out, "yt-www", "YouTube (официальный сайт)", "https://www.youtube.com" + (path.isEmpty() ? "/" : path));
            addRelay(out, env, "https://www.youtube.com" + (path.isEmpty() ? "/" : path));
        }
        return out;
    }

    private static Built telegram(LinkTarget t, Env env) {
        Built out = new Built();
        if (t.has("proxyKind")) {
            String qs = t.part("params");
            String kind = t.part("proxyKind");
            String scheme = "tg://" + kind + "?" + qs;
            addApp(out, "tg-proxy-app", APP_LABEL, scheme);
            add(out, "tg-proxy-web", "Официальная страница прокси (t.me)", "https://t.me/" + kind + "?" + qs);
            out.android.add(scheme);
            out.ios.add(scheme);
            return out;
        }
        if (t.has("invite")) {
            String h = Urls.encodeComponent(t.part("invite"));
            String scheme = "tg://join?invite=" + h;
            addApp(out, "tg-invite-app", APP_LABEL, scheme);
            add(out, "tg-invite-web", "Страница приглашения (t.me)", "https://t.me/+" + h);
            addRelay(out, env, "https://t.me/+" + h);
            out.android.add(scheme);
            out.ios.add(scheme);
            out.note = TG_NOTE;
            return out;
        }
        if (t.has("sticker")) {
            String n = Urls.encodeComponent(t.part("sticker"));
            String kind = t.has("emoji") ? "addemoji" : "addstickers";
            String scheme = "tg://" + kind + "?set=" + n;
            addApp(out, "tg-sticker-app", APP_LABEL, scheme);
            add(out, "tg-sticker-web", "Страница набора (t.me)", "https://t.me/" + kind + "/" + n);
            out.android.add(scheme);
            out.ios.add(scheme);
            out.note = TG_NOTE;
            return out;
        }
        if (t.has("privateId")) {
            Map<String, String> params = new LinkedHashMap<String, String>();
            params.put("channel", t.part("privateId"));
            if (t.has("post")) params.put("post", t.part("post"));
            String scheme = "tg://privatepost?" + Urls.formEncode(params);
            addApp(out, "tg-private-app", APP_LABEL, scheme);
            add(out, "tg-private-web", "Страница поста (t.me)",
                    "https://t.me/c/" + Urls.encodeComponent(t.part("privateId")) + (t.has("post") ? "/" + t.part("post") : ""));
            out.android.add(scheme);
            out.ios.add(scheme);
            out.note = "Приватный канал виден только участникам — без приложения и входа постов не прочитать.";
            return out;
        }
        if (t.has("home") || t.parts.containsKey("path")) {
            add(out, "tg-web-k", "Telegram Web (версия K)", "https://web.telegram.org/k/");
            add(out, "tg-web-a", "Telegram Web (версия A)", "https://web.telegram.org/a/");
            return out;
        }
        String slug = Urls.encodeComponent(t.part("slug"));
        String tail = t.has("post") ? "/" + t.part("post") : "";
        Map<String, String> resolve = new LinkedHashMap<String, String>();
        resolve.put("domain", t.part("slug"));
        if (t.has("post")) resolve.put("post", t.part("post"));
        String start = t.part("start");
        if (!start.isEmpty() && TG_START.matcher(start).matches()) resolve.put("start", start);
        String scheme = "tg://resolve?" + Urls.formEncode(resolve);
        addApp(out, "tg-post-app", APP_LABEL, scheme);
        add(out, "tg-post-preview", "Предпросмотр без входа (t.me/s)", "https://t.me/s/" + slug + tail);
        add(out, "tg-post-page", "Официальная страница (t.me)", "https://t.me/" + slug + tail);
        add(out, "tg-post-k", "Telegram Web K (нужен вход)", "https://web.telegram.org/k/#@" + slug + tail);
        addRelay(out, env, "https://t.me/s/" + slug + tail);
        out.android.add(scheme);
        out.ios.add(scheme);
        out.any.add("tg://");
        out.note = TG_NOTE;
        return out;
    }

    private static Built instagram(LinkTarget t, Env env) {
        Built out = new Built();
        out.note = IG_NOTE;
        String official = "https://www.instagram.com/";
        if (t.has("shortcode")) {
            String code = Urls.encodeComponent(t.part("shortcode"));
            official = "https://www.instagram.com/p/" + code + "/";
            add(out, "ig-com", "Instagram (официальный сайт)", official);
            add(out, "ig-imginn", "Imginn — публикация без входа", "https://imginn.com/p/" + code + "/");
        } else if (t.has("user")) {
            String n = Urls.encodeComponent(t.part("user"));
            boolean story = t.has("story");
            official = story ? "https://www.instagram.com/stories/" + n + "/" : "https://www.instagram.com/" + n + "/";
            add(out, "ig-com", "Instagram (официальный сайт)", official);
            if (story) {
                add(out, "ig-imginn", "Imginn — сторис без входа", "https://imginn.com/stories/" + n + "/");
            } else {
                add(out, "ig-imginn", "Imginn — профиль и сторис без входа", "https://imginn.com/" + n + "/");
                add(out, "ig-dumpor", "Dumpor — профиль без входа", "https://dumpor.io/v/" + n + "/");
            }
            String scheme = "instagram://user?username=" + n;
            out.android.add(scheme);
            out.ios.add(scheme);
        } else {
            String path = t.part("path");
            official = "https://www.instagram.com" + (path.isEmpty() ? "/" : path);
            add(out, "ig-com", "Instagram (официальный сайт)", official);
        }
        addRelay(out, env, official);
        return out;
    }

    private static Built tiktok(LinkTarget t, Env env) {
        Built out = new Built();
        out.note = TT_NOTE;
        String official = "https://www.tiktok.com/";
        if (t.has("short")) {
            add(out, "tt-short", "Короткая ссылка TikTok (как есть)", t.url);
            addRelay(out, env, t.url);
            out.note = "Короткую ссылку нельзя разобрать без доступа к TikTok. Открой её в приложении или "
                    + "вставь полную ссылку вида tiktok.com/@user/video/…";
            return out;
        }
        if (t.has("videoId")) {
            String id = Urls.encodeComponent(t.part("videoId"));
            String user = t.part("user");
            official = "https://www.tiktok.com/@" + Urls.encodeComponent(user.isEmpty() ? "_" : user) + "/video/" + id;
            add(out, "tt-com", "TikTok (официальный сайт)", official);
            add(out, "tt-tikwm", "TikWM — видео и скачивание без водяного знака", "https://www.tikwm.com/video/" + id + ".html");
            out.android.add("snssdk1233://aweme/detail/" + id);
        } else if (t.has("user")) {
            String n = Urls.encodeComponent(t.part("user"));
            official = "https://www.tiktok.com/@" + n;
            add(out, "tt-com", "TikTok (официальный сайт)", official);
            add(out, "tt-urlebird", "Urlebird — профиль без входа", "https://urlebird.com/user/" + n + "/");
        } else {
            String path = t.part("path");
            official = "https://www.tiktok.com" + (path.isEmpty() ? "/" : path);
            add(out, "tt-com", "TikTok (официальный сайт)", official);
        }
        addRelay(out, env, official);
        return out;
    }

    private static Built x(LinkTarget t, Env env) {
        Built out = new Built();
        out.note = X_NOTE;
        String official = "https://x.com/";
        if (t.has("tweetId")) {
            String tail = t.has("user") ? Urls.encodeComponent(t.part("user")) + "/status/" : "i/status/";
            official = "https://x.com/" + tail + Urls.encodeComponent(t.part("tweetId"));
            add(out, "x-com", "X (официальный сайт)", official);
            String scheme = "twitter://status?id=" + Urls.encodeComponent(t.part("tweetId"));
            out.android.add(scheme);
            out.ios.add(scheme);
        } else if (t.has("user")) {
            official = "https://x.com/" + Urls.encodeComponent(t.part("user"));
            add(out, "x-com", "X (официальный сайт)", official);
        } else {
            String path = t.part("path");
            official = "https://x.com" + (path.isEmpty() ? "/" : path);
            add(out, "x-com", "X (официальный сайт)", official);
        }
        addRelay(out, env, official);
        return out;
    }

    private static Built discord(LinkTarget t, Env env) {
        Built out = new Built();
        out.note = DC_NOTE;
        if (t.has("invite")) {
            String c = Urls.encodeComponent(t.part("invite"));
            add(out, "dc-invite", "Приглашение (discord.gg)", "https://discord.gg/" + c);
            add(out, "dc-invite-com", "Приглашение (discord.com)", "https://discord.com/invite/" + c);
        } else {
            String path = t.part("path");
            if (path.isEmpty()) path = "/";
            add(out, "dc-com", "Discord (официальный сайт)", "https://discord.com" + path);
            add(out, "dc-canary", "Discord canary (другой домен)", "https://canary.discord.com" + path);
            add(out, "dc-ptb", "Discord PTB (другой домен)", "https://ptb.discord.com" + path);
        }
        addRelay(out, env, t.url);
        out.android.add("discord://");
        out.ios.add("discord://");
        out.any.add("discord://");
        return out;
    }

    /** Популярные сайты, у которых есть приложение: имя и схема запуска. */
    private static final String[] OTHER_NAMES = { "Twitch", "Facebook" };
    private static final String[][] OTHER_HOSTS = { { "twitch.tv" }, { "facebook.com", "fb.com", "fb.me" } };
    private static final String[] OTHER_SCHEMES = { "twitch://", "fb://" };

    /** Номер сайта с приложением или -1. */
    private static int otherApp(String host) {
        String h = host == null ? "" : host.toLowerCase(java.util.Locale.US);
        for (int i = 0; i < OTHER_NAMES.length; i++) {
            for (String d : OTHER_HOSTS[i]) {
                if (h.equals(d) || h.endsWith("." + d)) return i;
            }
        }
        return -1;
    }

    private static Built other(LinkTarget t, Env env) {
        Built out = new Built();
        out.note = OTHER_NOTE;
        int app = otherApp(t.host);
        if (app >= 0) {
            String scheme = OTHER_SCHEMES[app];
            addApp(out, "app", "Приложение " + OTHER_NAMES[app] + " (если установлено; откроет ленту)", scheme);
            out.android.add(scheme);
            out.ios.add(scheme);
        }
        add(out, "direct", "Открыть напрямую", t.url);
        Urls.Parsed u = Urls.parse(t.url);
        if (u != null && (!"/".equals(u.path) || (u.query != null && !u.query.isEmpty()))) {
            add(out, "home", "Главная страница сайта", u.origin + "/");
        }
        addRelay(out, env, t.url);
        return out;
    }
}
