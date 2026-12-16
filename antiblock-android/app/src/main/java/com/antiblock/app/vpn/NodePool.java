package com.antiblock.app.vpn;

import android.util.Log;

import com.antiblock.app.data.Store;
import com.antiblock.app.logic.MethodLogic;
import com.antiblock.app.logic.SubsLogic;
import com.antiblock.app.logic.Tasks;
import com.antiblock.app.logic.TunnelLogic;
import com.antiblock.app.logic.VlessLogic;
import com.antiblock.app.net.Http;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Откуда встроенный VPN берёт узлы. Пользователь ничего не вставляет: списки
 * скачиваются сами, из них берутся узлы, которые приложение умеет поднять
 * (VLESS с обычным TLS, транспорт TCP или WebSocket).
 *
 * Порядок источников: сначала то, что уже есть на телефоне (кэш прошлой
 * загрузки и снимок списков в самом приложении), потом — свежие списки из
 * сети. В «белом списке» GitHub и CDN закрыты, поэтому у каждого списка три
 * пути: напрямую, через ретранслятор и через Яндекс.
 */
public final class NodePool {

    private NodePool() { }

    private static final String TAG = "AntiblockVpn";
    private static final String K_CACHE = "tunnel_nodes";
    private static final String K_SEED_BAD = "tunnel_seed_bad";
    /** Больше этого кандидатов не держим: проверять дольше, чем подключиться. */
    private static final int MAX_TARGETS = 48;
    /** Сколько ждём все списки разом. */
    private static final long FETCH_BUDGET_MS = 22_000L;
    /** Встроенный снимок, который не прошёл проверку, не трогаем полдня. */
    private static final long SEED_BAD_MS = 12L * 3600L * 1000L;

    /** Узел-кандидат и откуда он взят. */
    public static final class Target {
        public final VlessLogic.Node node;
        public final String source;

        Target(VlessLogic.Node node, String source) {
            this.node = node;
            this.source = source;
        }
    }

    /** Что скачали: кандидаты и сколько узлов было в списках всего. */
    public static final class Result {
        public final List<Target> targets;
        public final int total;
        public final String from;

        Result(List<Target> targets, int total, String from) {
            this.targets = targets;
            this.total = total;
            this.from = from;
        }
    }

    /** Узлы, которые уже есть на телефоне: кэш и встроенный снимок. */
    public static Result cached(Store store) {
        List<VlessLogic.Node> nodes = new ArrayList<VlessLogic.Node>();
        Map<String, String> sources = new LinkedHashMap<String, String>();
        int total = 0;
        String cache = store.read(K_CACHE);
        if (cache != null && !cache.isEmpty()) {
            VlessLogic.Parsed parsed = VlessLogic.parse(cache);
            total += parsed.nodes.size();
            collect(parsed, "кэш", nodes, sources);
        }
        if (!seedBad(store)) {
            StringBuilder seed = new StringBuilder();
            for (String link : SubsLogic.SEED) seed.append(link).append('\n');
            VlessLogic.Parsed parsed = VlessLogic.parse(seed.toString());
            total += parsed.nodes.size();
            collect(parsed, "встроенный список", nodes, sources);
        }
        return new Result(limit(targets(nodes, sources)), total, "кэш");
    }

    /** Свежие списки из сети. Всё, что скачалось, кладётся в кэш. */
    public static Result fetch(Store store, MethodLogic.Relay relay) {
        final String[][] sources = SubsLogic.TUNNEL_SOURCES;
        final List<VlessLogic.Node> nodes = new ArrayList<VlessLogic.Node>();
        final Map<String, String> byKey = new LinkedHashMap<String, String>();
        final int[] total = new int[1];
        final Object lock = new Object();
        Tasks.Latch latch = new Tasks.Latch(sources.length);
        ExecutorService pool = Executors.newFixedThreadPool(sources.length);
        for (final String[] source : sources) {
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        String text = download(source, relay);
                        if (text == null) return;
                        VlessLogic.Parsed parsed = VlessLogic.parse(text);
                        synchronized (lock) {
                            total[0] += parsed.nodes.size();
                            collect(parsed, source[0], nodes, byKey);
                        }
                    } catch (RuntimeException e) {
                        Log.w(TAG, "источник «" + source[0] + "» не разобрался: " + e);
                    } finally {
                        latch.done();
                    }
                }
            });
        }
        latch.await(FETCH_BUDGET_MS);
        pool.shutdownNow();
        int all;
        List<Target> out;
        synchronized (lock) {
            all = total[0];
            out = targets(nodes, byKey);
            if (!out.isEmpty()) {
                StringBuilder sb = new StringBuilder();
                for (Target t : out) sb.append(t.node.raw).append('\n');
                store.write(K_CACHE, sb.toString());
            }
        }
        return new Result(limit(out), all, "сеть");
    }

    /** Встроенный снимок не прошёл проверку — не тратим на него время снова. */
    public static void markSeedBad(Store store) {
        store.write(K_SEED_BAD, Long.toString(System.currentTimeMillis()));
    }

    /** Сбросить пометку: пользователь попросил перепроверить всё. */
    public static void resetSeed(Store store) {
        store.remove(K_SEED_BAD);
    }

    private static boolean seedBad(Store store) {
        String raw = store.read(K_SEED_BAD);
        if (raw == null || raw.isEmpty()) return false;
        try {
            long at = Long.parseLong(raw.trim());
            return System.currentTimeMillis() - at < SEED_BAD_MS;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /** Скачать один список: напрямую, через ретранслятор, через Яндекс. */
    private static String download(String[] source, MethodLogic.Relay relay) {
        for (int i = 1; i < source.length; i++) {
            String text = Http.text(source[i], 3500);
            if (hasNodes(text)) return text;
        }
        if (relay != null && relay.enabled) {
            String text = Http.text(relay.wrap(source[1]), 6000);
            if (hasNodes(text)) return text;
        }
        String page = Http.textAny(SubsLogic.yandexMirror(source[1]), 6000, 2 * 1024 * 1024);
        if (page != null) {
            String links = TunnelLogic.extractLinks(page);
            if (hasNodes(links)) return links;
        }
        return null;
    }

    private static boolean hasNodes(String text) {
        return text != null && !VlessLogic.parse(text).nodes.isEmpty();
    }

    private static void collect(VlessLogic.Parsed parsed, String source, List<VlessLogic.Node> nodes,
                                Map<String, String> byKey) {
        for (VlessLogic.Node n : parsed.nodes) {
            if (!TunnelLogic.supported(n)) continue;
            String key = TunnelLogic.key(n);
            if (byKey.containsKey(key)) continue;
            byKey.put(key, source);
            nodes.add(n);
        }
    }

    /** Кандидаты без повторов, лучшие — первыми. */
    private static List<Target> targets(List<VlessLogic.Node> nodes, Map<String, String> byKey) {
        List<VlessLogic.Node> usable = TunnelLogic.usable(nodes);
        List<Target> out = new ArrayList<Target>(usable.size());
        for (VlessLogic.Node n : usable) {
            String source = byKey.get(TunnelLogic.key(n));
            out.add(new Target(n, source == null ? "" : source));
        }
        return out;
    }

    private static List<Target> limit(List<Target> targets) {
        if (targets.size() <= MAX_TARGETS) return targets;
        return new ArrayList<Target>(targets.subList(0, MAX_TARGETS));
    }

}
