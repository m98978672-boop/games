package com.antiblock.app.model;

/**
 * Один способ добраться до сервиса или ссылки: адрес, подпись и признак
 * «проверять не нужно» (схемы приложений и tg://-прокси со страницы не
 * проверяются — их живость гарантирует источник).
 */
public final class Method {

    public final String id;
    public final String label;
    public final String url;
    public final boolean noProbe;
    /** Что проверять вместо url (у ретранслятора — сам ретранслятор). */
    public final String probeUrl;

    public Method(String id, String label, String url) {
        this(id, label, url, false, null);
    }

    public Method(String id, String label, String url, boolean noProbe, String probeUrl) {
        this.id = id == null ? "" : id;
        this.label = label == null ? "" : label;
        this.url = url == null ? "" : url;
        this.noProbe = noProbe;
        this.probeUrl = probeUrl;
    }

    /** Адрес, который проверяем на живость. */
    public String probeTarget() {
        return probeUrl != null && !probeUrl.isEmpty() ? probeUrl : url;
    }

    @Override
    public String toString() {
        return label + " → " + url;
    }
}
