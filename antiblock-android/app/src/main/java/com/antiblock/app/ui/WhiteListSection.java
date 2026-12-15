package com.antiblock.app.ui;

import android.content.Context;
import android.util.Log;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.MainActivity;
import com.antiblock.app.logic.VlessLogic;
import com.antiblock.app.logic.WhiteListLogic;

import java.util.List;

/**
 * Раздел «Белый список»: что открыто в сети прямо сейчас и какие узлы уже
 * готового VPN через неё пройдут.
 *
 * Одной кнопкой: сначала проверяются адреса (разрешённые сервисы, фронты,
 * контрольные), потом скачивается подписка и проверяются её узлы — порт
 * сервера и домен, под который узел маскируется. Подходящие узлы можно
 * скопировать или показать QR-кодом и добавить в Hiddify или v2rayNG.
 */
public final class WhiteListSection implements Section {

    private static final String TAG = "Antiblock";
    /** Сколько узлов показываем: лучшие сверху. */
    private static final int SHOW_NODES = 30;

    private final MainActivity host;
    private final LinearLayout root;
    private final Button check;
    private final TextView status;
    private final TextView verdict;
    private final LinearLayout hostsBox;
    private final TextView nodesSummary;
    private final Button best;
    private final LinearLayout nodesBox;
    private final LinearLayout adviceBox;
    private boolean running;
    private VlessLogic.Node bestNode;

    public WhiteListSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);

        LinearLayout panel = Ui.panel(c, "🛡 Белый список");
        Ui.add(panel, Ui.hint(c, "Когда оператор включает «белый список», интернет работает только по списку "
                + "разрешённых сайтов. Проверь, что открыто сейчас и какие узлы уже готового VPN пройдут."), 8);
        check = Ui.button(c, "🔍 Проверить сеть и узлы VPN", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                check();
            }
        });
        Ui.add(panel, check, 12);
        status = Ui.status(c, "Ещё не проверялось.");
        Ui.add(panel, status, 10);
        verdict = Ui.text(c, "", Ui.INK, 15);
        verdict.setVisibility(View.GONE);
        Ui.add(panel, verdict, 10);
        hostsBox = Ui.column(c);
        Ui.add(panel, hostsBox, 8);
        Ui.add(root, panel);

        LinearLayout nodes = Ui.panel(c, "📡 Готовый VPN: узлы подписки");
        nodesSummary = Ui.status(c, "Нажми кнопку выше — приложение скачает подписку и проверит узлы.");
        Ui.add(nodes, nodesSummary, 8);
        best = Ui.button(c, "📋 Скопировать лучший узел", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (bestNode != null) host.copy("Узел VPN", bestNode.raw);
            }
        });
        best.setVisibility(View.GONE);
        Ui.add(nodes, best, 10);
        nodesBox = Ui.column(c);
        Ui.add(nodes, nodesBox, 8);
        Ui.add(root, nodes, 10);

        LinearLayout what = Ui.panel(c, "Что делать");
        adviceBox = Ui.column(c);
        Ui.add(what, adviceBox, 4);
        Ui.add(root, what, 10);
    }

    @Override
    public String id() {
        return "whitelist";
    }

    @Override
    public String title() {
        return "🛡 Белый список";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        // Результаты остаются с прошлой проверки.
    }

    /** Проверить сеть, затем узлы подписки. */
    public void check() {
        if (running) return;
        running = true;
        check.setEnabled(false);
        status.setText("Проверяю, что открыто в сети…");
        status.setTextColor(Ui.DIM);
        Log.i(TAG, "whitelist started");
        host.engine().checkWhiteList(new Engine.Done<Engine.WhiteListState>() {
            @Override
            public void on(final Engine.WhiteListState state) {
                if (state == null) {
                    finish("Не удалось проверить сеть.");
                    Log.w(TAG, "whitelist failed");
                    return;
                }
                renderHosts(state);
                status.setText("Скачиваю подписку и проверяю узлы VPN…");
                host.engine().checkNodes(new Engine.Done<Engine.NodesState>() {
                    @Override
                    public void on(Engine.NodesState nodes) {
                        renderNodes(nodes);
                        renderAdvice(state, nodes);
                        finish("Готово.");
                        Log.i(TAG, "whitelist done kind=" + state.kind + " relay=" + (state.relayOk ? 1 : 0)
                                + " nodes=" + (nodes == null ? 0 : nodes.nodes.size())
                                + " total=" + (nodes == null ? 0 : nodes.total));
                    }
                });
            }
        });
    }

    private void finish(String text) {
        running = false;
        check.setEnabled(true);
        status.setText(text);
    }

    // ─── Что открыто ───────────────────────────────────────────────────────

    private void renderHosts(Engine.WhiteListState state) {
        Context c = host;
        hostsBox.removeAllViews();
        verdict.setVisibility(View.VISIBLE);
        verdict.setText(WhiteListLogic.title(state.kind, state.ok));
        verdict.setTextColor(state.kind == WhiteListLogic.KIND_OPEN ? Ui.OK
                : state.kind == WhiteListLogic.KIND_OFFLINE ? Ui.BAD : Ui.WARN);

        List<WhiteListLogic.Host> hosts = WhiteListLogic.HOSTS;
        addGroup(c, "Обычно разрешены:", WhiteListLogic.GROUP_ALLOWED, hosts, state.ok, false);
        addGroup(c, "Фронты для VPN и ретранслятора:", WhiteListLogic.GROUP_FRONT, hosts, state.ok, false);
        Ui.add(hostsBox, Ui.text(c, (state.relayOk ? "✅" : "❌") + " Ретранслятор приложения (Supabase)",
                state.relayOk ? Ui.OK : Ui.DIM, 14), 4);
        addGroup(c, "Контрольные (в белом списке закрыты):", WhiteListLogic.GROUP_CONTROL, hosts, state.ok, true);
    }

    private void addGroup(Context c, String heading, int group, List<WhiteListLogic.Host> hosts, boolean[] ok,
                          boolean expectedDown) {
        Ui.add(hostsBox, Ui.title(c, heading), 12);
        for (int i = 0; i < hosts.size(); i++) {
            WhiteListLogic.Host h = hosts.get(i);
            if (h.group != group) continue;
            boolean up = i < ok.length && ok[i];
            // Закрытый контрольный адрес — это норма для белого списка.
            int color = up ? Ui.OK : expectedDown ? Ui.DIM : Ui.BAD;
            Ui.add(hostsBox, Ui.text(c, (up ? "✅ " : "❌ ") + h.name, color, 14), 4);
        }
    }

    // ─── Узлы подписки ─────────────────────────────────────────────────────

    private void renderNodes(Engine.NodesState state) {
        Context c = host;
        nodesBox.removeAllViews();
        bestNode = null;
        best.setVisibility(View.GONE);
        if (state == null || state.nodes.isEmpty()) {
            nodesSummary.setText(state == null || state.source.isEmpty()
                    ? "Подписку не удалось скачать: ни напрямую, ни через ретранслятор."
                    : "В подписке не нашлось узлов VLESS.");
            nodesSummary.setTextColor(Ui.WARN);
            return;
        }
        int good = WhiteListLogic.count(state.verdicts, WhiteListLogic.GOOD);
        nodesSummary.setText("Источник: " + (state.curated ? "список для белых списков" : "общий список подписки")
                + " (" + state.source + ") · узлов: " + state.total
                + " · проверено: " + state.nodes.size() + " · подходит: " + good);
        nodesSummary.setTextColor(good > 0 ? Ui.OK : Ui.WARN);
        for (int i = 0; i < state.nodes.size() && i < SHOW_NODES; i++) {
            final VlessLogic.Node node = state.nodes.get(i);
            WhiteListLogic.Verdict v = state.verdicts.get(i);
            if (i == 0 && v.level == WhiteListLogic.GOOD) bestNode = node;

            LinearLayout row = Ui.column(c);
            Ui.add(row, Ui.text(c, icon(v.level) + " " + node.name, color(v.level), 15), 0);
            Ui.add(row, Ui.hint(c, WhiteListLogic.describe(node)), 2);
            Ui.add(row, Ui.text(c, v.reason, color(v.level), 13), 2);
            LinearLayout actions = Ui.row(c);
            actions.addView(Ui.button(c, "Копировать", false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.copy("Узел VPN", node.raw);
                }
            }));
            actions.addView(Ui.button(c, "QR", false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.showQr(node.name, node.raw);
                }
            }));
            Ui.add(row, actions, 6);
            Ui.add(nodesBox, row, 12);
        }
        if (bestNode != null) best.setVisibility(View.VISIBLE);
    }

    private void renderAdvice(Engine.WhiteListState state, Engine.NodesState nodes) {
        Context c = host;
        adviceBox.removeAllViews();
        int good = nodes == null ? 0 : WhiteListLogic.count(nodes.verdicts, WhiteListLogic.GOOD);
        String bestName = good > 0 && !nodes.nodes.isEmpty() ? nodes.nodes.get(0).name : "";
        List<String> lines = WhiteListLogic.advice(state.kind, state.relayOk, state.warpOk, good,
                nodes == null ? 0 : nodes.total, bestName, nodes != null && nodes.curated);
        for (String line : lines) {
            Ui.add(adviceBox, Ui.text(c, "• " + line, Ui.INK, 14), 8);
        }
    }

    private String icon(int level) {
        return level == WhiteListLogic.GOOD ? "✅" : level == WhiteListLogic.RISKY ? "⚠" : "❌";
    }

    private int color(int level) {
        return level == WhiteListLogic.GOOD ? Ui.OK : level == WhiteListLogic.RISKY ? Ui.WARN : Ui.BAD;
    }
}
