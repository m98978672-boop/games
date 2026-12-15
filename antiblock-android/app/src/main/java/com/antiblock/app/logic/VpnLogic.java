package com.antiblock.app.logic;

import com.antiblock.app.util.Urls;

import java.util.Arrays;
import java.util.List;

/**
 * VPN-клиенты и глубокие ссылки: одной кнопкой добавить подписку или узел.
 *
 * «Антиблок» сам VPN не поднимает — он находит клиент, который уже умеет
 * VLESS/Reality, и отдаёт ему подписку или конкретный узел. Форматы ссылок
 * взяты из исходников клиентов (декабрь 2026):
 *   Hiddify — hiddify://install-config?url=…#имя   (lib/utils/link_parsers.dart);
 *   v2rayNG — v2rayng://install-sub?url=…#имя      (vm/UrlSchemeViewModel.kt);
 *   NekoBox — sn://subscription?url=…&name=…       (ui/MainActivity.kt);
 *   Karing  — karing://install-config?url=…&name=… (screens/scheme_handler.dart).
 *
 * Логика чистая: без Android и без сети, поэтому покрыта тестами.
 */
public final class VpnLogic {

    private VpnLogic() { }

    /** VPN-клиент: пакеты, страница установки и формат глубокой ссылки. */
    public static final class Client {
        public final String id;
        public final String name;
        /** Имена пакетов: у одного клиента бывает сборка для магазина и для F-Droid. */
        public final String[] packages;
        /** Страница, где лежит установочный файл. */
        public final String page;
        /** Схема глубокой ссылки. */
        final String scheme;
        /** Хост ссылки на подписку. */
        final String subHost;
        /** Хост ссылки на один узел; "" — клиент так не умеет. */
        final String nodeHost;
        /** Имя передаётся параметром name= (иначе — якорем #). */
        final boolean nameParam;
        /** v2rayNG декодирует параметр url дважды: сначала Uri, потом URLDecoder. */
        final boolean doubleDecode;

        Client(String id, String name, String[] packages, String page, String scheme, String subHost,
               String nodeHost, boolean nameParam, boolean doubleDecode) {
            this.id = id;
            this.name = name;
            this.packages = packages;
            this.page = page;
            this.scheme = scheme;
            this.subHost = subHost;
            this.nodeHost = nodeHost;
            this.nameParam = nameParam;
            this.doubleDecode = doubleDecode;
        }

        /** Умеет ли клиент принять один узел по глубокой ссылке. */
        public boolean acceptsNode() {
            return !nodeHost.isEmpty();
        }

        /** Есть ли у клиента такой пакет. */
        public boolean has(String pkg) {
            if (pkg == null) return false;
            for (String p : packages) {
                if (p.equals(pkg)) return true;
            }
            return false;
        }
    }

    public static final Client HIDDIFY = new Client("hiddify", "Hiddify",
            new String[] { "app.hiddify.com" },
            "https://github.com/hiddify/hiddify-app/releases",
            "hiddify", "install-config", "install-config", false, false);
    public static final Client V2RAYNG = new Client("v2rayng", "v2rayNG",
            new String[] { "com.v2ray.ang", "com.v2ray.ang.fdroid" },
            "https://github.com/2dust/v2rayNG/releases",
            "v2rayng", "install-sub", "install-config", false, true);
    public static final Client NEKOBOX = new Client("nekobox", "NekoBox",
            new String[] { "moe.nb4a" },
            "https://github.com/MatsuriDayo/NekoBoxForAndroid/releases",
            "sn", "subscription", "", true, false);
    public static final Client KARING = new Client("karing", "Karing",
            new String[] { "com.nebula.karing" },
            "https://github.com/KaringX/karing/releases",
            "karing", "install-config", "install-config", true, false);

    /** В порядке предпочтения: от самого простого к более тонким настройкам. */
    public static final List<Client> CLIENTS = Arrays.asList(HIDDIFY, V2RAYNG, NEKOBOX, KARING);

    /** Туннель включён и интернет через него идёт. */
    public static final int VPN_WORKS = 0;
    /** VPN-клиента на устройстве нет. */
    public static final int VPN_NO_CLIENT = 1;
    /** Клиент есть, туннель выключен. */
    public static final int VPN_TURN_ON = 2;
    /** Туннель включён, а интернет через него не идёт. */
    public static final int VPN_NO_INTERNET = 3;

    /** Клиент по id; null — такого нет. */
    public static Client byId(String id) {
        if (id == null) return null;
        for (Client c : CLIENTS) {
            if (c.id.equals(id)) return c;
        }
        return null;
    }

    /**
     * Какой клиент установлен: сначала тот, которым уже пользовались, потом
     * первый по списку. null — не установлен ни один.
     */
    public static Client pick(String preferredId, List<String> installedPackages) {
        if (installedPackages == null) return null;
        Client preferred = byId(preferredId);
        if (preferred != null && installed(preferred, installedPackages)) return preferred;
        for (Client c : CLIENTS) {
            if (installed(c, installedPackages)) return c;
        }
        return null;
    }

    private static boolean installed(Client client, List<String> packages) {
        for (String pkg : packages) {
            if (client.has(pkg)) return true;
        }
        return false;
    }

    /** Ссылка, которая добавляет подписку в клиент; "" — добавить нельзя. */
    public static String subLink(Client client, String url, String name) {
        if (client == null || url == null || url.trim().isEmpty()) return "";
        return link(client, client.subHost, url.trim(), name);
    }

    /** Ссылка, которая добавляет один узел (vless://…); "" — клиент так не умеет. */
    public static String nodeLink(Client client, String raw, String name) {
        if (client == null || !client.acceptsNode() || raw == null || raw.trim().isEmpty()) return "";
        return link(client, client.nodeHost, raw.trim(), name);
    }

    private static String link(Client client, String host, String target, String name) {
        // v2rayNG сначала декодирует параметр как часть адреса, а потом ещё раз
        // как форму — поэтому значение готовим заранее так, чтобы после двух
        // декодирований получился исходный адрес.
        String value = client.doubleDecode ? formEncode(target) : target;
        StringBuilder sb = new StringBuilder(client.scheme).append("://").append(host)
                .append("?url=").append(Urls.encodeComponent(value));
        String title = name == null ? "" : name.trim();
        if (!title.isEmpty()) {
            if (client.nameParam) sb.append("&name=").append(Urls.encodeComponent(title));
            else sb.append('#').append(Urls.encodeComponent(title));
        }
        return sb.toString();
    }

    /**
     * Кодирование значения как в java.net.URLEncoder: пробел → «+», остальное
     * — %XX. Нужно для второго декодирования в v2rayNG.
     */
    static String formEncode(String s) {
        return s == null ? "" : Urls.encodeComponent(s).replace("%20", "+");
    }

    /** Что делать дальше: по туннелю, ответам контрольных адресов и наличию клиента. */
    public static int decide(boolean tunnel, int controlOk, boolean hasClient) {
        if (tunnel) return controlOk > 0 ? VPN_WORKS : VPN_NO_INTERNET;
        return hasClient ? VPN_TURN_ON : VPN_NO_CLIENT;
    }

    /** Строка состояния VPN для панели. */
    public static String status(int decision, Client client, int controlOk, int controlTotal) {
        switch (decision) {
            case VPN_WORKS:
                return "✅ VPN-туннель включён" + (client == null ? "" : " (" + client.name + ")")
                        + " · интернет идёт: " + controlOk + " из " + controlTotal + " адресов";
            case VPN_NO_INTERNET:
                return "⚠ VPN-туннель включён, а интернет через него не идёт — смени узел в клиенте";
            case VPN_TURN_ON:
                return "VPN выключен — открой " + (client == null ? "VPN-клиент" : client.name)
                        + " и включи подключение";
            default:
                return "VPN-клиент не установлен — поставь Hiddify, v2rayNG, NekoBox или Karing (кнопки ниже)";
        }
    }

    /** Короткая строка состояния: что сейчас с VPN (без действий). */
    public static String state(int decision, Client client) {
        switch (decision) {
            case VPN_WORKS:
                return "VPN: подключён" + (client == null ? "" : " (" + client.name + ")");
            case VPN_NO_INTERNET:
                return "VPN: туннель включён, но интернет не идёт";
            case VPN_TURN_ON:
                return "VPN: выключен" + (client == null ? "" : " — включи в " + client.name);
            default:
                return "VPN: клиент не установлен";
        }
    }

    /** Короткая строка для шага «Включить всё»: что сделали и что осталось человеку. */
    public static String brief(int decision, Client client) {
        switch (decision) {
            case VPN_WORKS:
                return state(decision, client);
            case VPN_NO_INTERNET:
                return "VPN: туннель включён, но интернет не идёт — смени узел в клиенте";
            case VPN_TURN_ON:
                return "VPN: открыл " + (client == null ? "клиент" : client.name) + " — включи подключение там";
            default:
                return "VPN: клиент не установлен — открыл страницу Hiddify";
        }
    }
}
