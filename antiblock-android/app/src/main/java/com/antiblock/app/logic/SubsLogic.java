package com.antiblock.app.logic;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * VLESS/Reality-подписки: два независимых CDN раздают одни и те же файлы.
 * Приложение само измеряет, какой канал жив от сети пользователя, и
 * перенаправляет кнопки копирования на рабочий.
 *
 * Кроме основного проекта есть независимый источник узлов для «белых
 * списков» — списки igareck (обновляются ежедневно, GPL-3.0). Приложение
 * только читает их как данные: разбирает в логике и никогда не выполняет.
 */
public final class SubsLogic {

    private SubsLogic() { }

    /** Канал раздачи подписок. */
    public static final class Channel {
        public final String id;
        public final String name;
        public final String base;

        Channel(String id, String name, String base) {
            this.id = id;
            this.name = name;
            this.base = base;
        }
    }

    public static final Channel JSDELIVR = new Channel("jsdelivr", "jsDelivr",
            "https://cdn.jsdelivr.net/gh/indelingDanil/MyAppVPN-subs@output/");
    public static final Channel MIRROR = new Channel("mirror", "резервное зеркало",
            "https://raw.githubusercontent.com/indelingDanil/MyAppVPN-subs/output/");
    public static final List<Channel> CHANNELS = Arrays.asList(JSDELIVR, MIRROR);

    /** Независимый источник узлов: работает, даже если основной проект исчезнет. */
    public static final String BACKUP_URL = "https://raw.githubusercontent.com/grisha-seleznev/free-vless-keys-russia/main/sub.txt";
    public static final String PROBE_FILE = "mobile.txt";
    public static final String DEFAULT_PATH = "vless.txt";
    public static final String APP_NAME = "Антиблок";

    /** Независимый источник узлов для «белых списков»: списки igareck. */
    public static final String IGARECK_RAW =
            "https://raw.githubusercontent.com/igareck/vpn-configs-for-russia/main/";
    public static final String IGARECK_CDN =
            "https://cdn.jsdelivr.net/gh/igareck/vpn-configs-for-russia@main/";
    /** Проверенный автором короткий список: серверы в белых сетях VK, Яндекса, CDNvideo, Beeline. */
    public static final String IGARECK_CHECKED = "WHITE-CIDR-RU-checked.txt";
    /** Полный список для телефона: 120+ узлов в белых сетях. */
    public static final String IGARECK_MOBILE = "Vless-Reality-White-Lists-Rus-Mobile.txt";
    /** Все узлы в белых сетях: 130+ штук. */
    public static final String IGARECK_ALL = "WHITE-CIDR-RU-all.txt";
    /**
     * Зеркало того же списка для «белых списков»: страница открывается через
     * Яндекс, когда GitHub закрыт. Адрес взят из README автора списков;
     * приложение его не проверяет — только показывает кнопку.
     */
    public static final String IGARECK_MIRROR = "https://translate.yandex.ru/translate?url="
            + "https://bitbucket.org/igareck/vpn-configs-for-russia/raw/main/" + IGARECK_CHECKED + "&lang=de-de";
    /** Сколько узлов считается «канал здоров». */
    public static final int HEALTHY_NODES = 10;

    /**
     * Списки для встроенного VPN: подпись, прямой адрес и адрес через CDN.
     * Сначала — короткий проверенный список для белых сетей, в конце — общая
     * подписка (в ней тоже есть узлы с обычным TLS).
     */
    public static final String[][] TUNNEL_SOURCES = {
            { "проверенный список для белых сетей", IGARECK_RAW + IGARECK_CHECKED, IGARECK_CDN + IGARECK_CHECKED },
            { "список для телефона", IGARECK_RAW + IGARECK_MOBILE, IGARECK_CDN + IGARECK_MOBILE },
            { "полный список для белых сетей", IGARECK_RAW + IGARECK_ALL, IGARECK_CDN + IGARECK_ALL },
            { "подписка: для телефона", JSDELIVR.base + PROBE_FILE, MIRROR.base + PROBE_FILE },
            { "подписка: все узлы", JSDELIVR.base + DEFAULT_PATH, MIRROR.base + DEFAULT_PATH },
    };

    /**
     * Зеркало файла через Яндекс: сам Яндекс открыт при «белом списке», а
     * GitHub и CDN — нет. В ответе приходит страница, из которой ссылки
     * достаёт {@code TunnelLogic.extractLinks}.
     */
    public static String yandexMirror(String url) {
        return "https://translate.yandex.ru/translate?url=" + com.antiblock.app.util.Urls.encodeComponent(url)
                + "&lang=de-de";
    }

    /**
     * Снимок списков igareck/vpn-configs-for-russia (GPL-3.0) на 16.12.2026:
     * узлы с обычным TLS, которые встроенный VPN поднимает сам. Нужен, только
     * если сеть не отдала свежие списки. Данные, а не код: приложение их
     * только разбирает.
     */
    public static final String[] SEED = {
            "vless://ffa07fbb-a027-40ce-a857-a73a1c2ead8b@37.139.40.128:443?alpn=http%2F1.1&fp=edge&host=notes128.gazette.help&path=%2Fapi%2Fnotes%2Fv128-fi&security=tls&sni=notes128.gazette.help&type=ws#%F0%9F%87%AB%F0%9F%87%AE%20Finland%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D%20VK",
            "vless://ffa07fbb-a027-40ce-a857-a73a1c2ead8b@notes128.gazette.help:443?encryption=none&type=ws&security=tls&sni=notes128.gazette.help&alpn=http%2F1.1&path=%2Fapi%2Fnotes%2Fv128-fi&host=notes128.gazette.help&fp=chrome#%F0%9F%87%AB%F0%9F%87%AE%20Finland%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D%20VK",
            "vless://95967c4e-f3ed-441c-b593-1b1e70f6154a@185.86.147.204:14443?host=ras.rtkdvbr.cc&path=%2Feuapws&security=tls&sni=ras.rtkdvbr.cc&type=ws#%F0%9F%87%B3%F0%9F%87%B1%20The%20Netherlands%20%5B%2ACIDR%5D%20VK",
            "vless://37af0181-5598-4aad-a040-d926bcb65757@46.243.232.222:2053?encryption=none&security=tls&sni=scarletlagoon.com&fp=firefox&alpn=http%2F1.1&type=ws&host=scarletlagoon.com&path=%2Fapi%2Fv1%2Fupdates#%F0%9F%87%B7%F0%9F%87%BA%20Russia%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D%20CDN",
            "vless://ecf8ecaa-2a11-43ac-93fb-8b02a11f4668@46.243.234.230:2053?&security=tls&sni=burstwe.net&type=ws&headerType=none&host=burstwe.net&path=%2Fapi%2Fv2%2Fevents#%F0%9F%87%B7%F0%9F%87%BA%20Russia%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D%20CDN",
            "vless://ecf8ecaa-2a11-43ac-93fb-8b02a11f4668@185.86.145.118:2053?security=tls&sni=smallyak.com&alpn=http%2F1.1&type=ws&host=smallyak.com&path=%2Fapi%2Fv2%2Fevents#%F0%9F%87%B7%F0%9F%87%BA%20Russia%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D%20VK",
            "vless://ecf8ecaa-2a11-43ac-93fb-8b02a11f4668@smallyak.com:2053?type=ws&security=tls&sni=smallyak.com&alpn=http%2F1.1&path=%2Fapi%2Fv2%2Fevents&host=smallyak.com#%F0%9F%87%B7%F0%9F%87%BA%20Russia%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D%20VK",
            "vless://ac1b4994-a9db-4b34-a5d6-70fcd0591b0a@cedar74.tidecanvas.top:443?alpn=http%2F1.1&fp=edge&host=cedar74.tidecanvas.top&path=%2Fapi%2Fwash%2Fv74-de&security=tls&sni=cedar74.tidecanvas.top&type=ws#%F0%9F%8C%90%20Anycast-IP%20%7C%20%F0%9F%87%A9%F0%9F%87%AA%20%5B%2ACIDR%5D%20VK",
            "vless://ac1b4994-a9db-4b34-a5d6-70fcd0591b0a@146.185.242.74:443?alpn=http%2F1.1&fp=ios&host=cedar74.tidecanvas.top&path=%2Fapi%2Fwash%2Fv74-de&security=tls&sni=cedar74.tidecanvas.top&type=ws#%F0%9F%8C%90%20Anycast-IP%20%7C%20%F0%9F%87%A9%F0%9F%87%AA%20%F0%9F%87%BA%F0%9F%87%B8%20%5B%2ACIDR%5D%20VK",
            "vless://c90395e6-2140-47ad-a54d-9b166729d3ef@xsru2.freeddns.org:443?encryption=none&security=tls&sni=xsru2.freeddns.org&fp=chrome&type=ws&host=xsru2.freeddns.org&path=%2Fwsru#.%F0%96%A5%94%20%DD%81%20%CB%96%D6%B4%F0%9F%9B%B8%E0%BC%84%CB%96%C2%B0.%20%7C%20%5B%2ACIDR%5D",
            "vless://6b93f3e0-39f5-41b6-8acd-f42ebc83ca1d@72.56.238.135:443?security=tls&sni=lagoon.gerqix.online&alpn=http%2F1.1&fp=firefox&type=ws&host=lagoon.gerqix.online&path=%2Fapi%2Fde5%2Fstream&encryption=none#%F0%9F%87%A9%F0%9F%87%AA%20Germany%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D",
            "vless://6b93f3e0-39f5-41b6-8acd-f42ebc83ca1d@inlay.merlano.monster:443?type=ws&security=tls&sni=inlay.merlano.monster&fp=firefox&alpn=http%2F1.1&path=%2Fapi%2Fde3%2Fstream&host=inlay.merlano.monster#%F0%9F%87%A9%F0%9F%87%AA%20Germany%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D",
            "vless://6b93f3e0-39f5-41b6-8acd-f42ebc83ca1d@lagoon.gerqix.online:443?type=ws&security=tls&sni=lagoon.gerqix.online&fp=firefox&alpn=http%2F1.1&path=%2Fapi%2Fde5%2Fstream&host=lagoon.gerqix.online#%F0%9F%87%A9%F0%9F%87%AA%20Germany%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D",
            "vless://6b93f3e0-39f5-41b6-8acd-f42ebc83ca1d@sienna.merlano.monster:443?type=ws&security=tls&sni=sienna.merlano.monster&fp=firefox&alpn=http%2F1.1&path=%2Fapi%2Fde4%2Fstream&host=sienna.merlano.monster#%F0%9F%87%A9%F0%9F%87%AA%20Germany%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D",
            "vless://6b93f3e0-39f5-41b6-8acd-f42ebc83ca1d@spindle.filnex.baby:443?type=ws&security=tls&sni=elderglade.elvano.website&fp=firefox&alpn=http%2F1.1&path=%2Fapi%2Fde5%2Fstream&host=spindle.filnex.baby#%F0%9F%87%A9%F0%9F%87%AA%20Germany%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D",
            "vless://6b93f3e0-39f5-41b6-8acd-f42ebc83ca1d@sundial.filnex.baby:443?encryption=none&security=tls&sni=silverfen.elvano.website&fp=firefox&type=ws&path=/api/de4/stream#%F0%9F%87%A9%F0%9F%87%AA%20Germany%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D",
            "vless://ada7e824-5efe-46f9-bbe9-0568f7798800@h1.werfad.online:443?encryption=none&security=tls&sni=h1.werfad.online&type=ws&path=%2Fws%2Fek7Qp2mZ&fp=ios#%F0%9F%87%AC%F0%9F%87%A7%20United%20Kingdom%20%7C%20%F0%9F%8C%90%20%5B%2ACIDR%5D",
            "vless://dfa197a9-e411-4a3c-aaa0-5ffcd90ac497@trx.tools:443?type=ws&security=tls&sni=trx.tools&fp=edge&alpn=http%2F1.1&host=s677777.autokupol.ru&path=%2Fapi%2Fv2%2Fpartner-ddg%2F#%F0%9F%8C%90%20Anycast-IP%20%7C%20%F0%9F%87%AC%F0%9F%87%A7%20%F0%9F%87%B3%F0%9F%87%B1%20%F0%9F%87%BA%F0%9F%87%B8%20%5B%2ACIDR%5D",
            "vless://dfa197a9-e411-4a3c-aaa0-5ffcd90ac497@185.178.208.167:443?alpn=http%2F1.1&encryption=none&fp=edge&host=s677777.autokupol.ru&path=%2Fapi%2Fv2%2Fpartner-ddg%2F&security=tls&sni=trx.tools&type=ws#%F0%9F%8C%90%20Anycast-IP%20%7C%20%F0%9F%87%AC%F0%9F%87%A7%20%F0%9F%87%BA%F0%9F%87%B8%20%5B%2ACIDR%5D",
            "vless://f9817ce9-0df4-4440-b58f-62349e0a2b6c@185.178.208.140:443?alpn=http%2F1.1&encryption=none&fp=firefox&path=%2Fapi%2Fv2%2Fclient%2Fsession%2Fconnect&security=tls&sni=cubeland.top&type=ws#%F0%9F%87%B3%F0%9F%87%B1%20NL%20tls-0001",
            "vless://2ddcac5c-b95b-43fb-b378-beb5e7897cca@de1g.klen.team:443?encryption=none&type=ws&security=tls&sni=de1g.klen.team&fp=firefox&alpn=http%2F1.1&path=%2Fstatic%2Fmedia%2FGMACzRPz8XD9zd9q8Q8.bin#%F0%9F%87%A9%F0%9F%87%AA%20DE%20tls-0002",
            "vless://3245bd1b-dad2-0002-9a23-faa461089239@plugintile.videostockmarket.org:443?encryption=none&type=ws&security=tls&sni=plugintile.videostockmarket.org&fp=firefox&path=/media/ws/#%F0%9F%87%B0%F0%9F%87%BF%20KZ%20tls-0024",
            "vless://f9817ce9-0df4-4440-b58f-62349e0a2b6c@185.86.147.204:14443?security=tls&sni=ras.rtkdvbr.cc&alpn=http%2F1.1&fp=firefox&type=ws&path=%2Feuapws#%F0%9F%87%B3%F0%9F%87%B1%20NL%20tls-0082",
            "vless://4e4f1f70-5e56-4a76-bb9d-db087f4690c4@185.222.43.175:443?encryption=none&security=tls&type=ws&path=%2Ftyxyws&host=jp3.yohototo.top&sni=jp3.yohototo.top&fp=unsafe#%F0%9F%87%AF%F0%9F%87%B5%20JP%20tls-0220",
    };

    /** Подписки: путь к файлу и подпись кнопки. */
    public static final String[][] SUBS = {
            { "vless.txt", "📋 Скопировать подписку (VLESS, все протоколы)" },
            { "mobile.txt", "📋 Для телефона (компактный список)" },
            { "reality.txt", "📋 Только Reality" },
            { "by-country/RU.txt", "📋 Для «белых списков» (RU-исходящие)" },
    };

    /** Сколько узлов «vless://» в тексте подписки. */
    public static int countNodes(String text) {
        if (text == null || text.isEmpty()) return 0;
        int count = 0;
        int from = 0;
        while (true) {
            int i = text.indexOf("vless://", from);
            if (i < 0) break;
            count++;
            from = i + 8;
        }
        return count;
    }

    /** Какой канал выбрать: живой с наибольшим числом узлов. */
    public static Channel pick(List<Channel> alive, List<Integer> nodes) {
        Channel best = null;
        int bestNodes = 0;
        for (int i = 0; i < alive.size(); i++) {
            int n = nodes.get(i).intValue();
            if (n > 0 && (best == null || n > bestNodes)) {
                best = alive.get(i);
                bestNodes = n;
            }
        }
        return best;
    }

    /** Строка статуса каналов. */
    public static String status(Channel best, int nodes) {
        if (best == null) {
            return "⚠ Оба канала подписки недоступны отсюда — жми «🆘 Резервная подписка» или открой раздел "
                    + "«🛡 Белый список»: там другие источники узлов. Кнопки копирования работают как обычно: "
                    + "твой клиент может дотянуться до них по своей сети.";
        }
        if (nodes >= HEALTHY_NODES) {
            return "📡 Подписка жива: " + nodes + " узлов · канал: " + best.name + " ✓"
                    + (MIRROR.id.equals(best.id) ? " (основной канал недоступен — работаем через зеркало)" : "");
        }
        return "📡 Канал отвечает, но узлов мало (" + nodes + ") — попробуй «🆘 Резервная подписку»";
    }

    public static String subUrl(Channel channel, String path) {
        return (channel != null ? channel.base : JSDELIVR.base) + path;
    }

    /** Все адреса подписок для выбранного канала. */
    public static List<String> urls(Channel channel) {
        List<String> out = new ArrayList<String>();
        for (String[] sub : SUBS) out.add(subUrl(channel, sub[0]));
        return out;
    }
}
