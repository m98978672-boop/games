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
    /**
     * Зеркало того же списка для «белых списков»: страница открывается через
     * Яндекс, когда GitHub закрыт. Адрес взят из README автора списков;
     * приложение его не проверяет — только показывает кнопку.
     */
    public static final String IGARECK_MIRROR = "https://translate.yandex.ru/translate?url="
            + "https://bitbucket.org/igareck/vpn-configs-for-russia/raw/main/" + IGARECK_CHECKED + "&lang=de-de";
    /** Сколько узлов считается «канал здоров». */
    public static final int HEALTHY_NODES = 10;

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
