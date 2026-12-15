package com.antiblock.app.logic;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * «Белый список» мобильного оператора: интернет работает только по списку
 * разрешённых сайтов, всё остальное закрыто.
 *
 * Здесь три вещи: какие адреса проверяем, как по ответам понять, что сеть
 * ограничена, и какие узлы уже готового VPN проходят. Проверка сети —
 * в движке; здесь только чистая логика, поэтому она покрыта тестами.
 *
 * Адреса WARP (1.1.1.1) отсюда убраны: на части сетей он не работает совсем,
 * и приложение на него не опирается.
 */
public final class WhiteListLogic {

    private WhiteListLogic() { }

    /** Сеть не ограничена. */
    public static final int KIND_OPEN = 0;
    /** Открыты только разрешённые сервисы — белый список. */
    public static final int KIND_WHITELIST = 1;
    /** Часть обычных сайтов закрыта, но не все. */
    public static final int KIND_PARTIAL = 2;
    /** Не отвечает ничего. */
    public static final int KIND_OFFLINE = 3;

    /** Разрешённые сервисы: обычно открыты в белом списке. */
    public static final int GROUP_ALLOWED = 0;
    /** Фронты: через них скачиваются списки узлов и работает ретранслятор. */
    public static final int GROUP_FRONT = 1;
    /** Контрольные: в белом списке закрыты, в обычной сети открыты. */
    public static final int GROUP_CONTROL = 2;

    /** Проверяемый адрес. */
    public static final class Host {
        public final String id;
        public final String name;
        public final String url;
        public final int group;

        Host(String id, String name, String url, int group) {
            this.id = id;
            this.name = name;
            this.url = url;
            this.group = group;
        }
    }

    public static final List<Host> HOSTS = Arrays.asList(
            host("ya", "Яндекс", "https://ya.ru", GROUP_ALLOWED),
            host("market", "Яндекс Маркет", "https://market.yandex.ru", GROUP_ALLOWED),
            host("vk", "ВКонтакте", "https://vk.com", GROUP_ALLOWED),
            host("ok", "Одноклассники", "https://ok.ru", GROUP_ALLOWED),
            host("ozon", "Ozon", "https://www.ozon.ru", GROUP_ALLOWED),
            host("wb", "Wildberries", "https://www.wildberries.ru", GROUP_ALLOWED),
            host("sber", "Сбер", "https://www.sberbank.ru", GROUP_ALLOWED),
            host("tbank", "Т-Банк", "https://www.tbank.ru", GROUP_ALLOWED),
            host("gosuslugi", "Госуслуги", "https://www.gosuslugi.ru", GROUP_ALLOWED),
            host("avito", "Авито", "https://www.avito.ru", GROUP_ALLOWED),
            host("dzen", "Дзен", "https://dzen.ru", GROUP_ALLOWED),
            host("vkvideo", "VK Видео", "https://vkvideo.ru", GROUP_ALLOWED),
            host("jsdelivr", "jsDelivr (CDN)", "https://cdn.jsdelivr.net", GROUP_FRONT),
            host("githubraw", "GitHub raw (зеркало списков)", "https://raw.githubusercontent.com", GROUP_FRONT),
            host("yacloud", "Яндекс Облако", "https://storage.yandexcloud.net", GROUP_FRONT),
            host("yandextr", "Яндекс Переводчик (зеркало списков)", "https://translate.yandex.ru", GROUP_FRONT),
            host("google", "Google", "https://www.google.com", GROUP_CONTROL),
            host("youtube", "YouTube", "https://www.youtube.com", GROUP_CONTROL),
            host("wikipedia", "Википедия", "https://ru.wikipedia.org", GROUP_CONTROL),
            host("example", "Example", "https://example.com", GROUP_CONTROL));

    private static Host host(String id, String name, String url, int group) {
        return new Host(id, name, url, group);
    }

    /** Домены, которые операторы обычно оставляют в белом списке. */
    private static final List<String> ALLOWED_SUFFIXES = Arrays.asList(
            "yandex.ru", "ya.ru", "yastatic.net", "yandexcloud.net", "vk.com", "vk.ru", "vkvideo.ru", "userapi.com",
            "ok.ru", "mail.ru", "ozon.ru", "wildberries.ru", "sberbank.ru", "sber.ru", "tbank.ru", "tinkoff.ru",
            "vtb.ru", "alfabank.ru", "gosuslugi.ru", "mos.ru", "avito.ru", "dzen.ru", "rutube.ru", "rutubelist.ru",
            "apple.com", "microsoft.com", "lenovo.com", "logitech.com");

    /** Узел проходит. */
    public static final int GOOD = 0;
    /** Может не пройти. */
    public static final int RISKY = 1;
    /** Не пройдёт. */
    public static final int BAD = 2;

    /** Что известно про узел. */
    public static final class Verdict {
        public final int level;
        public final String reason;
        /** Чем выше, тем лучше узел. */
        public final int score;

        Verdict(int level, String reason, int score) {
            this.level = level;
            this.reason = reason;
            this.score = score;
        }
    }

    /** Сколько адресов группы ответило. */
    public static int reachable(boolean[] ok, int group) {
        int count = 0;
        for (int i = 0; i < HOSTS.size() && i < ok.length; i++) {
            if (HOSTS.get(i).group == group && ok[i]) count++;
        }
        return count;
    }

    /** Сколько адресов в группе. */
    public static int total(int group) {
        int count = 0;
        for (Host h : HOSTS) {
            if (h.group == group) count++;
        }
        return count;
    }

    /** Отвечает ли адрес с таким id. */
    public static boolean isUp(boolean[] ok, String id) {
        for (int i = 0; i < HOSTS.size() && i < ok.length; i++) {
            if (HOSTS.get(i).id.equals(id)) return ok[i];
        }
        return false;
    }

    /** Какой вывод о сети по ответам адресов. */
    public static int classify(boolean[] ok) {
        int allowed = reachable(ok, GROUP_ALLOWED);
        int front = reachable(ok, GROUP_FRONT);
        int control = reachable(ok, GROUP_CONTROL);
        if (allowed + front + control == 0) return KIND_OFFLINE;
        if (control == 0) return KIND_WHITELIST;
        if (control >= 2) return KIND_OPEN;
        return KIND_PARTIAL;
    }

    /** Заголовок вывода. */
    public static String title(int kind, boolean[] ok) {
        switch (kind) {
            case KIND_OPEN:
                return "✅ Сеть не ограничена: обычный интернет работает.";
            case KIND_WHITELIST:
                return "⚠ Похоже на «белый список»: открыто " + reachable(ok, GROUP_ALLOWED) + " из "
                        + total(GROUP_ALLOWED) + " разрешённых сервисов, остальное закрыто.";
            case KIND_PARTIAL:
                return "⚠ Сеть ограничена частично: часть обычных сайтов не открывается.";
            default:
                return "❌ Сеть недоступна: не отвечает ни один адрес.";
        }
    }

    /**
     * Что делать дальше. clientName — установленный VPN-клиент (пустая строка,
     * если его нет).
     */
    public static List<String> advice(int kind, boolean relayOk, int good, int totalNodes,
                                      String bestName, boolean curated, String clientName) {
        List<String> out = new ArrayList<String>();
        if (kind == KIND_OPEN) {
            out.add("VPN должен работать как обычно — ограничений нет.");
            return out;
        }
        if (kind == KIND_OFFLINE) {
            out.add("Сначала верни сеть: мобильный интернет или Wi-Fi.");
            return out;
        }
        String client = clientName == null || clientName.isEmpty() ? "VPN-клиент" : clientName;
        if (good > 0) {
            out.add("Готовый VPN: подходит узел «" + bestName + "». Нажми «➕ В клиент» — или скопируй "
                    + "и добавь в " + client + " из буфера обмена.");
        } else if (totalNodes > 0) {
            out.add("Готовый VPN: среди " + totalNodes + " узлов "
                    + (curated ? "списка для белых списков" : "подписки") + " проходимых нет. Нужен узел на порту 443 "
                    + "с SNI из белого списка (например, www.vk.com, ya.ru, www.ozon.ru).");
        } else {
            out.add("Готовый VPN: список узлов не скачался ни напрямую, ни через ретранслятор. "
                    + "Открой зеркало списков в браузере, скопируй узел и нажми «Проверить узел из буфера».");
        }
        if (relayOk) out.add("Ретранслятор отвечает: списки и ссылки приложение качает через него.");
        out.add("Свой сервер: поставь Xray с Reality, в serverNames укажи домены из белого списка, порт 443 — "
                + "тогда существующий VPN пойдёт под видом разрешённого сайта.");
        return out;
    }

    /** Похож ли домен SNI на домен из белого списка. */
    public static boolean allowedSni(String sni) {
        if (sni == null) return false;
        String host = sni.trim().toLowerCase(Locale.US);
        int colon = host.indexOf(':');
        if (colon >= 0) host = host.substring(0, colon);
        if (host.isEmpty() || VlessLogic.isIp(host)) return false;
        for (String suffix : ALLOWED_SUFFIXES) {
            if (host.equals(suffix) || host.endsWith("." + suffix)) return true;
        }
        return false;
    }

    /**
     * Вердикт узлу. tcpOk — отвечает ли порт сервера; sniOk — открыт ли
     * домен, под который узел маскируется; curated — узел взят из списка
     * «для белых списков», где порт и SNI уже проверены автором списка.
     */
    public static Verdict judge(VlessLogic.Node node, boolean tcpOk, boolean sniOk, boolean curated) {
        if (node == null) return new Verdict(BAD, "узел не разобран", 0);
        if (!tcpOk) {
            return new Verdict(BAD, "сервер не отвечает: " + node.address + ":" + node.port, 0);
        }
        if (!node.secure()) {
            return new Verdict(BAD, "без шифрования: туннель видно и заблокируют", 10);
        }
        if (curated) {
            // Сервер в белой сети оператора может отвечать на любом порту, а SNI
            // бывает и не из белого списка — поэтому порт и SNI здесь не приговор.
            StringBuilder why = new StringBuilder("узел из списка для белых списков");
            if (node.port != 443) why.append(" · порт ").append(node.port);
            if (sniOk) why.append(" · SNI «").append(node.sni).append("» открыт");
            int score = 100 + (sniOk ? 15 : 0) + (allowedSni(node.sni) ? 10 : 0) + (node.port == 443 ? 5 : 0)
                    + ("reality".equals(node.security) ? 5 : 0);
            return new Verdict(GOOD, why.toString(), score);
        }
        if (node.port != 443) {
            return new Verdict(RISKY, "порт " + node.port + ": в белом списке обычно открыт только 443", 20);
        }
        if (node.sni.isEmpty()) {
            return new Verdict(RISKY, "нет SNI: соединение не похоже на разрешённый сайт", 30);
        }
        if (!sniOk) {
            return new Verdict(RISKY, "SNI «" + node.sni + "» закрыт — нужен узел с SNI из белого списка", 40);
        }
        boolean allowed = allowedSni(node.sni);
        return new Verdict(GOOD, "SNI «" + node.sni + "» открыт" + (allowed ? " (в белом списке)" : ""),
                100 + (allowed ? 10 : 0) + ("reality".equals(node.security) ? 5 : 0));
    }

    /** Строка с параметрами узла. */
    public static String describe(VlessLogic.Node n) {
        StringBuilder sb = new StringBuilder();
        sb.append("reality".equals(n.security) ? "Reality" : "tls".equals(n.security) ? "TLS" : "без шифрования");
        sb.append(" · ").append(n.type);
        if (!n.sni.isEmpty()) sb.append(" · SNI ").append(n.sni);
        sb.append(" · порт ").append(n.port);
        sb.append(n.ip ? " · IP" : " · домен");
        return sb.toString();
    }

    /**
     * Какие узлы проверять, без повторов и не больше max. Сначала шифрованные
     * на 443 с SNI из белого списка, потом остальные шифрованные на 443, потом
     * шифрованные на других портах и в конце — без шифрования. Порядок
     * подписки внутри групп сохраняется.
     */
    public static List<VlessLogic.Node> pick(List<VlessLogic.Node> nodes, int max) {
        List<List<VlessLogic.Node>> groups = new ArrayList<List<VlessLogic.Node>>();
        for (int i = 0; i < 4; i++) groups.add(new ArrayList<VlessLogic.Node>());
        Set<String> seen = new LinkedHashSet<String>();
        if (nodes != null) {
            for (VlessLogic.Node n : nodes) {
                if (n == null || !seen.add(n.key())) continue;
                int group;
                if (!n.secure()) group = 3;
                else if (n.port != 443) group = 2;
                else group = allowedSni(n.sni) ? 0 : 1;
                groups.get(group).add(n);
            }
        }
        List<VlessLogic.Node> out = new ArrayList<VlessLogic.Node>();
        for (List<VlessLogic.Node> group : groups) out.addAll(group);
        if (out.size() > max) return new ArrayList<VlessLogic.Node>(out.subList(0, max));
        return out;
    }

    /** Переставить узлы и вердикты от лучших к худшим (равные сохраняют порядок). */
    public static void sort(List<VlessLogic.Node> nodes, List<Verdict> verdicts) {
        for (int i = 1; i < verdicts.size() && i < nodes.size(); i++) {
            Verdict v = verdicts.get(i);
            VlessLogic.Node n = nodes.get(i);
            int j = i - 1;
            while (j >= 0 && verdicts.get(j).score < v.score) {
                verdicts.set(j + 1, verdicts.get(j));
                nodes.set(j + 1, nodes.get(j));
                j--;
            }
            verdicts.set(j + 1, v);
            nodes.set(j + 1, n);
        }
    }

    /** Сколько вердиктов с таким уровнем. */
    public static int count(List<Verdict> verdicts, int level) {
        int count = 0;
        if (verdicts != null) {
            for (Verdict v : verdicts) {
                if (v != null && v.level == level) count++;
            }
        }
        return count;
    }
}
