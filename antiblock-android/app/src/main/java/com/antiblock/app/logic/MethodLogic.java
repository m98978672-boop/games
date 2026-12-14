package com.antiblock.app.logic;

import com.antiblock.app.model.Method;
import com.antiblock.app.model.Service;
import com.antiblock.app.util.Json;
import com.antiblock.app.util.Urls;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Сборка списка способов для карточки сервиса: автопрокси Telegram, свои
 * прокси, кнопка приложения, живые инстансы YouTube и ретранслятор последним.
 * Чистая логика без сети — на вход подаются уже загруженные списки.
 */
public final class MethodLogic {

    private MethodLogic() { }

    public static final String RELAY_LABEL = "Ретранслятор (Supabase) — крайний случай";

    /** MTProto-прокси Telegram. */
    public static final class Proxy {
        public final String server;
        public final int port;
        public final String secret;
        /** «web» — WEB-прокси (трафик как у обычного HTTPS-сайта); иначе обычный MTProto. */
        public final String type;
        /** Измеренная задержка, мс (0 — неизвестна). */
        public final int ms;
        /** Источник: «seed» — встроенный аварийный список. */
        public final String src;

        public Proxy(String server, int port, String secret, String type, int ms, String src) {
            this.server = server == null ? "" : server;
            this.port = port;
            this.secret = secret == null ? "" : secret;
            this.type = type == null ? "" : type;
            this.ms = ms;
            this.src = src == null ? "" : src;
        }
    }

    /** Ретранслятор: пустой адрес — выключен. */
    public static final class Relay {
        public final boolean enabled;
        public final String base;
        public final String key;

        public Relay(String base, String key) {
            String b = base == null ? "" : base.trim().replaceFirst("\\?.*$", "").replaceFirst("/+$", "");
            this.base = b;
            this.enabled = !b.isEmpty();
            this.key = key == null ? "" : key;
        }

        public String wrap(String target) {
            return base + "?key=" + Urls.encodeComponent(key) + "&url=" + Urls.encodeComponent(target);
        }
    }

    /**
     * Способы сервиса в порядке приоритета.
     *
     * @param autoProxies автопрокси из proxies.json (или кэша)
     * @param userProxies свои MTProto-ссылки из настроек
     * @param invidious   живые инстансы Invidious
     * @param piped       живые фронтенды Piped
     * @param platform    «android» на телефоне
     */
    public static List<Method> forService(Service svc, List<Proxy> autoProxies, List<String> userProxies,
                                           List<String> invidious, List<String> piped, Relay relay, String platform) {
        List<Method> methods = new ArrayList<Method>(svc.methods);
        boolean telegram = "telegram".equals(svc.id);

        // Автопрокси встают в самый верх, но ниже пользовательских (те добавляются позже и окажутся первыми).
        if (svc.dynamicProxies && autoProxies != null) {
            List<Proxy> mt = new ArrayList<Proxy>();
            List<Proxy> web = new ArrayList<Proxy>();
            for (Proxy p : autoProxies) {
                if ("web".equals(p.type)) {
                    if (web.size() < 2) web.add(p);
                } else if (mt.size() < 4) {
                    mt.add(p);
                }
            }
            List<Proxy> picked = new ArrayList<Proxy>(mt);
            picked.addAll(web);
            for (int i = picked.size() - 1; i >= 0; i--) {
                Proxy p = picked.get(i);
                boolean isWeb = "web".equals(p.type);
                int number = i < mt.size() ? i + 1 : 0;
                Map<String, String> q = new LinkedHashMap<String, String>();
                q.put("server", p.server);
                // У WEB-прокси порт фиксированный (443) — в ссылку не пишется.
                if (!isWeb) q.put("port", Integer.toString(p.port));
                q.put("secret", p.secret);
                String msSuffix = p.ms > 0 ? " (≈" + p.ms + " мс)" : "";
                String seedSuffix = "seed".equals(p.src) ? " · резервный встроенный список" : "";
                String label = isWeb
                        ? "WEB-proxy — трафик как у обычного HTTPS-сайта (экспериментально)"
                        : "Автопрокси №" + number + " — тап, затем «Подключить» в Telegram" + msSuffix + seedSuffix;
                methods.add(0, new Method("auto-proxy-" + i, label,
                        "tg://" + (isWeb ? "webproxy?" : "proxy?") + Urls.formEncode(q), true, null));
            }
        }

        int userCount = 0;
        if (telegram && userProxies != null) {
            for (int i = 0; i < userProxies.size(); i++) {
                String url = userProxies.get(i);
                if (url == null || url.trim().isEmpty()) continue;
                methods.add(0, new Method("proxy-" + i, "MTProto-прокси " + (userCount + 1) + " (откроется в приложении)",
                        url.trim(), true, null));
                userCount++;
            }
        }

        // Приложение — явная кнопка в списке способов: на случай, когда автопуть его пропустил.
        List<String> appUrls = svc.schemes(platform);
        if (!appUrls.isEmpty()) {
            methods.add(Math.min(userCount, methods.size()),
                    new Method("app", "Приложение " + svc.name + " (если установлено)", appUrls.get(0), true, null));
        }

        // Альтернативные клиенты YouTube: живые инстансы Invidious и Piped.
        if (svc.dynamicInstances.contains("invidious") && invidious != null) {
            for (int i = 0; i < Math.min(4, invidious.size()); i++) {
                methods.add(new Method("inv-" + i, "Альтернативный клиент YouTube №" + (i + 1) + " (Invidious)", invidious.get(i)));
            }
        }
        if (svc.dynamicInstances.contains("piped") && piped != null) {
            for (int i = 0; i < Math.min(4, piped.size()); i++) {
                methods.add(new Method("piped-" + i, "Альтернативный клиент YouTube №" + (i + 1) + " (Piped)", piped.get(i)));
            }
        }

        // Ретранслятор — всегда последний. Точка у него означает «ретранслятор жив», а не «цель доступна».
        if (svc.relay && relay != null && relay.enabled) {
            for (Method m : methods) {
                if (!m.noProbe) {
                    methods.add(new Method("relay", RELAY_LABEL, relay.wrap(m.url), false, relay.base));
                    break;
                }
            }
        }
        return methods;
    }

    /**
     * Свой MTProto-прокси в единый вид «tg://proxy?…». Принимает ссылки
     * tg://proxy, tg://webproxy и их веб-версии t.me / telegram.me.
     * Пустая строка — ссылка не похожа на прокси или в ней не хватает полей.
     */
    public static String normUserProxy(String raw) {
        String s = raw == null ? "" : raw.trim();
        int q = s.indexOf('?');
        if (q < 0) return "";
        String head = s.substring(0, q).toLowerCase(java.util.Locale.US);
        String kind;
        if ("tg://proxy".equals(head)) kind = "proxy";
        else if ("tg://webproxy".equals(head)) kind = "webproxy";
        else if ("https://t.me/proxy".equals(head) || "http://t.me/proxy".equals(head)
                || "https://telegram.me/proxy".equals(head)) kind = "proxy";
        else if ("https://t.me/webproxy".equals(head) || "https://telegram.me/webproxy".equals(head)) kind = "webproxy";
        else return "";
        Urls.Query params = Urls.query(s.substring(q + 1));
        String server = params.get("server");
        String secret = params.get("secret");
        String port = params.get("port");
        if (server == null || server.trim().isEmpty() || secret == null || secret.trim().isEmpty()) return "";
        Map<String, String> out = new LinkedHashMap<String, String>();
        out.put("server", server.trim());
        if ("proxy".equals(kind)) {
            if (port == null || !port.trim().matches("\\d{1,5}")) return "";
            int n = Integer.parseInt(port.trim());
            if (n < 1 || n > 65535) return "";
            out.put("port", Integer.toString(n));
        }
        out.put("secret", secret.trim());
        return "tg://" + kind + "?" + Urls.formEncode(out);
    }

    /** Встроенный аварийный список прокси. */
    public static List<Proxy> seedProxies() {
        List<Proxy> out = new ArrayList<Proxy>();
        for (String rec : Catalog.FALLBACK_PROXY_SEEDS) {
            String[] parts = rec.split("\\|");
            if (parts.length < 3) continue;
            if (parts[0].isEmpty() || !parts[2].matches("^[0-9a-fA-F]{32,}$")) continue;
            int port;
            try {
                port = Integer.parseInt(parts[1]);
            } catch (NumberFormatException e) {
                continue;
            }
            out.add(new Proxy(parts[0], port, parts[2], "", 0, parts.length > 3 ? parts[3] : "seed"));
        }
        return out;
    }

    /** Прокси из proxies.json: массив или объект с полем proxies. */
    public static List<Proxy> normProxies(Json.Value data) {
        List<Proxy> out = new ArrayList<Proxy>();
        if (data == null) return out;
        Json.Value list = data.isArray() ? data : data.get("proxies");
        if (list == null || !list.isArray()) return out;
        for (Json.Value p : list.items()) {
            if (p == null || !p.isObject()) continue;
            String server = PlayerLogic.text(p.get("server"));
            String secret = PlayerLogic.text(p.get("secret"));
            if (server.isEmpty() || secret.isEmpty()) continue;
            int port = (int) PlayerLogic.num(p.get("port"));
            if (port <= 0) continue;
            out.add(new Proxy(server, port, secret, PlayerLogic.text(p.get("type")),
                    (int) PlayerLogic.num(p.get("ms")), PlayerLogic.text(p.get("src"))));
        }
        return out;
    }
}
