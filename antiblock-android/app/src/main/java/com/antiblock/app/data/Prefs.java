package com.antiblock.app.data;

import com.antiblock.app.logic.Catalog;
import com.antiblock.app.logic.MethodLogic;
import com.antiblock.app.util.Json;

import java.util.ArrayList;
import java.util.List;

/**
 * Настройки приложения. Те же, что были на странице: сначала пробовать
 * приложение, таймаут проверки, свои MTProto-прокси, ретранслятор.
 */
public final class Prefs {

    private static final String KEY = "prefs";

    /** Сначала пробовать установленное приложение. */
    public volatile boolean appFirst = true;
    /** Спрашивать, чем открыть (выбор браузера), вместо браузера по умолчанию. */
    public volatile boolean chooser = false;
    /** Проверять способы автоматически при запуске. */
    public volatile boolean autoCheck = true;
    /** Ссылки на видео YouTube сначала пробовать во встроенном плеере. */
    public volatile boolean playerFirst = true;
    /** Таймаут проверки способа, секунд (2–15). */
    public volatile int timeout = 5;
    /** Любимый сервис: кнопка в шапке. */
    public volatile String fav = "";
    /** Свои MTProto-прокси для Telegram. */
    public final List<String> proxies = new ArrayList<String>();
    /** Адрес ретранслятора; пустая строка — выключен. */
    public volatile String relay = Catalog.DEFAULT_RELAY_BASE;
    /** VPN-клиент, которым пользовались в прошлый раз (id из VpnLogic); "" — не выбран. */
    public volatile String vpnClient = "";

    public static Prefs load(Store store) {
        Prefs p = new Prefs();
        Json.Value v = parse(store.read(KEY));
        if (v == null || !v.isObject()) return p;
        p.appFirst = bool(v.get("appFirst"), p.appFirst);
        p.chooser = bool(v.get("chooser"), p.chooser);
        p.autoCheck = bool(v.get("autoCheck"), p.autoCheck);
        p.playerFirst = bool(v.get("playerFirst"), p.playerFirst);
        p.timeout = clampTimeout((int) num(v.get("timeout"), p.timeout));
        Json.Value fav = v.get("fav");
        if (fav != null && fav.isString()) p.fav = fav.asString("");
        Json.Value relay = v.get("relay");
        if (relay != null && relay.isString()) p.relay = relay.asString("").trim();
        Json.Value vpnClient = v.get("vpnClient");
        if (vpnClient != null && vpnClient.isString()) p.vpnClient = vpnClient.asString("").trim();
        Json.Value proxies = v.get("proxies");
        if (proxies != null && proxies.isArray()) {
            for (Json.Value x : proxies.items()) {
                if (x != null && x.isString() && !x.asString("").trim().isEmpty()) {
                    p.proxies.add(x.asString("").trim());
                }
            }
        }
        return p;
    }

    public void save(Store store) {
        Json.Value v = Json.object()
                .put("appFirst", appFirst)
                .put("chooser", chooser)
                .put("autoCheck", autoCheck)
                .put("playerFirst", playerFirst)
                .put("timeout", timeout)
                .put("fav", fav)
                .put("relay", relay)
                .put("vpnClient", vpnClient);
        Json.Value list = Json.array();
        for (String proxy : proxies) list.add(proxy);
        v.put("proxies", list);
        store.write(KEY, Json.stringify(v));
    }

    /** Таймаут проверки в миллисекундах. */
    public int timeoutMs() {
        return clampTimeout(timeout) * 1000;
    }

    public MethodLogic.Relay relay() {
        return new MethodLogic.Relay(relay, Catalog.RELAY_KEY);
    }

    public static int clampTimeout(int seconds) {
        return Math.min(15, Math.max(2, seconds));
    }

    private static Json.Value parse(String text) {
        return text == null ? null : Json.parseOrNull(text);
    }

    private static boolean bool(Json.Value v, boolean def) {
        return v != null && v.isBoolean() ? v.asBoolean(def) : def;
    }

    private static double num(Json.Value v, double def) {
        return v != null && v.isNumber() ? v.asNumber(def) : def;
    }
}
