package com.antiblock.app.model;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Сервис из каталога: способы доступа в порядке приоритета, схемы запуска
 * установленного приложения и подсказки. Свои сервисы пользователя — такие же
 * объекты, только с custom = true.
 */
public final class Service {

    public final String id;
    public final String name;
    public final String icon;
    /** Схемы запуска приложения на Android. */
    public final List<String> appAndroid = new ArrayList<String>();
    /** Схемы, годные для любой платформы. */
    public final List<String> appAny = new ArrayList<String>();
    /** Динамические способы: «invidious», «piped». */
    public final List<String> dynamicInstances = new ArrayList<String>();
    /** Подгружать ли автопрокси Telegram. */
    public boolean dynamicProxies;
    /** Предлагать ли ретранслятор последним способом. */
    public boolean relay = true;
    public boolean custom;
    /** Обычная подсказка на карточке. */
    public String hint = "";
    /** Подсказка «открывается, но медленно» — с адресами прямо в тексте. */
    public String slowHint = "";
    public final List<Method> methods = new ArrayList<Method>();

    public Service(String id, String name, String icon) {
        this.id = id == null ? "" : id;
        this.name = name == null ? "" : name;
        this.icon = icon == null || icon.isEmpty() ? "🌐" : icon;
    }

    public Service apps(String... schemes) {
        appAndroid.addAll(Arrays.asList(schemes));
        return this;
    }

    public Service anyApps(String... schemes) {
        appAny.addAll(Arrays.asList(schemes));
        return this;
    }

    public Service dynamic(String... kinds) {
        dynamicInstances.addAll(Arrays.asList(kinds));
        return this;
    }

    public Service proxies() {
        dynamicProxies = true;
        return this;
    }

    public Service noRelay() {
        relay = false;
        return this;
    }

    public Service hint(String text) {
        hint = text == null ? "" : text;
        return this;
    }

    public Service slowHint(String text) {
        slowHint = text == null ? "" : text;
        return this;
    }

    public Service method(String id, String label, String url) {
        methods.add(new Method(id, label, url));
        return this;
    }

    /** Свой сервис пользователя: список адресов в порядке приоритета. */
    public static Service custom(String id, String name, String icon, List<String> urls) {
        Service s = new Service(id, name, icon);
        s.custom = true;
        for (int i = 0; i < urls.size(); i++) {
            String url = urls.get(i);
            String label = url.replaceFirst("(?i)^https?://", "").split("/")[0];
            s.method(id + "-" + i, label, url);
        }
        return s;
    }

    /** Схемы запуска приложения для платформы: сначала свои, потом общие. */
    public List<String> schemes(String platform) {
        List<String> out = new ArrayList<String>();
        if ("android".equals(platform)) out.addAll(appAndroid);
        for (String s : appAny) {
            if (!out.contains(s)) out.add(s);
        }
        return out;
    }
}
