package com.antiblock.app.logic;

import com.antiblock.app.util.Json;
import com.antiblock.app.util.Urls;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Живые инстансы альтернативных клиентов YouTube: разбор списков, что
 * публикует CI, и выбор кандидатов для встроенного плеера.
 */
public final class InstanceLogic {

    private InstanceLogic() { }

    /** Что CI узнал про инстанс: сколько прямых потоков отдал и отдал ли HLS. */
    public static final class Caps {
        public final int p;
        public final boolean h;

        public Caps(int p, boolean h) {
            this.p = p;
            this.h = h;
        }
    }

    /** Списки инстансов и их источник. */
    public static final class Instances {
        public final List<String> inv;
        public final List<String> piped;
        public final List<String> apis;
        public final Map<String, Caps> caps;
        /** ci | api | cache | fallback. */
        public final String src;

        public Instances(List<String> inv, List<String> piped, List<String> apis, Map<String, Caps> caps, String src) {
            this.inv = inv;
            this.piped = piped;
            this.apis = apis;
            this.caps = caps;
            this.src = src;
        }
    }

    /** Список адресов: строки или объекты {url}; только https, без повторов по хосту. */
    public static List<String> normList(Json.Value list) {
        List<String> out = new ArrayList<String>();
        if (list == null || !list.isArray()) return out;
        Set<String> seen = new HashSet<String>();
        for (Json.Value item : list.items()) {
            if (item == null) continue;
            String raw = item.isObject() ? PlayerLogic.text(item.get("url")) : PlayerLogic.text(item);
            if (raw.isEmpty()) continue;
            String u = raw.trim().replaceFirst("/+$", "");
            Urls.Parsed p = Urls.parse(u);
            if (p == null || !"https".equals(p.scheme)) continue;
            if (seen.contains(p.hostPort)) continue;
            seen.add(p.hostPort);
            out.add(u);
        }
        return out;
    }

    /**
     * instances.json → player: { «адрес»: { p, h } }. Принимает и весь файл
     * (поле player), и саму таблицу.
     */
    public static Map<String, Caps> normCaps(Json.Value data) {
        Map<String, Caps> out = new LinkedHashMap<String, Caps>();
        Json.Value player = data == null ? null : data.get("player");
        if (player == null || !player.isObject()) player = data;
        if (player == null || !player.isObject()) return out;
        for (String key : player.keys()) {
            List<String> norm = normList(Json.array().add(key));
            Json.Value v = player.get(key);
            if (norm.isEmpty() || v == null || !v.isObject()) continue;
            int p = (int) PlayerLogic.num(v.get("p"));
            Json.Value h = v.get("h");
            out.put(norm.get(0), new Caps(Math.max(0, p), h != null && h.isBoolean() && h.asBoolean(false)));
        }
        return out;
    }

    /** Публичный API api.invidious.io → до шести живых инстансов. */
    public static List<String> fromInvidiousApi(Json.Value data) {
        List<Json.Value> metas = new ArrayList<Json.Value>();
        if (data != null && data.isArray()) {
            for (Json.Value x : data.items()) {
                if (x != null && x.isArray()) metas.add(x.at(1));
                else metas.add(x);
            }
        } else if (data != null && data.isObject()) {
            for (String k : data.keys()) metas.add(data.get(k));
        }
        Set<String> seen = new HashSet<String>();
        List<Object[]> rows = new ArrayList<Object[]>();
        for (Json.Value m : metas) {
            if (m == null || !m.isObject()) continue;
            String type = PlayerLogic.text(m.get("type"));
            if (!type.isEmpty() && !"https".equals(type)) continue;
            String u = PlayerLogic.text(m.get("uri"));
            if (u.isEmpty()) u = PlayerLogic.text(m.get("url"));
            if (u.isEmpty()) u = PlayerLogic.text(m.get("address"));
            if (u.isEmpty()) continue;
            u = u.trim().replaceFirst("/+$", "");
            Urls.Parsed parsed = Urls.parse(u);
            if (parsed == null || !"https".equals(parsed.scheme)) continue;
            if (seen.contains(parsed.hostPort)) continue;
            seen.add(parsed.hostPort);
            Json.Value mon = m.get("monitor");
            if (mon != null && mon.isObject()) {
                // Монитор API знает, лежит ли инстанс прямо сейчас — не тратим на него запросы.
                Json.Value down = mon.get("down");
                if (down != null && down.isBoolean() && down.asBoolean(false)) continue;
                Json.Value status = mon.get("last_status");
                if (status != null && status.isNumber() && status.asNumber(0.0) >= 400.0) continue;
            }
            double uptime = mon != null && mon.isObject() ? PlayerLogic.num(mon.get("uptime")) : 0.0;
            rows.add(new Object[] { u, Double.valueOf(uptime) });
        }
        Collections.sort(rows, new Comparator<Object[]>() {
            @Override
            public int compare(Object[] a, Object[] b) {
                return Double.compare(((Double) b[1]).doubleValue(), ((Double) a[1]).doubleValue());
            }
        });
        List<String> out = new ArrayList<String>();
        for (int i = 0; i < Math.min(6, rows.size()); i++) out.add((String) rows.get(i)[0]);
        return out;
    }

    private static int rank(PlayerLogic.Candidate c, Map<String, Caps> caps) {
        Caps cap = caps.get(c.base);
        if (cap == null) return 1;
        return cap.p > 0 ? 0 : (cap.h ? 1 : 2);
    }

    /**
     * Кандидаты для плеера по убыванию надёжности: сначала те, кто реально
     * отдавал потоки (данные CI), потом неизвестные, в конце — те, у кого
     * потоков не оказалось. Прошлый источник, который уже отдал видео с этой
     * сети, пробуем первым.
     */
    public static List<PlayerLogic.Candidate> rankCandidates(List<String> inv, List<String> apis,
                                                             Map<String, Caps> caps, boolean forVideo,
                                                             String prevKind, String prevBase, long prevTs, long now) {
        final List<PlayerLogic.Candidate> out = new ArrayList<PlayerLogic.Candidate>();
        if (inv != null) {
            for (int i = 0; i < Math.min(3, inv.size()); i++) {
                out.add(new PlayerLogic.Candidate(PlayerLogic.KIND_INVIDIOUS, inv.get(i)));
            }
        }
        if (apis != null) {
            for (int i = 0; i < Math.min(4, apis.size()); i++) {
                out.add(new PlayerLogic.Candidate(PlayerLogic.KIND_PIPED, apis.get(i)));
            }
        }
        final Map<String, Caps> byBase = caps != null ? caps : new LinkedHashMap<String, Caps>();
        final List<Integer> order = new ArrayList<Integer>();
        for (int i = 0; i < out.size(); i++) order.add(Integer.valueOf(i));
        Collections.sort(order, new Comparator<Integer>() {
            @Override
            public int compare(Integer a, Integer b) {
                int ra = rank(out.get(a.intValue()), byBase);
                int rb = rank(out.get(b.intValue()), byBase);
                return ra != rb ? ra - rb : a.intValue() - b.intValue();
            }
        });
        List<PlayerLogic.Candidate> list = new ArrayList<PlayerLogic.Candidate>();
        for (Integer i : order) list.add(out.get(i.intValue()));
        // Для видео: у кого по данным CI нет ни прямых потоков, ни HLS — не трогаем, пока есть другие.
        if (forVideo) {
            boolean hasGood = false;
            for (PlayerLogic.Candidate c : list) {
                if (rank(c, byBase) < 2) {
                    hasGood = true;
                    break;
                }
            }
            if (hasGood) {
                List<PlayerLogic.Candidate> good = new ArrayList<PlayerLogic.Candidate>();
                for (PlayerLogic.Candidate c : list) {
                    if (rank(c, byBase) < 2) good.add(c);
                }
                list = good;
            }
        }
        if (prevBase != null && !prevBase.isEmpty() && now - prevTs >= 0L && now - prevTs < 12L * 3600L * 1000L) {
            for (int i = 1; i < list.size(); i++) {
                PlayerLogic.Candidate c = list.get(i);
                if (c.base.equals(prevBase) && c.kind.equals(prevKind)) {
                    list.remove(i);
                    list.add(0, c);
                    break;
                }
            }
        }
        return list;
    }

    /** Поле ответа https://1.1.1.1/cdn-cgi/trace (строки «ключ=значение»). */
    public static String traceField(String trace, String name) {
        if (trace == null) return "";
        String value = "";
        for (String line : trace.split("\n")) {
            int i = line.indexOf('=');
            if (i <= 0) continue;
            if (line.substring(0, i).trim().equals(name)) value = line.substring(i + 1).trim();
        }
        return value;
    }
}
