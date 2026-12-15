package com.antiblock.app.logic;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Диагностика сети: строки результатов и вывод.
 *
 * Отвечает на вопрос «а блокировка точно где?»: прямые запросы к ключевым
 * адресам, шифрованный DNS (DoH), скорость CDN YouTube и включён ли VPN.
 * Чистая логика: сами запросы делает движок.
 */
public final class DiagLogic {

    private DiagLogic() { }

    public static final int NEUTRAL = 0;
    public static final int OK = 1;
    public static final int BAD = 2;
    public static final int WARN = 3;

    /** Строка результата. */
    public static final class Line {
        public final String text;
        public final int level;

        Line(String text, int level) {
            this.text = text;
            this.level = level;
        }
    }

    /** Что показать после диагностики. */
    public static final class Report {
        public final List<Line> lines = new ArrayList<Line>();
        public String netLine = "";
        public String verdict = "";
        public int verdictLevel = NEUTRAL;
    }

    public static Line direct(String label, boolean ok) {
        return new Line((ok ? "🟢 " : "🔴 ") + "напрямую: " + label, ok ? OK : BAD);
    }

    public static Line relay(boolean ok) {
        return new Line((ok ? "🟢 " : "🔴 ") + "ретранслятор (Supabase): " + (ok ? "доступен" : "недоступен"),
                ok ? OK : BAD);
    }

    /** Скорость CDN YouTube по времени загрузки картинки: <0.8 с быстро, >2.5 с — троттлинг. */
    public static Line ytSpeed(List<Long> times, int samples) {
        if (times == null || times.isEmpty()) {
            return new Line("🐢 YouTube CDN (i.ytimg.com) недоступен — видео пойдёт через альтернативные клиенты "
                    + "(Piped/Invidious) или ретранслятор", BAD);
        }
        List<Long> sorted = new ArrayList<Long>(times);
        Collections.sort(sorted);
        long median = sorted.get(sorted.size() / 2);
        boolean fast = median < 800L;
        boolean mid = median < 2500L;
        String text = "🐢 скорость YouTube CDN: " + median + " мс — "
                + (fast ? "🟢 быстро" : mid ? "🟡 средне" : "🔴 медленно — признаки троттлинга провайдера")
                + (times.size() < samples ? " (" + (samples - times.size()) + " сэмпла без ответа)" : "");
        return new Line(text, fast ? OK : mid ? NEUTRAL : BAD);
    }

    /** tunnel — включён ли на устройстве VPN-туннель. */
    public static Line vpn(boolean tunnel) {
        return new Line(tunnel ? "🛡 VPN: туннель включён — трафик идёт через VPN-клиент"
                        : "🛡 VPN: выключен — включи в VPN-клиенте (панель «VPN в один тап» в разделе «Сервисы»)",
                tunnel ? OK : NEUTRAL);
    }

    public static Line doh(List<String> workingProviders) {
        if (workingProviders == null || workingProviders.isEmpty()) {
            return new Line("🔴 шифрованный DNS (DoH) не ответил ни один", BAD);
        }
        StringBuilder sb = new StringBuilder("🟢 шифрованный DNS (DoH) отвечает: ");
        for (int i = 0; i < workingProviders.size(); i++) {
            if (i > 0) sb.append(", ");
            sb.append(workingProviders.get(i));
        }
        return new Line(sb.toString(), OK);
    }

    public static Line dohExample(String domain, String ip) {
        return new Line("пример ответа DoH: " + domain + " → " + ip, NEUTRAL);
    }

    /**
     * Вывод по комбинации ответов. relayOk == null — ретранслятор не настроен.
     */
    public static void verdict(Report report, boolean online, boolean anyDirect, boolean anyDoh, Boolean relayOk) {
        String relayHint = relayOk != null && relayOk
                ? " Ретранслятор (Supabase) доступен — «Антиблок» попробует открыть через него автоматически." : "";
        if (!online) {
            report.verdict = "Устройство офлайн — проверь Wi-Fi/мобильные данные и повтори диагностику.";
            report.verdictLevel = BAD;
        } else if (anyDirect) {
            report.verdict = "✅ Прямо сейчас часть ключевых адресов доступна напрямую — «Антиблок» откроет рабочий "
                    + "способ сам. Если какой-то сервис не открывается, нажми «Открыть автоматически»: неподходящие "
                    + "способы будут пропущены. Если сервис (особенно YouTube) открывается, но работает медленно — "
                    + "это плановое замедление провайдером (ТСПУ): веб-способы скорость не чинят, поможет VPN-клиент "
                    + "с подпиской или свой VPN; подробности — по подсказке «🐢 Открывается, но медленно?» на карточке.";
            report.verdictLevel = OK;
        } else if (anyDoh) {
            report.verdict = "⚠️ Прямые подключения не работают, а шифрованный DNS отвечает — очень похоже на "
                    + "подмену/блокировку DNS или доменов. Что делает это чаще всего: провайдер режет адреса. "
                    + "Free-решения: (1) сменить DNS (инструкция ниже), (2) VPN-клиент с подпиской — панель "
                    + "«VPN в один тап» в разделе «Сервисы», (3) свой VPN — раздел «Свой VPN»." + relayHint;
            report.verdictLevel = WARN;
        } else {
            report.verdict = "❌ И прямые подключения, и шифрованный DNS недоступны — сеть сильно ограничена или "
                    + "лежит. Попробуй мобильный интернет (иногда он идёт в обход), VPN-клиент с подпиской "
                    + "(раздел «Сервисы») или Tor Browser (см. раздел «Инструменты»)." + relayHint;
            report.verdictLevel = BAD;
        }
    }

    /** Разбор ответа DoH: первый A-запись (type == 1) или null. */
    public static String dohAnswer(com.antiblock.app.util.Json.Value data) {
        if (data == null) return null;
        com.antiblock.app.util.Json.Value answer = data.get("Answer");
        if (answer == null || !answer.isArray()) return null;
        for (com.antiblock.app.util.Json.Value a : answer.items()) {
            if (a == null) continue;
            com.antiblock.app.util.Json.Value type = a.get("type");
            if (type == null || !type.isNumber() || type.asNumber(0.0) != 1.0) continue;
            String ip = PlayerLogic.text(a.get("data"));
            if (!ip.isEmpty()) return ip;
        }
        return null;
    }
}
