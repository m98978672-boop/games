package com.antiblock.app.logic;

import com.antiblock.app.model.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Каталог сервисов, способы доступа и запасные списки.
 *
 * Чтобы добавить сервис навсегда — добавьте пункт сюда. Чтобы добавить
 * «для себя» — «Настройки» в приложении.
 */
public final class Catalog {

    private Catalog() { }

    /** Токен ретранслятора: отсекает случайных ботов, настоящей секретностью не является. */
    public static final String RELAY_KEY = "b54721ba6e27ef22a92d966d57746ade";
    public static final String DEFAULT_RELAY_BASE =
            "https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/antiblock-relay";

    /** Основной адрес витрины (для «Свой VPN» и зеркал файлов). */
    public static final String SITE_ROOT = "https://m98978672-boop.github.io/games/";
    /** Где лежат живые файлы страницы: основной адрес и независимые CDN. */
    public static final List<String> SITE_BASES = Arrays.asList(
            SITE_ROOT + "antiblock/",
            "https://cdn.jsdelivr.net/gh/m98978672-boop/games@main/antiblock/",
            "https://fastly.jsdelivr.net/gh/m98978672-boop/games@main/antiblock/",
            "https://raw.githubusercontent.com/m98978672-boop/games/main/antiblock/");

    // WARP (1.1.1.1) здесь больше не упоминается: на части сетей он не работает
    // совсем, и приложение на него не опирается. VPN — это клиент с подпиской,
    // см. VpnLogic.
    /** Картинка с CDN YouTube: по времени её загрузки видно троттлинг. */
    public static final String YT_IMG_PROBE = "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg";
    public static final String INVIDIOUS_API = "https://api.invidious.io/instances.json?pretty=0";

    /** Резерв Invidious: проверен вручную 04.12.2026. */
    public static final List<String> INVIDIOUS_FALLBACK = Arrays.asList("https://yewtu.be", "https://inv.nadeko.net");
    /** Официальный фронтенд Piped и его зеркала на разных хостингах. */
    public static final List<String> PIPED_FALLBACK = Arrays.asList(
            "https://piped.video",
            "https://cf.piped.video",
            "https://vc.piped.video",
            "https://re.piped.video",
            "https://fl.piped.video",
            "https://do.piped.video",
            "https://nf.piped.video",
            "https://az.piped.video");
    /** API-инстансы Piped — их спрашивает встроенный плеер. */
    public static final List<String> PIPED_API_FALLBACK = Arrays.asList(
            "https://pipedapi.kavin.rocks",
            "https://pipedapi.ducks.party",
            "https://pipedapi.leptons.xyz",
            "https://pipedapi.adminforge.de");

    /**
     * Аварийный список автопрокси: если proxies.json недоступен и кэш пуст,
     * карточка Telegram не остаётся без прокси. Формат:
     * «сервер|порт|публичный_параметр|метка».
     */
    public static final List<String> FALLBACK_PROXY_SEEDS = Arrays.asList(
            "51.158.201.116|443|083fe0c452e2407d835537872f097c54|seed",
            "51.158.187.113|38443|ddca11911c0de0faffec7edbada55cab1e|seed",
            "66.206.25.194|443|ddc2100744c7c9f87ce4c23e061499cd04|seed",
            "87.248.144.50|2083|79e344818749bd7ac519130220c25d09|seed",
            "87.248.144.49|2096|79e344818749bd7ac519130220c25d09|seed",
            "177.202.67.229|443|ee59e09347d9a61afe7dfaa53d46d55bfd646576656c6f7065722e6e76696469612e636f6d|seed",
            "79.137.196.223|443|eeee525b778775d1c3b1e2beb8af08e2017777772e636c6f7564666c6172652e636f6d|seed",
            "79.137.196.223|8443|eeeeacd334a255675ccc880cb6b8c9caf07777772e636c6f7564666c6172652e636f6d|seed");

    /**
     * Провайдеры шифрованного DNS (DoH): адрес и способ добавить параметры
     * ("" — через «?», "1" — через «&»). Все отвечают в формате application/dns-json.
     */
    public static final String[][] DOH_PROVIDERS = {
            { "Google DoH по IP (8.8.8.8)", "https://8.8.8.8/resolve", "" },
            { "Google DoH домен (dns.google)", "https://dns.google/resolve", "" },
            { "Quad9 DoH", "https://dns.quad9.net/dns-query", "" },
            { "AdGuard DoH", "https://dns.adguard-dns.com/dns-query", "" },
    };
    public static final String[][] DIRECT_TARGETS = {
            { "youtube.com", "https://www.youtube.com" },
            { "web.telegram.org", "https://web.telegram.org" },
            { "google.com", "https://www.google.com" },
            { "tiktok.com", "https://www.tiktok.com" },
            { "jsDelivr CDN (списки узлов)", "https://cdn.jsdelivr.net" },
            { "GitHub raw (зеркало списков)", "https://raw.githubusercontent.com" },
    };
    public static final List<String> DOH_TEST_DOMAINS = Arrays.asList("www.youtube.com", "web.telegram.org");

    private static final String YT_SLOW_HINT =
            "Открывается, но видео грузится очень медленно? Дело почти наверняка не в «Антиблоке»: "
                    + "YouTube планово замедляют провайдеры через ТСПУ (с июля 2024), и «работает, но медленно» — "
                    + "именно эта картина. Веб-способы (Piped, Invidious, ретранслятор) скорость видео не чинят — "
                    + "они спасают, когда доступ заблокирован совсем.\n"
                    + "Что реально возвращает скорость:\n"
                    + "1) VPN-клиент с подпиской (Hiddify, v2rayNG, NekoBox, Karing) — подписка добавляется одной "
                    + "кнопкой в панели «VPN в один тап» выше: трафик шифруется, и замедлению не видно, что это "
                    + "YouTube;\n"
                    + "2) свой VPN на бесплатном VPS — " + SITE_ROOT + "vpn/ — инструкция и скрипты: WireGuard "
                    + "(если UDP режут — сменить порт) или Shadowsocks по TCP 443 (маскируется под обычный HTTPS);\n"
                    + "3) мобильный интернет — замедление часто навязывают только домашним провайдерам.";

    /** Встроенные сервисы. */
    public static List<Service> services() {
        List<Service> out = new ArrayList<Service>();

        out.add(new Service("youtube", "YouTube", "▶️")
                .apps("vnd.youtube://")
                .dynamic("invidious", "piped")
                .slowHint(YT_SLOW_HINT)
                .method("yt-m", "Мобильный сайт m.youtube.com", "https://m.youtube.com")
                .method("yt-www", "Классический сайт www.youtube.com", "https://www.youtube.com"));

        out.add(new Service("telegram", "Telegram", "✈️")
                .apps("tg://").anyApps("tg://")
                .proxies()
                .hint("Если Telegram не открывается — ничего настраивать не нужно: «Способы доступа» → тапни "
                        + "любой автопрокси → Telegram сам предложит подключиться. Список обновляется автоматически "
                        + "(источники проверяют прокси каждый час). Самый устойчивый — «WEB-proxy»: трафик выглядит "
                        + "как обычный HTTPS-сайт (нужен свежий Telegram: Android 12.10.4+). Прокси публичные: "
                        + "переписку шифрует Telegram, но владелец прокси видит факт подключения.")
                .method("tg-k", "Telegram Web (версия K)", "https://web.telegram.org/k/")
                .method("tg-a", "Telegram Web (версия A)", "https://web.telegram.org/a/"));

        out.add(new Service("instagram", "Instagram", "📸")
                .hint("Просмотр открытых профилей и сторис — через сторонние веб-вьюеры (могут исчезать в любой "
                        + "момент). Вход, лайки и закрытые профили недоступны нигде и никогда — так устроен "
                        + "Instagram. Если все вьюеры заблокированы — без VPN на устройстве не обойтись.")
                .method("ig-com", "instagram.com (официальный сайт)", "https://www.instagram.com/")
                .method("ig-imginn", "Imginn — просмотр профилей и сторис", "https://imginn.com/")
                .method("ig-dumpor", "Dumpor — профили и сторис", "https://dumpor.io/"));

        out.add(new Service("tiktok", "TikTok", "🎵")
                .hint("TikTok заблокирован в РФ с августа 2024. Вьюер и загрузчик смотрят только ОТКРЫТЫЕ видео: "
                        + "вход, лайки и подписки через них недоступны, и пароль нигде, кроме официального сайта, "
                        + "вводить нельзя. Полный TikTok (лента, лайки, свои видео) — только через VPN или "
                        + "VLESS-подписку с вкладки «VPN».")
                .method("tt-com", "TikTok (официальный сайт)", "https://www.tiktok.com/")
                .method("tt-urlebird", "Urlebird — смотреть анонимно: видео, профили, тренды", "https://urlebird.com/")
                .method("tt-tikwm", "TikWM — скачать видео без водяного знака", "https://tikwm.com/"));

        out.add(new Service("google", "Google", "🔍")
                .method("g-com", "www.google.com", "https://www.google.com"));

        out.add(new Service("whatsapp", "WhatsApp", "💬")
                .method("wa-web", "web.whatsapp.com", "https://web.whatsapp.com"));

        out.add(new Service("x", "X (Twitter)", "🐦")
                .method("x-com", "x.com", "https://x.com"));

        out.add(new Service("discord", "Discord", "🎮")
                .apps("discord://").anyApps("discord://")
                .method("dc-com", "discord.com", "https://discord.com")
                .method("dc-canary", "canary.discord.com (другой домен)", "https://canary.discord.com")
                .method("dc-ptb", "ptb.discord.com (другой домен)", "https://ptb.discord.com"));

        out.add(new Service("twitch", "Twitch", "🟣")
                .apps("twitch://")
                .hint("Сторонних клиентов для Twitch нет: если домен заблокирован, веб-версия и приложение не "
                        + "подключатся без VPN. Соседние домены (m., clips.) иногда остаются доступны — проверка покажет.")
                .method("tw-com", "Twitch (официальный сайт)", "https://www.twitch.tv")
                .method("tw-m", "Мобильная версия m.twitch.tv", "https://m.twitch.tv")
                .method("tw-clips", "Клипы clips.twitch.tv", "https://clips.twitch.tv"));

        out.add(new Service("facebook", "Facebook", "📘")
                .apps("fb://")
                .hint("Лёгкая версия mbasic.facebook.com отдаёт статику и часто открывается даже через "
                        + "ретранслятор: лента и публичные страницы без входа. Вход, лайки и закрытые профили — "
                        + "только через VPN.")
                .method("fb-com", "Facebook (официальный сайт)", "https://www.facebook.com")
                .method("fb-mbasic", "Лёгкая версия mbasic.facebook.com", "https://mbasic.facebook.com")
                .method("fb-m", "Мобильная версия m.facebook.com", "https://m.facebook.com")
                .method("fb-web", "web.facebook.com", "https://web.facebook.com"));

        out.add(new Service("wikipedia", "Wikipedia", "📚")
                .hint("Статьи читаются без входа. Если домен заблокирован, статьи обычно открываются через "
                        + "ретранслятор — он отдаёт статику.")
                .method("wp-ru", "Русская Wikipedia", "https://ru.wikipedia.org")
                .method("wp-ru-m", "Мобильная версия ru.m.wikipedia.org", "https://ru.m.wikipedia.org")
                .method("wp-en", "Английская Wikipedia", "https://en.wikipedia.org"));

        return out;
    }
}
