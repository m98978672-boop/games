package com.antiblock.app;

import com.antiblock.app.logic.Catalog;
import com.antiblock.app.logic.DiagLogic;
import com.antiblock.app.logic.Fastest;
import com.antiblock.app.logic.InstanceLogic;
import com.antiblock.app.logic.LinkLogic;
import com.antiblock.app.logic.MethodLogic;
import com.antiblock.app.logic.OpenLogic;
import com.antiblock.app.logic.PlayerLogic;
import com.antiblock.app.logic.ProbeCache;
import com.antiblock.app.logic.SubsLogic;
import com.antiblock.app.logic.Tasks;
import com.antiblock.app.logic.Texts;
import com.antiblock.app.logic.VlessLogic;
import com.antiblock.app.logic.VpnLogic;
import com.antiblock.app.logic.WhiteListLogic;
import com.antiblock.app.model.LinkTarget;
import com.antiblock.app.model.Method;
import com.antiblock.app.model.Service;
import com.antiblock.app.util.Json;
import com.antiblock.app.util.Qr;
import com.antiblock.app.util.Urls;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Проверка чистой логики приложения — без Android и без сети.
 *
 * Один и тот же класс запускается двумя способами: JUnit-тестом в CI
 * (LogicSelfCheckTest) и вручную через main. Любая ошибка — AssertionError
 * с описанием, что ожидали и что получили.
 */
public final class LogicSelfCheck {

    private LogicSelfCheck() { }

    private static int checks;

    private static void eq(String what, Object expected, Object actual) {
        checks++;
        boolean same = expected == null ? actual == null : expected.equals(actual);
        if (!same) fail(what + ": ожидали «" + expected + "», получили «" + actual + "»");
    }

    private static void ok(String what, boolean cond) {
        checks++;
        if (!cond) fail(what);
    }

    private static void near(String what, double expected, double actual) {
        checks++;
        if (Math.abs(expected - actual) > 1e-9) {
            fail(what + ": ожидали " + expected + ", получили " + actual);
        }
    }

    /** Сообщение печатается до исключения: так его видно в любом окружении. */
    private static void fail(String message) {
        System.out.println("FAIL: " + message);
        throw new AssertionError(message);
    }

    public static void run() {
        json();
        urls();
        linkLogic();
        openLogic();
        playerLogic();
        methodLogic();
        instanceLogic();
        diagLogic();
        subsLogic();
        vpnLogic();
        texts();
        catalog();
        qr();
        vless();
        whiteList();
    }

    // ─── JSON ──────────────────────────────────────────────────────────────

    static void json() {
        Json.Value v = Json.parseOrNull("{\"a\":[1,\"x\",true,null],\"b\":{\"c\":-2.5e1},\"s\":\"\\u041f\\u0440\"}");
        ok("json: разобрали объект", v != null && v.isObject());
        eq("json: строка в массиве", "x", v.get("a").at(1).asString(""));
        eq("json: число в массиве", 1.0, Double.valueOf(v.get("a").at(0).asNumber(0)));
        ok("json: булево", v.get("a").at(2).asBoolean(false));
        ok("json: null", v.get("a").at(3).isNull());
        near("json: экспонента", -25.0, v.get("b").get("c").asNumber(0));
        eq("json: \\u-экранирование", "Пр", v.get("s").asString(""));
        eq("json: ключи", Arrays.asList("a", "b", "s"), v.keys());
        eq("json: выход за границу", null, v.get("a").at(9));
        eq("json: поля нет", null, v.get("nope"));

        Json.Value built = Json.object().put("k", "v").put("n", 1.5).put("b", true).put("z", Json.NULL_VALUE);
        built.put("arr", Json.array().add("x").add(Json.of(2.0)));
        Json.Value back = Json.parseOrNull(Json.stringify(built));
        ok("json: stringify → parse", back != null);
        eq("json: строка после сборки", "v", back.get("k").asString(""));
        near("json: число после сборки", 1.5, back.get("n").asNumber(0));
        ok("json: булево после сборки", back.get("b").asBoolean(false));
        ok("json: null после сборки", back.get("z").isNull());
        eq("json: массив после сборки", 2.0, Double.valueOf(back.get("arr").at(1).asNumber(0)));

        eq("json: мусор", null, Json.parseOrNull("{\"a\":"));
        eq("json: пусто", null, Json.parseOrNull(""));
        eq("json: не JSON", null, Json.parseOrNull("not json"));
        eq("json: обрезанный массив", null, Json.parseOrNull("[1,2"));
        eq("json: кавычка в строке", "a\"b\n", Json.parseOrNull("\"a\\\"b\\n\"").asString(""));
        eq("json: текст после значения", null, Json.parseOrNull("1 2"));
    }

    // ─── Адреса ────────────────────────────────────────────────────────────

    static void urls() {
        Urls.Parsed u = Urls.parse("https://YouTube.com/watch?v=abc&t=10s#f");
        ok("urls: разобрали", u != null);
        eq("urls: хост", "youtube.com", u.host);
        eq("urls: путь", "/watch", u.path);
        eq("urls: запрос", "v=abc&t=10s", u.query);
        eq("urls: якорь", "f", u.fragment);
        eq("urls: сегменты", Arrays.asList("watch"), u.segments);
        eq("urls: параметр", "abc", Urls.query(u.query).get("v"));
        eq("urls: параметра нет", null, Urls.query(u.query).get("x"));
        eq("urls: путь с запросом", "/watch?v=abc&t=10s", u.pathAndQuery());

        Urls.Parsed p = Urls.parse("https://do.piped.video/?instance=https%3A%2F%2Fapi.x");
        eq("urls: нестандартный порт", "x.com:8443", Urls.parse("https://x.com:8443/a").hostPort);
        eq("urls: стандартный порт", "x.com", Urls.parse("https://x.com:443/a").hostPort);
        eq("urls: пустой путь", "/", p.path);
        eq("urls: apiBase", "https://do.piped.video", Urls.apiBase("https://do.piped.video/"));
        eq("urls: apiBase с http", "", Urls.apiBase("http://do.piped.video/"));
        eq("urls: join с параметрами базы", "https://do.piped.video/watch?v=1&instance=https%3A%2F%2Fapi.x",
                Urls.join("https://do.piped.video/?instance=https%3A%2F%2Fapi.x", "/watch?v=1"));
        eq("urls: join без параметров", "https://a.b/c/watch?v=1", Urls.join("https://a.b/c/", "/watch?v=1"));

        eq("urls: httpsOnly http", "", Urls.httpsOnly("http://x"));
        eq("urls: httpsOnly javascript", "", Urls.httpsOnly("javascript:alert(1)"));
        eq("urls: httpsOnly ok", "https://x/y", Urls.httpsOnly(" https://x/y "));
        eq("urls: не адрес", null, Urls.parse("not a url"));
        eq("urls: чужая схема", null, Urls.parse("ftp://x/y"));
        eq("urls: без хоста", null, Urls.parse("https:///x"));

        eq("urls: encodeComponent", "a%20b%2F%C3%BC%40", Urls.encodeComponent("a b/ü@"));
        eq("urls: segment не трогает @", "@han", Urls.segment("@han"));
        eq("urls: formEscape", "a+b%2Fc", Urls.formEscape("a b/c"));
        eq("urls: formEncode", "server=1.2.3.4&port=443",
                Urls.formEncode(Urls.params("server", "1.2.3.4", "port", "443")));
        eq("urls: decodeQuery", "a b c", Urls.decodeQuery("a+b%20c"));
        eq("urls: decodeComponent", "a+b c", Urls.decodeComponent("a+b%20c"));
        eq("urls: decode кириллицы", "Привет", Urls.decodeComponent("%D0%9F%D1%80%D0%B8%D0%B2%D0%B5%D1%82"));
        eq("urls: битый процент", "100%", Urls.decodeComponent("100%"));
        eq("urls: hostOf", "x.com:8443", Urls.hostOf("https://x.com:8443/a"));
        eq("urls: hostOf без схемы", "x.com", Urls.hostOf("x.com/a"));
        eq("urls: addParam", "https://a?x=1&y=2", Urls.addParam("https://a?x=1", "y", "2"));
    }

    // ─── Разбор ссылок ─────────────────────────────────────────────────────

    private static LinkLogic.Env env() {
        LinkLogic.Env env = new LinkLogic.Env();
        env.invidious = Arrays.asList("https://inv.one");
        env.piped = Arrays.asList("https://piped.one/?instance=https%3A%2F%2Fapi.one");
        env.relayEnabled = true;
        env.relayBase = "https://relay.example/functions/v1/antiblock-relay";
        env.relayKey = "k";
        return env;
    }

    static void linkLogic() {
        LinkTarget t = LinkLogic.parse("https://youtu.be/dQw4w9WgXcQ");
        eq("link: youtu.be", "youtube", t.kind);
        eq("link: videoId", "dQw4w9WgXcQ", t.part("videoId"));

        t = LinkLogic.parse("смотри https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s.");
        eq("link: ссылка в тексте", "dQw4w9WgXcQ", t.part("videoId"));
        eq("link: старт", "30s", t.part("start"));

        t = LinkLogic.parse("https://youtube.com/shorts/dQw4w9WgXcQ");
        eq("link: shorts", "dQw4w9WgXcQ", t.part("videoId"));
        t = LinkLogic.parse("https://m.youtube.com/playlist?list=PL1234567890");
        eq("link: плейлист", "PL1234567890", t.part("listId"));
        eq("link: плейлист без видео", "", t.part("videoId"));
        t = LinkLogic.parse("https://www.youtube.com/@channelname");
        eq("link: канал", "@channelname", t.part("handle"));

        t = LinkLogic.parse("https://t.me/durov/123");
        eq("link: telegram", "telegram", t.kind);
        eq("link: slug", "durov", t.part("slug"));
        eq("link: пост", "123", t.part("post"));
        t = LinkLogic.parse("https://t.me/+AbCdEf");
        eq("link: приглашение", "AbCdEf", t.part("invite"));
        t = LinkLogic.parse("https://t.me/s/durov/5");
        eq("link: предпросмотр", "durov", t.part("slug"));
        eq("link: пост предпросмотра", "5", t.part("post"));
        t = LinkLogic.parse("https://t.me/proxy?server=1.2.3.4&port=443&secret=aa");
        eq("link: прокси", "proxy", t.part("proxyKind"));

        t = LinkLogic.parse("https://www.instagram.com/p/CxYz123/");
        eq("link: instagram", "instagram", t.kind);
        eq("link: shortcode", "CxYz123", t.part("shortcode"));
        t = LinkLogic.parse("https://instagram.com/nasaofficial/");
        eq("link: профиль", "nasaofficial", t.part("user"));
        // Короткое имя страница профилем не считает — как и в opener.js (код от 5 символов).
        t = LinkLogic.parse("https://instagram.com/nasa/");
        eq("link: короткое имя — страница", "/nasa/", t.part("path"));

        t = LinkLogic.parse("https://www.tiktok.com/@user/video/7123456789012345678");
        eq("link: tiktok", "tiktok", t.kind);
        eq("link: видео tiktok", "7123456789012345678", t.part("videoId"));
        eq("link: автор tiktok", "user", t.part("user"));

        t = LinkLogic.parse("https://x.com/user/status/1234567890");
        eq("link: x", "x", t.kind);
        eq("link: твит", "1234567890", t.part("tweetId"));

        t = LinkLogic.parse("https://discord.gg/abc");
        eq("link: discord", "discord", t.kind);
        eq("link: приглашение discord", "abc", t.part("invite"));

        t = LinkLogic.parse("https://Example.COM/a?b=1");
        eq("link: прочее", "other", t.kind);
        eq("link: нормализация", "https://example.com/a?b=1", t.url);
        ok("link: сервиса нет", t.svcId.isEmpty());

        t = LinkLogic.parse("no link here");
        ok("link: без ссылки", !t.ok && !t.err.isEmpty());
        t = LinkLogic.parse("ftp://x/y");
        ok("link: чужая схема", !t.ok);

        // Способы для видео YouTube.
        LinkLogic.Built b = LinkLogic.build(LinkLogic.parse("https://youtu.be/dQw4w9WgXcQ"), env(), "android");
        ok("link: способы есть", b.methods.size() >= 5);
        eq("link: приложение первым", "app", b.methods.get(0).id);
        eq("link: схема приложения в списке", "vnd.youtube:dQw4w9WgXcQ", b.methods.get(0).url);
        ok("link: кнопку приложения не проверяем", b.methods.get(0).noProbe);
        eq("link: первый веб-способ", "yt-m", b.methods.get(1).id);
        eq("link: адрес первого", "https://m.youtube.com/watch?v=dQw4w9WgXcQ", b.methods.get(1).url);
        ok("link: инстанс Invidious", hasMethod(b, "inv-0", "https://inv.one/watch?v=dQw4w9WgXcQ"));
        ok("link: инстанс Piped", hasMethod(b, "piped-0",
                "https://piped.one/watch?v=dQw4w9WgXcQ&instance=https%3A%2F%2Fapi.one"));
        Method relay = b.methods.get(b.methods.size() - 1);
        eq("link: ретранслятор последний", "relay", relay.id);
        eq("link: проверяем ретранслятор", "https://relay.example/functions/v1/antiblock-relay", relay.probeTarget());
        ok("link: ретранслятор оборачивает цель", relay.url.contains("url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ"));
        ok("link: схема приложения", b.schemes.contains("vnd.youtube:dQw4w9WgXcQ"));

        // У Twitch кнопка приложения уже есть — второй раз её не добавляем.
        b = LinkLogic.build(LinkLogic.parse("https://www.twitch.tv/somechannel"), env(), "android");
        int apps = 0;
        for (Method m : b.methods) {
            if ("app".equals(m.id)) apps++;
        }
        eq("link: одна кнопка приложения", 1, Integer.valueOf(apps));
        ok("link: схема Twitch", b.schemes.contains("twitch://"));

        // Пост Telegram.
        b = LinkLogic.build(LinkLogic.parse("https://t.me/durov/123"), env(), "android");
        ok("link: схема поста", b.schemes.contains("tg://resolve?domain=durov&post=123"));
        ok("link: предпросмотр", hasMethod(b, "tg-post-preview", "https://t.me/s/durov/123"));
        ok("link: заметка", !b.note.isEmpty());

        // Ретранслятор выключен — способа нет.
        LinkLogic.Env off = env();
        off.relayEnabled = false;
        b = LinkLogic.build(LinkLogic.parse("https://example.com/a"), off, "android");
        for (Method m : b.methods) {
            ok("link: без ретранслятора", !"relay".equals(m.id));
        }
    }

    private static boolean hasMethod(LinkLogic.Built b, String id, String url) {
        for (Method m : b.methods) {
            if (m.id.equals(id) && m.url.equals(url)) return true;
        }
        return false;
    }

    // ─── Открытие ──────────────────────────────────────────────────────────

    private static Method m(String id) {
        return new Method(id, id, "https://" + id + ".example/");
    }

    private static OpenLogic.Prober prober(final long[] ms, final boolean[] alive) {
        return new OpenLogic.Prober() {
            @Override
            public OpenLogic.Timed probe(Method method) {
                int i = Integer.parseInt(method.id.substring(1));
                return new OpenLogic.Timed(method, alive[i], ms[i]);
            }
        };
    }

    private static OpenLogic.Ctx ctx(List<Method> methods, OpenLogic.Prober prober, OpenLogic.Launcher launcher) {
        OpenLogic.Ctx c = new OpenLogic.Ctx();
        c.key = "test";
        c.methods = methods;
        c.prober = prober;
        c.launcher = launcher;
        c.pool = Tasks.DIRECT;
        c.cache = new ProbeCache();
        c.fastest = new HashMap<String, Fastest>();
        c.now = 1_000_000L;
        return c;
    }

    static void openLogic() {
        final List<Method> methods = Arrays.asList(m("m0"), m("m1"), m("m2"));

        // Приложение отвечает — веб не трогаем.
        OpenLogic.Ctx appCtx = ctx(methods, prober(new long[] { 1, 1, 1 }, new boolean[] { true, true, true }),
                new OpenLogic.Launcher() {
                    @Override
                    public boolean launch(List<String> schemes) {
                        return true;
                    }
                });
        appCtx.schemes = Arrays.asList("tg://");
        OpenLogic.Outcome o = OpenLogic.autoOpen(appCtx);
        eq("open: приложение", "app", o.opened);

        // Приложение не ответило — уходим в веб.
        OpenLogic.Ctx noApp = ctx(methods, prober(new long[] { 1, 1, 1 }, new boolean[] { true, true, true }),
                new OpenLogic.Launcher() {
                    @Override
                    public boolean launch(List<String> schemes) {
                        return false;
                    }
                });
        noApp.schemes = Arrays.asList("tg://");
        o = OpenLogic.autoOpen(noApp);
        eq("open: приложение не открылось", "web", o.opened);

        // Все отвечают почти одинаково — побеждает приоритетный.
        o = OpenLogic.autoOpen(ctx(methods, prober(new long[] { 300, 200, 100 }, new boolean[] { true, true, true }), null));
        eq("open: приоритет при близких", "m0", o.win.m.id);
        eq("open: открыли веб", "web", o.opened);

        // Один заметно быстрее — он.
        o = OpenLogic.autoOpen(ctx(methods, prober(new long[] { 900, 100, 5000 }, new boolean[] { true, true, true }), null));
        eq("open: быстрейший", "m1", o.win.m.id);

        // Никто не ответил.
        o = OpenLogic.autoOpen(ctx(methods, prober(new long[] { 1, 1, 1 }, new boolean[] { false, false, false }), null));
        eq("open: никто", null, o.opened);
        ok("open: замеры есть", o.timed != null && o.timed.size() == 3);

        // Прошлый победитель отвечает — открываем его, даже если другой быстрее.
        OpenLogic.Ctx c = ctx(methods, prober(new long[] { 50, 5000, 5000 }, new boolean[] { true, true, true }), null);
        c.fastest.put("test", new Fastest(methods.get(1).url, "m1", c.now - 1000L));
        o = OpenLogic.autoOpen(c);
        eq("open: подсказка", "m1", o.win.m.id);

        // Прошлый победитель молчит — уходим в гонку.
        c = ctx(methods, prober(new long[] { 50, 5000, 5000 }, new boolean[] { true, false, true }), null);
        c.fastest.put("test", new Fastest(methods.get(1).url, "m1", c.now - 1000L));
        o = OpenLogic.autoOpen(c);
        eq("open: подсказка не ответила", "m0", o.win.m.id);

        // Подсказка старше 12 часов не действует.
        c = ctx(methods, prober(new long[] { 5000, 50, 5000 }, new boolean[] { true, true, true }), null);
        c.fastest.put("test", new Fastest(methods.get(0).url, "m0", c.now - OpenLogic.FASTEST_TTL_MS - 1L));
        o = OpenLogic.autoOpen(c);
        eq("open: старая подсказка", "m1", o.win.m.id);

        // Схемы приложений (noProbe) в гонку не попадают.
        List<Method> mixed = Arrays.asList(new Method("app", "app", "tg://", true, null), m("m0"));
        o = OpenLogic.autoOpen(ctx(mixed, prober(new long[] { 7 }, new boolean[] { true }), null));
        eq("open: без проверки схем", "m0", o.win.m.id);

        // Память о победителях: не больше десяти ссылок.
        Map<String, Fastest> fastest = new HashMap<String, Fastest>();
        for (int i = 0; i < 12; i++) {
            OpenLogic.rememberFastest(fastest, "link:https://x" + i, new OpenLogic.Timed(m("m0"), true, 1L), 1000L + i);
        }
        int links = 0;
        for (String k : fastest.keySet()) {
            if (k.startsWith("link:")) links++;
        }
        eq("open: не больше десяти ссылок", 10, Integer.valueOf(links));
        ok("open: свежая ссылка осталась", fastest.containsKey("link:https://x11"));
        ok("open: старая ссылка ушла", !fastest.containsKey("link:https://x1"));

        // Кэш замеров.
        ProbeCache cache = new ProbeCache();
        ok("open: кэш пуст", cache.get("u", 1000L, 100L) == null);
        cache.put("u", true, 1000L);
        eq("open: кэш свежий", Boolean.TRUE, cache.get("u", 1050L, 100L));
        eq("open: кэш протух", null, cache.get("u", 1100L, 100L));
        eq("open: состояние точки", 1, Integer.valueOf(cache.state("u", 1010L)));
        eq("open: состояние неизвестно", 0, Integer.valueOf(cache.state("nope", 1010L)));

        // Защёлка и обещание.
        Tasks.Latch latch = new Tasks.Latch(2);
        latch.done();
        ok("tasks: ждём не всех", !latch.await(20L));
        latch.done();
        ok("tasks: дождались", latch.await(20L));
        Tasks.Pending<String> pending = new Tasks.Pending<String>();
        ok("tasks: обещание пусто", !pending.isDone() && pending.await(20L) == null);
        pending.set("x");
        eq("tasks: обещание выдано", "x", pending.await(20L));
    }

    // ─── Плеер ─────────────────────────────────────────────────────────────

    private static final String INV_VIDEO = "{"
            + "\"videoId\":\"dQw4w9WgXcQ\",\"title\":\"Тест\",\"author\":\"Автор\","
            + "\"lengthSeconds\":212,\"viewCount\":1500000,"
            + "\"videoThumbnails\":[{\"quality\":\"medium\",\"url\":\"https://i.ytimg.com/m.jpg\"},"
            + "{\"quality\":\"maxres\",\"url\":\"https://i.ytimg.com/max.jpg\"}],"
            + "\"formatStreams\":["
            + "{\"itag\":\"248\",\"url\":\"https://v/1080.webm\",\"type\":\"video/webm; codecs=\\\"vp9\\\"\",\"qualityLabel\":\"1080p\",\"bitrate\":2500000,\"clen\":50000000},"
            + "{\"itag\":\"22\",\"url\":\"https://v/720.mp4\",\"type\":\"video/mp4; codecs=\\\"avc1\\\"\",\"qualityLabel\":\"720p\",\"bitrate\":1500000,\"clen\":30000000},"
            + "{\"itag\":\"18\",\"url\":\"https://v/360.mp4\",\"type\":\"video/mp4\",\"qualityLabel\":\"360p\",\"bitrate\":500000,\"clen\":9000000}],"
            + "\"adaptiveFormats\":[{\"itag\":\"251\",\"url\":\"https://v/audio.webm\",\"type\":\"audio/webm\",\"bitrate\":160000},"
            + "{\"itag\":\"140\",\"url\":\"https://v/audio.m4a\",\"type\":\"audio/mp4; codecs=\\\"mp4a\\\"\",\"bitrate\":128000},"
            + "{\"itag\":\"137\",\"url\":\"https://v/1080-video.mp4\",\"type\":\"video/mp4\",\"qualityLabel\":\"1080p\"}],"
            + "\"hlsUrl\":\"http://insecure/manifest.m3u8\","
            + "\"recommendedVideos\":[{\"type\":\"video\",\"videoId\":\"aaaaaaaaaaa\",\"title\":\"Похожее\",\"author\":\"Кто-то\","
            + "\"lengthSeconds\":100,\"viewCount\":12000,\"videoThumbnails\":[{\"quality\":\"high\",\"url\":\"https://i.ytimg.com/h.jpg\"}]},"
            + "{\"type\":\"channel\",\"videoId\":\"bbbbbbbbbbb\",\"title\":\"Канал\"}]"
            + "}";

    static void playerLogic() {
        eq("player: watch", "dQw4w9WgXcQ", PlayerLogic.videoIdFrom("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1"));
        eq("player: youtu.be", "dQw4w9WgXcQ", PlayerLogic.videoIdFrom("https://youtu.be/dQw4w9WgXcQ?si=x"));
        eq("player: shorts", "dQw4w9WgXcQ", PlayerLogic.videoIdFrom("https://youtube.com/shorts/dQw4w9WgXcQ"));
        eq("player: embed", "dQw4w9WgXcQ", PlayerLogic.videoIdFrom("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"));
        eq("player: голый id", "dQw4w9WgXcQ", PlayerLogic.videoIdFrom(" dQw4w9WgXcQ "));
        eq("player: текст с ссылкой", "dQw4w9WgXcQ", PlayerLogic.videoIdFrom("глянь https://m.youtube.com/watch?v=dQw4w9WgXcQ)."));
        eq("player: без ссылки", "", PlayerLogic.videoIdFrom("рецепт борща"));
        eq("player: чужой сайт", "", PlayerLogic.videoIdFrom("https://example.com/watch?v=dQw4w9WgXcQ"));
        eq("player: кривой id", "", PlayerLogic.videoIdFrom("https://youtu.be/short"));

        eq("player: адрес Invidious", "https://inv/api/v1/videos/dQw4w9WgXcQ?local=true",
                PlayerLogic.invidiousVideoUrl("https://inv/", "dQw4w9WgXcQ"));
        eq("player: поиск Invidious", "https://inv/api/v1/search?q=%D1%80%D0%B5%D1%86%D0%B5%D0%BF%D1%82&type=video&sort_by=relevance",
                PlayerLogic.invidiousSearchUrl("https://inv", "рецепт"));
        eq("player: адрес Piped", "https://api/streams/dQw4w9WgXcQ", PlayerLogic.pipedVideoUrl("https://api/", "dQw4w9WgXcQ"));
        eq("player: поиск Piped", "https://api/search?q=cat&filter=videos", PlayerLogic.pipedSearchUrl("https://api", "cat"));
        eq("player: адрес без id", "", PlayerLogic.invidiousVideoUrl("https://inv", "x"));

        PlayerLogic.Video v = PlayerLogic.normInvidiousVideo(Json.parseOrNull(INV_VIDEO), "dQw4w9WgXcQ");
        ok("player: видео разобрано", v != null);
        eq("player: заголовок", "Тест", v.title);
        eq("player: длительность", 212L, Long.valueOf(v.duration));
        eq("player: просмотры", 1500000L, Long.valueOf(v.views));
        eq("player: превью", "https://i.ytimg.com/m.jpg", v.thumb);
        eq("player: постер", "https://i.ytimg.com/max.jpg", v.poster);
        eq("player: три потока", 3, Integer.valueOf(v.video.size()));
        eq("player: два звука", 2, Integer.valueOf(v.audio.size()));
        eq("player: HLS только https", "", v.hls);
        eq("player: похожие", 1, Integer.valueOf(v.related.size()));
        eq("player: похожее", "aaaaaaaaaaa", v.related.get(0).id);
        eq("player: mime", "video/mp4", v.video.get(1).mime);

        PlayerLogic.Stream s = PlayerLogic.pickStream(v, false, "auto", false, true);
        eq("player: авто — mp4 до 720p", "https://v/720.mp4", s.url);
        // MP4 важнее WebM — как в player.js: 1080p есть только в WebM, поэтому берём лучший MP4 ниже.
        s = PlayerLogic.pickStream(v, false, "1080p", false, true);
        eq("player: 1080p без MP4", "https://v/720.mp4", s.url);
        s = PlayerLogic.pickStream(v, false, "720p", false, true);
        eq("player: 720p", "https://v/720.mp4", s.url);
        s = PlayerLogic.pickStream(v, false, "auto", true, true);
        eq("player: экономия — самое лёгкое", "https://v/360.mp4", s.url);
        s = PlayerLogic.pickStream(v, true, "auto", false, true);
        eq("player: только звук — mp4", "https://v/audio.m4a", s.url);
        ok("player: звук помечен", s.audioOnly);
        eq("player: варианты качества", Arrays.asList("auto", "1080p", "720p", "360p"), PlayerLogic.qualityOptions(v));

        ok("player: ошибка инстанса", PlayerLogic.normInvidiousVideo(Json.parseOrNull("{\"error\":\"not found\"}"), "dQw4w9WgXcQ") == null);
        ok("player: без потоков", PlayerLogic.normInvidiousVideo(Json.parseOrNull("{\"videoId\":\"dQw4w9WgXcQ\"}"), "dQw4w9WgXcQ") == null);
        ok("player: не объект", PlayerLogic.normInvidiousVideo(Json.parseOrNull("[1]"), "dQw4w9WgXcQ") == null);

        // Только HLS.
        PlayerLogic.Video hlsOnly = PlayerLogic.normInvidiousVideo(Json.parseOrNull(
                "{\"videoId\":\"dQw4w9WgXcQ\",\"hlsUrl\":\"https://inv/manifest.m3u8\"}"), "dQw4w9WgXcQ");
        ok("player: HLS-видео", hlsOnly != null && "https://inv/manifest.m3u8?local=true".equals(hlsOnly.hls));
        ok("player: без прямых потоков", PlayerLogic.pickStream(hlsOnly, false, "auto", false, false) == null);
        s = PlayerLogic.pickStream(hlsOnly, false, "auto", false, true);
        ok("player: HLS как запасной", s != null && s.hls);

        // Piped.
        PlayerLogic.Video p = PlayerLogic.normPipedVideo(Json.parseOrNull("{"
                + "\"title\":\"P\",\"uploader\":\"U\",\"duration\":60,\"views\":10,\"thumbnailUrl\":\"https://t/x.jpg\","
                + "\"videoStreams\":[{\"url\":\"https://p/720.mp4\",\"quality\":\"720p\",\"format\":\"MP4\",\"height\":720,\"videoOnly\":false,\"bitrate\":1000},"
                + "{\"url\":\"https://p/1080.mp4\",\"quality\":\"1080p\",\"format\":\"MP4\",\"height\":1080,\"videoOnly\":true}],"
                + "\"audioStreams\":[{\"url\":\"https://p/a.m4a\",\"format\":\"M4A\",\"bitrate\":128000}],"
                + "\"relatedStreams\":[{\"type\":\"stream\",\"url\":\"/watch?v=ccccccccccc\",\"title\":\"R\",\"uploaderName\":\"N\",\"duration\":5}],"
                + "\"hls\":\"https://p/hls.m3u8\"}"), "dQw4w9WgXcQ");
        ok("player: Piped разобран", p != null);
        eq("player: Piped — только со звуком", 1, Integer.valueOf(p.video.size()));
        eq("player: Piped — поток", "https://p/720.mp4", p.video.get(0).url);
        eq("player: Piped — звук", "https://p/a.m4a", p.audio.get(0).url);
        eq("player: Piped — похожее", "ccccccccccc", p.related.get(0).id);
        eq("player: Piped — HLS", "https://p/hls.m3u8", p.hls);

        List<PlayerLogic.Item> found = PlayerLogic.normPipedSearch(Json.parseOrNull(
                "{\"items\":[{\"type\":\"stream\",\"url\":\"/watch?v=ddddddddddd\",\"title\":\"S\"},{\"type\":\"channel\",\"url\":\"/c/x\"}]}"));
        eq("player: поиск Piped", 1, Integer.valueOf(found.size()));
        eq("player: поиск Piped — id", "ddddddddddd", found.get(0).id);
        ok("player: поиск Piped — мусор", PlayerLogic.normPipedSearch(Json.parseOrNull("[]")) == null);

        // Сеть: первый ответивший источник.
        PlayerLogic.Fetcher fetcher = new PlayerLogic.Fetcher() {
            @Override
            public String get(String url, int timeoutMs) {
                if (url.startsWith("https://dead")) return null;
                if (url.startsWith("https://throw")) throw new RuntimeException("сеть");
                if (url.startsWith("https://junk")) return "<html>";
                if (url.contains("/api/v1/videos/")) return INV_VIDEO;
                if (url.contains("/streams/")) return "{\"error\":\"nope\"}";
                if (url.contains("/api/v1/search")) return "[{\"type\":\"video\",\"videoId\":\"eeeeeeeeeee\",\"title\":\"E\"}]";
                return "{\"items\":[{\"type\":\"stream\",\"url\":\"/watch?v=fffffffffff\",\"title\":\"F\"}]}";
            }
        };
        List<PlayerLogic.Candidate> candidates = Arrays.asList(
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://dead"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "http://not-https"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://junk"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://throw"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://inv"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_PIPED, "https://api"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://second"));
        PlayerLogic.Opts opts = new PlayerLogic.Opts();
        opts.parallel = 3;
        opts.max = 2;
        PlayerLogic.VideoResult vr = PlayerLogic.fetchVideo(candidates, "dQw4w9WgXcQ", fetcher, Tasks.DIRECT, opts);
        ok("player: видео получено", vr != null);
        eq("player: id видео", "dQw4w9WgXcQ", vr.info.id);
        eq("player: источник", "invidious", vr.info.source.kind);
        eq("player: база источника", "https://inv", vr.info.source.base);
        ok("player: запасной источник", vr.alts.size() == 1 && "https://second".equals(vr.alts.get(0).source.base));
        ok("player: двух источников хватило", vr.more == null);

        // Источников нужно больше, чем ответило в первой партии: остальные приходят обещанием.
        opts.max = 2;
        PlayerLogic.VideoResult vr2 = PlayerLogic.fetchVideo(Arrays.asList(
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://inv"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://dead"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://junk"),
                new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://second")), "dQw4w9WgXcQ", fetcher, Tasks.DIRECT, opts);
        ok("player: второй запрос", vr2 != null);
        ok("player: запасных в партии нет", vr2.alts.isEmpty());
        ok("player: обещание остальных", vr2.more != null);
        List<PlayerLogic.Video> more = vr2.more.await(2000L);
        ok("player: остальные пришли", more != null && more.size() == 1 && "https://second".equals(more.get(0).source.base));

        PlayerLogic.SearchResult sr = PlayerLogic.fetchSearch(candidates, "тест", fetcher, Tasks.DIRECT, opts);
        ok("player: поиск получен", sr != null);
        eq("player: результат поиска", "eeeeeeeeeee", sr.items.get(0).id);
        eq("player: источник поиска", "invidious", sr.source.kind);
        ok("player: пустой запрос", PlayerLogic.fetchSearch(candidates, "  ", fetcher, Tasks.DIRECT, opts) == null);
        ok("player: кривой id", PlayerLogic.fetchVideo(candidates, "x", fetcher, Tasks.DIRECT, opts) == null);

        List<PlayerLogic.Candidate> none = Arrays.asList(new PlayerLogic.Candidate(PlayerLogic.KIND_PIPED, "https://api"));
        ok("player: никто не отдал потоки", PlayerLogic.fetchVideo(none, "dQw4w9WgXcQ", fetcher, Tasks.DIRECT, opts) == null);

        // Гонка без потоков: задания выполняются «в обратном порядке», пока логика ждёт, —
        // значит, первым ответившим будет последний кандидат.
        final List<Runnable> queue = new ArrayList<Runnable>();
        Tasks.Pool lifo = new Tasks.Pool() {
            @Override
            public void execute(Runnable task) {
                queue.add(task);
            }
        };
        Tasks.setSleeper(new Tasks.Sleeper() {
            @Override
            public void pause(long ms) {
                while (!queue.isEmpty()) queue.remove(queue.size() - 1).run();
            }
        });
        try {
            PlayerLogic.Opts race = new PlayerLogic.Opts();
            race.parallel = 2;
            race.max = 2;
            PlayerLogic.VideoResult r = PlayerLogic.fetchVideo(Arrays.asList(
                    new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://inv"),
                    new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, "https://second")),
                    "dQw4w9WgXcQ", fetcher, lifo, race);
            ok("player: гонка — есть результат", r != null);
            eq("player: гонка — первый ответивший", "https://second", r.info.source.base);
            ok("player: гонка — запасной", r.alts.size() == 1 && "https://inv".equals(r.alts.get(0).source.base));
        } finally {
            Tasks.setSleeper(null);
        }
    }

    // ─── Способы сервисов ──────────────────────────────────────────────────

    static void methodLogic() {
        Service tg = null;
        for (Service s : Catalog.services()) {
            if ("telegram".equals(s.id)) tg = s;
        }
        ok("methods: Telegram в каталоге", tg != null);
        List<MethodLogic.Proxy> autos = new ArrayList<MethodLogic.Proxy>();
        for (int i = 0; i < 5; i++) {
            autos.add(new MethodLogic.Proxy("1.1.1." + i, 443, "aa" + i, "", 10 + i, "ci"));
        }
        autos.add(new MethodLogic.Proxy("w1", 443, "bb", "web", 20, "ci"));
        autos.add(new MethodLogic.Proxy("w2", 443, "cc", "web", 30, "ci"));
        MethodLogic.Relay relay = new MethodLogic.Relay(Catalog.DEFAULT_RELAY_BASE, Catalog.RELAY_KEY);
        ok("methods: ретранслятор включён", relay.enabled);

        List<Method> methods = MethodLogic.forService(tg, autos, Arrays.asList("tg://proxy?server=u&port=1&secret=s"),
                null, null, relay, "android");
        List<String> ids = new ArrayList<String>();
        for (Method m : methods) ids.add(m.id);
        eq("methods: порядок", Arrays.asList("proxy-0", "app", "auto-proxy-0", "auto-proxy-1", "auto-proxy-2",
                "auto-proxy-3", "auto-proxy-4", "auto-proxy-5", "tg-k", "tg-a", "relay"), ids);
        eq("methods: свой прокси первым", "tg://proxy?server=u&port=1&secret=s", methods.get(0).url);
        ok("methods: прокси не проверяем", methods.get(0).noProbe);
        eq("methods: кнопка приложения", "tg://", methods.get(1).url);
        eq("methods: автопрокси №1", "tg://proxy?server=1.1.1.0&port=443&secret=aa0", methods.get(2).url);
        ok("methods: задержка в подписи", methods.get(2).label.contains("≈10 мс"));
        eq("methods: свой прокси tg://", "tg://proxy?server=1.2.3.4&port=443&secret=ee1603010200010001fc030386e26c3a676f6f676c652e636f6d",
                MethodLogic.normUserProxy("tg://proxy?server=1.2.3.4&port=443&secret=ee1603010200010001fc030386e26c3a676f6f676c652e636f6d"));
        eq("methods: свой прокси t.me", "tg://proxy?server=1.2.3.4&port=443&secret=abc",
                MethodLogic.normUserProxy("https://t.me/proxy?server=1.2.3.4&port=443&secret=abc"));
        eq("methods: свой WEB-прокси", "tg://webproxy?server=1.2.3.4&secret=abc",
                MethodLogic.normUserProxy("https://t.me/webproxy?server=1.2.3.4&secret=abc"));
        eq("methods: чужой домен", "", MethodLogic.normUserProxy("https://example.com/proxy?server=1.2.3.4&port=443&secret=abc"));
        eq("methods: без порта", "", MethodLogic.normUserProxy("tg://proxy?server=1.2.3.4&secret=abc"));
        eq("methods: порт 0", "", MethodLogic.normUserProxy("tg://proxy?server=1.2.3.4&port=0&secret=abc"));
        eq("methods: порт 70000", "", MethodLogic.normUserProxy("tg://proxy?server=1.2.3.4&port=70000&secret=abc"));
        eq("methods: не ссылка", "", MethodLogic.normUserProxy("просто текст"));
        eq("methods: WEB-прокси без порта", "tg://webproxy?server=w1&secret=bb", methods.get(6).url);
        eq("methods: второй WEB-прокси", "tg://webproxy?server=w2&secret=cc", methods.get(7).url);
        Method last = methods.get(methods.size() - 1);
        ok("methods: ретранслятор оборачивает первый веб-способ",
                last.url.startsWith(Catalog.DEFAULT_RELAY_BASE + "?key=") && last.url.contains("web.telegram.org"));
        eq("methods: точка ретранслятора", Catalog.DEFAULT_RELAY_BASE, last.probeTarget());

        // YouTube: живые инстансы и ретранслятор.
        Service yt = null;
        for (Service s : Catalog.services()) {
            if ("youtube".equals(s.id)) yt = s;
        }
        methods = MethodLogic.forService(yt, null, null, Arrays.asList("https://i1", "https://i2", "https://i3", "https://i4", "https://i5"),
                Arrays.asList("https://p1"), relay, "android");
        ids.clear();
        for (Method m : methods) ids.add(m.id);
        eq("methods: YouTube", Arrays.asList("app", "yt-m", "yt-www", "inv-0", "inv-1", "inv-2", "inv-3", "piped-0", "relay"), ids);
        ok("methods: у YouTube есть подсказка про скорость", !yt.slowHint.isEmpty());

        // Ретранслятор выключен.
        methods = MethodLogic.forService(yt, null, null, null, null, new MethodLogic.Relay("", ""), "android");
        for (Method m : methods) ok("methods: без ретранслятора", !"relay".equals(m.id));

        eq("methods: аварийный список", 8, Integer.valueOf(MethodLogic.seedProxies().size()));
        ok("methods: аварийный помечен", "seed".equals(MethodLogic.seedProxies().get(0).src));

        List<MethodLogic.Proxy> parsed = MethodLogic.normProxies(Json.parseOrNull(
                "{\"proxies\":[{\"server\":\"a\",\"port\":443,\"secret\":\"s\",\"type\":\"web\",\"ms\":5,\"src\":\"x\"},"
                        + "{\"server\":\"\",\"port\":1,\"secret\":\"s\"},{\"server\":\"b\",\"port\":0,\"secret\":\"s\"}]}"));
        eq("methods: разбор proxies.json", 1, Integer.valueOf(parsed.size()));
        eq("methods: тип прокси", "web", parsed.get(0).type);
        eq("methods: задержка прокси", 5, Integer.valueOf(parsed.get(0).ms));
    }

    // ─── Инстансы ──────────────────────────────────────────────────────────

    static void instanceLogic() {
        eq("instances: список", Arrays.asList("https://a.com", "https://c.com/?x=1"),
                InstanceLogic.normList(Json.parseOrNull("[{\"url\":\"https://a.com/\"},\"https://a.com\",\"http://b\",\"https://c.com/?x=1\",7]")));
        eq("instances: не массив", 0, Integer.valueOf(InstanceLogic.normList(Json.parseOrNull("{}")).size()));

        Map<String, InstanceLogic.Caps> caps = InstanceLogic.normCaps(Json.parseOrNull(
                "{\"player\":{\"https://good\":{\"p\":2,\"h\":false},\"https://hls\":{\"p\":0,\"h\":true},\"http://x\":{\"p\":1}}}"));
        eq("instances: возможности", 2, Integer.valueOf(caps.size()));
        eq("instances: прямые потоки", 2, Integer.valueOf(caps.get("https://good").p));
        ok("instances: HLS", caps.get("https://hls").h);

        List<String> api = InstanceLogic.fromInvidiousApi(Json.parseOrNull("["
                + "[\"x\",{\"uri\":\"https://up1\",\"type\":\"https\",\"monitor\":{\"uptime\":90}}],"
                + "[\"y\",{\"uri\":\"https://down\",\"type\":\"https\",\"monitor\":{\"down\":true}}],"
                + "[\"z\",{\"uri\":\"https://bad\",\"monitor\":{\"last_status\":502}}],"
                + "[\"w\",{\"uri\":\"https://up2\",\"monitor\":{\"uptime\":99}}],"
                + "[\"v\",{\"url\":\"https://onion\",\"type\":\"onion\"}]]"));
        eq("instances: публичный API", Arrays.asList("https://up2", "https://up1"), api);

        List<String> inv = Arrays.asList("https://i1", "https://i2", "https://i3", "https://i4");
        List<String> apis = Arrays.asList("https://a1", "https://a2", "https://a3", "https://a4", "https://a5");
        Map<String, InstanceLogic.Caps> c = new LinkedHashMap<String, InstanceLogic.Caps>();
        c.put("https://i1", new InstanceLogic.Caps(0, false)); // потоков нет
        c.put("https://i2", new InstanceLogic.Caps(1, false));
        c.put("https://a1", new InstanceLogic.Caps(0, true));
        List<PlayerLogic.Candidate> ranked = InstanceLogic.rankCandidates(inv, apis, c, true, "", "", 0L, 1000L);
        List<String> order = new ArrayList<String>();
        for (PlayerLogic.Candidate x : ranked) order.add(x.base);
        // i1 потоков не отдавал (по данным CI) — для видео его выбрасываем; i2 (прямые потоки) первый.
        eq("instances: ранжирование для видео", Arrays.asList("https://i2", "https://i3", "https://a1", "https://a2", "https://a3", "https://a4"), order);

        ranked = InstanceLogic.rankCandidates(inv, apis, c, false, PlayerLogic.KIND_PIPED, "https://a3", 900L, 1000L);
        eq("instances: прошлый источник первым", "https://a3", ranked.get(0).base);
        ranked = InstanceLogic.rankCandidates(inv, apis, c, false, PlayerLogic.KIND_PIPED, "", 0L, 1000L);
        ok("instances: без прошлого источника", !"https://a3".equals(ranked.get(0).base));
    }

    // ─── Диагностика ───────────────────────────────────────────────────────

    static void diagLogic() {
        eq("diag: быстро", DiagLogic.OK, Integer.valueOf(DiagLogic.ytSpeed(Arrays.asList(100L, 200L, 3000L), 3).level));
        eq("diag: медленно", DiagLogic.BAD, Integer.valueOf(DiagLogic.ytSpeed(Arrays.asList(3000L, 4000L, 5000L), 3).level));
        eq("diag: недоступен", DiagLogic.BAD, Integer.valueOf(DiagLogic.ytSpeed(new ArrayList<Long>(), 3).level));
        ok("diag: сэмплы без ответа", DiagLogic.ytSpeed(Arrays.asList(100L), 3).text.contains("2 сэмпла"));

        DiagLogic.Report r = new DiagLogic.Report();
        DiagLogic.verdict(r, false, false, false, null);
        eq("diag: офлайн", DiagLogic.BAD, Integer.valueOf(r.verdictLevel));
        DiagLogic.verdict(r, true, true, false, null);
        eq("diag: прямое есть", DiagLogic.OK, Integer.valueOf(r.verdictLevel));
        DiagLogic.verdict(r, true, false, true, Boolean.TRUE);
        eq("diag: только DoH", DiagLogic.WARN, Integer.valueOf(r.verdictLevel));
        ok("diag: подсказка про ретранслятор", r.verdict.contains("Ретранслятор"));
        DiagLogic.verdict(r, true, false, false, null);
        eq("diag: ничего", DiagLogic.BAD, Integer.valueOf(r.verdictLevel));

        eq("diag: ответ DoH", "1.2.3.4", DiagLogic.dohAnswer(Json.parseOrNull(
                "{\"Answer\":[{\"type\":5,\"data\":\"cname\"},{\"type\":1,\"data\":\"1.2.3.4\"}]}")));
        eq("diag: ответ DoH — нет A-записи", null, DiagLogic.dohAnswer(Json.parseOrNull("{\"Answer\":[{\"type\":5,\"data\":\"c\"}]}")));
        eq("diag: ответ DoH — пусто", null, DiagLogic.dohAnswer(Json.parseOrNull("{}")));
        eq("diag: VPN включён", DiagLogic.OK, Integer.valueOf(DiagLogic.vpn(true).level));
        eq("diag: VPN выключен", DiagLogic.NEUTRAL, Integer.valueOf(DiagLogic.vpn(false).level));
    }

    // ─── Подписки ──────────────────────────────────────────────────────────

    static void subsLogic() {
        eq("subs: счёт узлов", 2, Integer.valueOf(SubsLogic.countNodes("vless://a\nvless://b")));
        eq("subs: пусто", 0, Integer.valueOf(SubsLogic.countNodes(null)));
        eq("subs: канал", SubsLogic.MIRROR, SubsLogic.pick(Arrays.asList(SubsLogic.JSDELIVR, SubsLogic.MIRROR), Arrays.asList(0, 5)));
        eq("subs: оба мертвы", null, SubsLogic.pick(Arrays.asList(SubsLogic.JSDELIVR, SubsLogic.MIRROR), Arrays.asList(0, 0)));
        eq("subs: адрес", "https://cdn.jsdelivr.net/gh/indelingDanil/MyAppVPN-subs@output/vless.txt",
                SubsLogic.subUrl(SubsLogic.JSDELIVR, "vless.txt"));
        ok("subs: независимый список", SubsLogic.IGARECK_RAW.endsWith("/") && SubsLogic.IGARECK_CHECKED.endsWith(".txt"));
        ok("subs: зеркало для белых списков", SubsLogic.IGARECK_MIRROR.contains(SubsLogic.IGARECK_CHECKED));
        ok("subs: статус без WARP", !SubsLogic.status(null, 0).contains("WARP"));
        eq("subs: все адреса", 4, Integer.valueOf(SubsLogic.urls(SubsLogic.MIRROR).size()));
        ok("subs: статус жив", SubsLogic.status(SubsLogic.JSDELIVR, 500).contains("500"));
        ok("subs: статус мёртв", SubsLogic.status(null, 0).contains("недоступны"));
    }

    // ─── VPN-клиенты ───────────────────────────────────────────────────────

    static void vpnLogic() {
        eq("vpn: клиент по id", VpnLogic.HIDDIFY, VpnLogic.byId("hiddify"));
        eq("vpn: чужой id", null, VpnLogic.byId("wireguard"));
        eq("vpn: клиентов", 4, Integer.valueOf(VpnLogic.CLIENTS.size()));

        eq("vpn: установлен один", VpnLogic.V2RAYNG, VpnLogic.pick("", Arrays.asList("com.v2ray.ang")));
        eq("vpn: сборка F-Droid", VpnLogic.V2RAYNG, VpnLogic.pick("", Arrays.asList("com.v2ray.ang.fdroid")));
        eq("vpn: ничего не установлено", null, VpnLogic.pick("", new ArrayList<String>()));
        eq("vpn: помним прошлый клиент", VpnLogic.KARING,
                VpnLogic.pick("karing", Arrays.asList("app.hiddify.com", "com.nebula.karing")));
        eq("vpn: прошлый клиент не установлен", VpnLogic.HIDDIFY,
                VpnLogic.pick("karing", Arrays.asList("app.hiddify.com")));
        eq("vpn: чужой пакет", null, VpnLogic.pick("", Arrays.asList("com.example.app")));
        eq("vpn: null вместо списка", null, VpnLogic.pick("", null));
        ok("vpn: пакет клиента", VpnLogic.NEKOBOX.has("moe.nb4a"));
        ok("vpn: чужой пакет клиенту", !VpnLogic.NEKOBOX.has("moe.matsuri.lite"));
        ok("vpn: страница установки", VpnLogic.HIDDIFY.page.startsWith("https://github.com/"));

        String name = "%D0%90%D0%BD%D1%82%D0%B8%D0%B1%D0%BB%D0%BE%D0%BA";
        eq("vpn: ссылка Hiddify", "hiddify://install-config?url=https%3A%2F%2Fx#" + name,
                VpnLogic.subLink(VpnLogic.HIDDIFY, "https://x", "Антиблок"));
        eq("vpn: ссылка v2rayNG", "v2rayng://install-sub?url=https%253A%252F%252Fx#" + name,
                VpnLogic.subLink(VpnLogic.V2RAYNG, "https://x", "Антиблок"));
        eq("vpn: ссылка NekoBox", "sn://subscription?url=https%3A%2F%2Fx&name=" + name,
                VpnLogic.subLink(VpnLogic.NEKOBOX, "https://x", "Антиблок"));
        eq("vpn: ссылка Karing", "karing://install-config?url=https%3A%2F%2Fx&name=" + name,
                VpnLogic.subLink(VpnLogic.KARING, "https://x", "Антиблок"));
        eq("vpn: без имени", "hiddify://install-config?url=https%3A%2F%2Fx", VpnLogic.subLink(VpnLogic.HIDDIFY, "https://x", ""));
        eq("vpn: пустой адрес", "", VpnLogic.subLink(VpnLogic.HIDDIFY, "", "x"));
        eq("vpn: нет клиента", "", VpnLogic.subLink(null, "https://x", "x"));

        // v2rayNG декодирует параметр дважды: как часть адреса, затем как форму.
        String tricky = "https://x/a?b=1&c=%20+d#e";
        String link = VpnLogic.subLink(VpnLogic.V2RAYNG, tricky, "имя");
        String param = link.substring(link.indexOf("?url=") + 5, link.indexOf('#'));
        eq("vpn: v2rayNG после двух декодирований", tricky, Urls.decodeQuery(Urls.decodeComponent(param)));
        // Остальные клиенты декодируют один раз.
        String once = VpnLogic.subLink(VpnLogic.HIDDIFY, tricky, "имя");
        String onceParam = once.substring(once.indexOf("?url=") + 5, once.indexOf('#'));
        eq("vpn: Hiddify после одного декодирования", tricky, Urls.decodeComponent(onceParam));

        String node = "vless://u@203.0.113.7:443?security=reality&sni=ya.ru&path=%2F#Узел";
        eq("vpn: узел в Hiddify", "hiddify://install-config?url=" + Urls.encodeComponent(node) + "#" + name,
                VpnLogic.nodeLink(VpnLogic.HIDDIFY, node, "Антиблок"));
        eq("vpn: узел в Karing", "karing://install-config?url=" + Urls.encodeComponent(node) + "&name=" + name,
                VpnLogic.nodeLink(VpnLogic.KARING, node, "Антиблок"));
        String nodeLink = VpnLogic.nodeLink(VpnLogic.V2RAYNG, node, "Антиблок");
        ok("vpn: узел в v2rayNG", nodeLink.startsWith("v2rayng://install-config?url="));
        String nodeParam = nodeLink.substring(nodeLink.indexOf("?url=") + 5, nodeLink.indexOf('#'));
        eq("vpn: узел в v2rayNG после двух декодирований", node, Urls.decodeQuery(Urls.decodeComponent(nodeParam)));
        eq("vpn: NekoBox узел не умеет", "", VpnLogic.nodeLink(VpnLogic.NEKOBOX, node, "Антиблок"));
        ok("vpn: NekoBox не принимает узел", !VpnLogic.NEKOBOX.acceptsNode());
        ok("vpn: Hiddify принимает узел", VpnLogic.HIDDIFY.acceptsNode());

        eq("vpn: работает", VpnLogic.VPN_WORKS, Integer.valueOf(VpnLogic.decide(true, 3, true)));
        eq("vpn: туннель без интернета", VpnLogic.VPN_NO_INTERNET, Integer.valueOf(VpnLogic.decide(true, 0, true)));
        eq("vpn: клиент есть, выключен", VpnLogic.VPN_TURN_ON, Integer.valueOf(VpnLogic.decide(false, 0, true)));
        eq("vpn: клиента нет", VpnLogic.VPN_NO_CLIENT, Integer.valueOf(VpnLogic.decide(false, 0, false)));
        ok("vpn: строка состояния", VpnLogic.status(VpnLogic.VPN_WORKS, VpnLogic.HIDDIFY, 3, 4).contains("Hiddify"));
        ok("vpn: строка без клиента", VpnLogic.status(VpnLogic.VPN_NO_CLIENT, null, 0, 4).contains("Hiddify"));
        ok("vpn: короткая строка", VpnLogic.brief(VpnLogic.VPN_TURN_ON, VpnLogic.KARING).contains("Karing"));
        ok("vpn: строка состояния без действий", !VpnLogic.state(VpnLogic.VPN_TURN_ON, VpnLogic.KARING).contains("открыл"));
    }

    // ─── Тексты и каталог ──────────────────────────────────────────────────

    static void texts() {
        eq("texts: 75 с", "1:15", Texts.fmtDuration(75));
        eq("texts: 3725 с", "1:02:05", Texts.fmtDuration(3725));
        eq("texts: 0 с", "0:00", Texts.fmtDuration(0));
        eq("texts: 1,5 млн", "1,5 млн", Texts.fmtCount(1500000));
        eq("texts: 2 млн", "2 млн", Texts.fmtCount(2000000));
        eq("texts: 12 тыс.", "12 тыс.", Texts.fmtCount(12000));
        eq("texts: 999", "999", Texts.fmtCount(999));
        eq("texts: 1 способ", "способ", Texts.plural(1, "способ", "способа", "способов"));
        eq("texts: 2 способа", "способа", Texts.plural(2, "способ", "способа", "способов"));
        eq("texts: 5 способов", "способов", Texts.plural(5, "способ", "способа", "способов"));
        eq("texts: 11 способов", "способов", Texts.plural(11, "способ", "способа", "способов"));
        eq("texts: 21 способ", "способ", Texts.plural(21, "способ", "способа", "способов"));
        eq("texts: только что", "только что", Texts.fmtAge(0.5));
        eq("texts: часы", "3 ч назад", Texts.fmtAge(3.0));
        eq("texts: сутки", "2 сут назад", Texts.fmtAge(50.0));
    }

    static void catalog() {
        List<Service> all = Catalog.services();
        eq("catalog: 11 сервисов", 11, Integer.valueOf(all.size()));
        List<String> ids = new ArrayList<String>();
        for (Service s : all) {
            ids.add(s.id);
            ok("catalog: у сервиса есть способы: " + s.id, !s.methods.isEmpty());
            ok("catalog: у сервиса есть имя: " + s.id, !s.name.isEmpty());
        }
        eq("catalog: состав", Arrays.asList("youtube", "telegram", "instagram", "tiktok", "google", "whatsapp", "x",
                "discord", "twitch", "facebook", "wikipedia"), ids);

        Service custom = Service.custom("custom-1", "Мой", "🌐", Arrays.asList("https://a.example/path", "https://b.example"));
        ok("catalog: свой сервис", custom.custom);
        eq("catalog: подпись по хосту", "a.example", custom.methods.get(0).label);
        eq("catalog: адрес", "https://b.example", custom.methods.get(1).url);
    }

    // ─── QR ────────────────────────────────────────────────────────────────

    private static void qr() {
        eq("qr: версия 1", 21, Integer.valueOf(Qr.encode("https://x", Qr.MEDIUM).size));
        eq("qr: версия 10", 57, Integer.valueOf(Qr.encode(repeat("y", 200), Qr.MEDIUM).size));
        eq("qr: ёмкость 1-L", 19, Integer.valueOf(Qr.capacity(1, Qr.LOW)));
        eq("qr: ёмкость 10-M", 216, Integer.valueOf(Qr.capacity(10, Qr.MEDIUM)));

        Qr.Matrix m = Qr.encode("https://cdn.jsdelivr.net/gh/indelingDanil/MyAppVPN-subs@output/vless.txt", Qr.MEDIUM);
        eq("qr: размер по длине", 37, Integer.valueOf(m.size));
        // Угловой искатель: тёмное кольцо и светлая кайма.
        ok("qr: угол тёмный", m.get(0, 0) && m.get(0, 6) && m.get(6, 0) && m.get(6, 6) && m.get(3, 3));
        ok("qr: кайма светлая", !m.get(1, 1) && !m.get(5, 5) && !m.get(0, 7) && !m.get(7, 0));
        ok("qr: правый искатель", m.get(0, m.size - 1) && m.get(0, m.size - 7) && m.get(3, m.size - 4));
        ok("qr: нижний искатель", m.get(m.size - 1, 0) && m.get(m.size - 7, 0) && m.get(m.size - 4, 3));
        ok("qr: синхрополоса", m.get(6, 8) && !m.get(6, 9) && m.get(8, 6) && !m.get(9, 6));
        ok("qr: всегда тёмный модуль", m.get(m.size - 8, 8));

        boolean thrown = false;
        try {
            Qr.encode(repeat("z", 300), Qr.MEDIUM);
        } catch (IllegalArgumentException e) {
            thrown = true;
        }
        ok("qr: слишком длинно", thrown);
    }

    private static String repeat(String s, int n) {
        StringBuilder sb = new StringBuilder(s.length() * n);
        for (int i = 0; i < n; i++) sb.append(s);
        return sb.toString();
    }

    // ─── Узлы подписки и белый список ──────────────────────────────────────

    private static final String VLESS_LIST =
            "vless://a@h1.example:443?security=tls&sni=a.example#one\n"
                    + "vless://b@h2.example:443?security=reality&sni=b.example#two\n"
                    + "vmess://xxx\n";

    static void vless() {
        eq("vless: base64", "hello", VlessLogic.decodeBase64("aGVsbG8="));
        eq("vless: base64 без отступа", "hello", VlessLogic.decodeBase64("aGVsbG8"));
        eq("vless: base64 обычный", "  >", VlessLogic.decodeBase64("ICA+"));
        eq("vless: base64 url-safe", "  >", VlessLogic.decodeBase64("ICA-"));
        eq("vless: base64 url-safe _", "  ?", VlessLogic.decodeBase64("ICA_"));
        ok("vless: не base64", VlessLogic.decodeBase64("привет") == null);

        String raw = "vless://11111111-2222-3333-4444-555555555555@203.0.113.7:443?encryption=none&security=reality"
                + "&sni=www.vk.com&fp=chrome&pbk=AbC%2Bdef&sid=12ab&type=tcp&flow=xtls-rprx-vision"
                + "#%D0%A3%D0%B7%D0%B5%D0%BB%20VK";
        VlessLogic.Node n = VlessLogic.parseNode(raw);
        ok("vless: узел разобран", n != null);
        eq("vless: имя", "Узел VK", n.name);
        eq("vless: адрес", "203.0.113.7", n.address);
        eq("vless: порт", 443, Integer.valueOf(n.port));
        eq("vless: security", "reality", n.security);
        eq("vless: sni", "www.vk.com", n.sni);
        eq("vless: type", "tcp", n.type);
        ok("vless: pbk", n.hasPbk);
        ok("vless: ip", n.ip);
        ok("vless: secure", n.secure());

        VlessLogic.Node v6 = VlessLogic.parseNode("vless://uuid@[2001:db8::1]:8443?security=tls&sni=example.org#v6");
        eq("vless: ipv6 адрес", "2001:db8::1", v6.address);
        eq("vless: ipv6 порт", 8443, Integer.valueOf(v6.port));
        ok("vless: ipv6 ip", v6.ip);
        eq("vless: tls", "tls", v6.security);

        VlessLogic.Parsed plain = VlessLogic.parse(VLESS_LIST);
        eq("vless: список текстом", 2, Integer.valueOf(plain.nodes.size()));
        eq("vless: список текстом, имена", "one", plain.nodes.get(0).name);
        eq("vless: другие протоколы", 1, Integer.valueOf(plain.other));

        VlessLogic.Parsed packed = VlessLogic.parse(
                "dmxlc3M6Ly9hQGgxLmV4YW1wbGU6NDQzP3NlY3VyaXR5PXRscyZzbmk9YS5leGFtcGxlI29uZQp2bGVzczovL2JAaDIuZXhh"
                        + "bXBsZTo0NDM/c2VjdXJpdHk9cmVhbGl0eSZzbmk9Yi5leGFtcGxlI3R3bwp2bWVzczovL3h4eAo=");
        eq("vless: список в base64", 2, Integer.valueOf(packed.nodes.size()));
        eq("vless: список в base64, имена", "two", packed.nodes.get(1).name);
        eq("vless: base64, другие протоколы", 1, Integer.valueOf(packed.other));

        ok("vless: без @", VlessLogic.parseNode("vless://no-at-sign") == null);
        ok("vless: порт вне диапазона", VlessLogic.parseNode("vless://u@h.example:99999") == null);
        ok("vless: пусто", VlessLogic.parse("").nodes.isEmpty());
        ok("vless: ip4", VlessLogic.isIp("203.0.113.7"));
        ok("vless: ip4 256", !VlessLogic.isIp("256.0.0.1"));
        ok("vless: домен", !VlessLogic.isIp("vk.com"));
        ok("vless: ip6", VlessLogic.isIp("2001:db8::1"));
    }

    private static int hostIndex(String id) {
        for (int i = 0; i < WhiteListLogic.HOSTS.size(); i++) {
            if (WhiteListLogic.HOSTS.get(i).id.equals(id)) return i;
        }
        return -1;
    }

    static void whiteList() {
        int count = WhiteListLogic.HOSTS.size();
        boolean[] all = new boolean[count];
        boolean[] list = new boolean[count];
        boolean[] none = new boolean[count];
        for (int i = 0; i < count; i++) {
            all[i] = true;
            list[i] = WhiteListLogic.HOSTS.get(i).group == WhiteListLogic.GROUP_ALLOWED;
        }
        boolean[] part = new boolean[count];
        part[hostIndex("google")] = true;

        eq("белый список: открытая сеть", WhiteListLogic.KIND_OPEN, Integer.valueOf(WhiteListLogic.classify(all)));
        eq("белый список: только разрешённые", WhiteListLogic.KIND_WHITELIST,
                Integer.valueOf(WhiteListLogic.classify(list)));
        eq("белый список: офлайн", WhiteListLogic.KIND_OFFLINE, Integer.valueOf(WhiteListLogic.classify(none)));
        eq("белый список: частично", WhiteListLogic.KIND_PARTIAL, Integer.valueOf(WhiteListLogic.classify(part)));
        ok("белый список: фронт отвечает", WhiteListLogic.isUp(all, "jsdelivr"));
        ok("белый список: фронт молчит", !WhiteListLogic.isUp(none, "jsdelivr"));
        ok("белый список: без WARP", hostIndex("warp") < 0 && hostIndex("trace") < 0);
        ok("белый список: зеркало списков", hostIndex("githubraw") >= 0 && hostIndex("yandextr") >= 0);
        ok("белый список: заголовок", WhiteListLogic.title(WhiteListLogic.KIND_WHITELIST, list).contains("белый"));

        ok("белый список: sni vk", WhiteListLogic.allowedSni("www.vk.com"));
        ok("белый список: sni yandex", WhiteListLogic.allowedSni("yandex.ru"));
        ok("белый список: sni чужой", !WhiteListLogic.allowedSni("vk.com.evil.example"));
        ok("белый список: sni example", !WhiteListLogic.allowedSni("example.com"));
        ok("белый список: sni ip", !WhiteListLogic.allowedSni("1.2.3.4"));

        VlessLogic.Node good = VlessLogic.parseNode("vless://u@203.0.113.7:443?security=reality&sni=www.vk.com&pbk=x#ok");
        WhiteListLogic.Verdict v = WhiteListLogic.judge(good, true, true, false);
        eq("белый список: подходит", WhiteListLogic.GOOD, Integer.valueOf(v.level));
        ok("белый список: причина", v.reason.contains("www.vk.com"));
        eq("белый список: без tcp", WhiteListLogic.BAD,
                Integer.valueOf(WhiteListLogic.judge(good, false, true, false).level));
        eq("белый список: sni закрыт", WhiteListLogic.RISKY,
                Integer.valueOf(WhiteListLogic.judge(good, true, false, false).level));
        VlessLogic.Node plainNode = VlessLogic.parseNode("vless://u@203.0.113.7:443?type=tcp#plain");
        eq("белый список: без шифрования", WhiteListLogic.BAD,
                Integer.valueOf(WhiteListLogic.judge(plainNode, true, true, false).level));
        VlessLogic.Node other = VlessLogic.parseNode("vless://u@203.0.113.7:8443?security=tls&sni=ya.ru#port");
        eq("белый список: порт", WhiteListLogic.RISKY,
                Integer.valueOf(WhiteListLogic.judge(other, true, true, false).level));
        ok("белый список: описание", WhiteListLogic.describe(good).contains("Reality"));

        // Узел из списка «для белых списков»: порт и SNI уже проверены автором списка.
        WhiteListLogic.Verdict cur = WhiteListLogic.judge(other, true, false, true);
        eq("белый список: отобранный узел", WhiteListLogic.GOOD, Integer.valueOf(cur.level));
        ok("белый список: отобранный узел, причина", cur.reason.contains("для белых списков"));
        ok("белый список: отобранный узел, порт", cur.reason.contains("8443"));
        ok("белый список: отобранный лучше обычного",
                cur.score > WhiteListLogic.judge(other, true, true, false).score);
        eq("белый список: отобранный без tcp", WhiteListLogic.BAD,
                Integer.valueOf(WhiteListLogic.judge(other, false, true, true).level));
        eq("белый список: отобранный без шифрования", WhiteListLogic.BAD,
                Integer.valueOf(WhiteListLogic.judge(plainNode, true, true, true).level));

        VlessLogic.Node foreign = VlessLogic.parseNode("vless://u@203.0.113.8:443?security=tls&sni=example.com#foreign");
        List<VlessLogic.Node> nodes = new ArrayList<VlessLogic.Node>();
        nodes.add(plainNode);
        nodes.add(other);
        nodes.add(foreign);
        nodes.add(good);
        nodes.add(VlessLogic.parseNode("vless://u@203.0.113.7:443?security=reality&sni=www.vk.com&pbk=x#dup"));
        List<VlessLogic.Node> picked = WhiteListLogic.pick(nodes, 10);
        eq("белый список: отсев повторов", 4, Integer.valueOf(picked.size()));
        eq("белый список: сначала sni из белого списка", "ok", picked.get(0).name);
        eq("белый список: потом 443", "foreign", picked.get(1).name);
        eq("белый список: потом шифрованные", "port", picked.get(2).name);
        eq("белый список: в конце без шифрования", "plain", picked.get(3).name);
        eq("белый список: не больше max", 2, Integer.valueOf(WhiteListLogic.pick(nodes, 2).size()));

        List<VlessLogic.Node> sorted = new ArrayList<VlessLogic.Node>();
        List<WhiteListLogic.Verdict> verdicts = new ArrayList<WhiteListLogic.Verdict>();
        sorted.add(plainNode);
        verdicts.add(WhiteListLogic.judge(plainNode, true, true, false));
        sorted.add(good);
        verdicts.add(WhiteListLogic.judge(good, true, true, false));
        WhiteListLogic.sort(sorted, verdicts);
        eq("белый список: сортировка", "ok", sorted.get(0).name);
        eq("белый список: счёт", 1, Integer.valueOf(WhiteListLogic.count(verdicts, WhiteListLogic.GOOD)));

        ok("белый список: совет открыт",
                WhiteListLogic.advice(WhiteListLogic.KIND_OPEN, false, 0, 0, "", false, "").get(0)
                        .contains("ограничений нет"));
        List<String> adv = WhiteListLogic.advice(WhiteListLogic.KIND_WHITELIST, true, 1, 10, "Лучший", false, "Hiddify");
        ok("белый список: совет узел", adv.get(0).contains("Лучший"));
        ok("белый список: совет клиент", adv.get(0).contains("Hiddify"));
        ok("белый список: совет ретранслятор", adv.get(1).contains("Ретранслятор"));
        ok("белый список: совет без WARP", !adv.toString().contains("WARP"));
        ok("белый список: совет отобранный список",
                WhiteListLogic.advice(WhiteListLogic.KIND_WHITELIST, false, 0, 10, "", true, "").get(0)
                        .contains("списка для белых списков"));
        ok("белый список: совет без списков",
                WhiteListLogic.advice(-1, false, 0, 0, "", false, "").get(0).contains("не скачался"));
        eq("белый список: совет офлайн", 1,
                Integer.valueOf(WhiteListLogic.advice(WhiteListLogic.KIND_OFFLINE, false, 0, 0, "", false, "").size()));
    }

    public static void main(String[] args) {
        run();
        System.out.println("OK: " + checks + " проверок");
    }
}
