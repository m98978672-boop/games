package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.Guides;
import com.antiblock.app.MainActivity;
import com.antiblock.app.logic.OpenLogic;
import com.antiblock.app.logic.VpnLogic;
import com.antiblock.app.model.Method;
import com.antiblock.app.model.Service;
import com.antiblock.app.vpn.AntiblockVpnService;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Раздел «Сервисы»: VPN в один тап, пошаговые инструкции и карточки сервисов
 * с автоматическим подбором рабочего способа.
 */
public final class HomeSection implements Section {

    private final MainActivity host;
    private final LinearLayout root;
    private final LinearLayout cards;
    private final Map<String, Card> byService = new LinkedHashMap<String, Card>();
    private final Map<String, Button> byUrl = new LinkedHashMap<String, Button>();

    private TextView vpnStatus;
    private LinearLayout clientsBox;
    private LinearLayout alertBox;
    private Ui.Flow nextTabs;
    private LinearLayout nextSteps;
    private TextView nextHint;
    private int nextTab;
    private boolean subsChecked;

    public HomeSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        Ui.add(root, Ui.hint(c, Guides.LEDE), 4);
        Ui.add(root, buildVpn(), 12);
        Ui.add(root, buildNext(), 12);
        cards = Ui.column(c);
        Ui.add(root, cards, 12);
        rebuildCards();
    }

    @Override
    public String id() {
        return "vpn";
    }

    @Override
    public String title() {
        return "🚀 Сервисы";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        rebuildCards();
        if (clientsBox.getChildCount() == 0) renderClients();
        if (!subsChecked) {
            subsChecked = true;
            host.engine().checkSubs(null);
        }
    }

    // ─── VPN в один тап ────────────────────────────────────────────────────

    private View buildVpn() {
        Context c = host;
        LinearLayout panel = Ui.panel(c, "🛡 VPN в один тап");
        Ui.add(panel, Ui.hint(c, "Встроенный VPN: нажми «Включить обход» — приложение само найдёт узел "
                + "для белых сетей и поднимет туннель. Ни ключей, ни подписок, ни стороннего клиента."), 8);
        Ui.add(panel, Ui.hint(c, Guides.VPN_HINT), 8);
        Ui.add(panel, Ui.hint(c, Guides.VPN_HINT_2));
        Ui.add(panel, Ui.hint(c, Guides.VPN_HINT_3));
        Ui.add(panel, Ui.button(c, "🟢 Включить обход (встроенный VPN)", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                host.toggleTunnel();
            }
        }), 12);
        Ui.add(panel, Ui.button(c, "🚀 Открыть VPN-клиент", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                host.openVpn();
            }
        }), 6);
        vpnStatus = Ui.status(c, "VPN: проверяю…");
        Ui.add(panel, vpnStatus);
        Ui.add(panel, Ui.button(c, "🔍 Проверить", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                vpnStatus.setText("VPN: проверяю…");
                vpnStatus.setTextColor(Ui.DIM);
                host.engine().checkVpn(true, new Engine.Done<Engine.VpnState>() {
                    @Override
                    public void on(Engine.VpnState state) {
                        showVpn(state);
                    }
                });
            }
        }));
        clientsBox = Ui.column(c);
        Ui.add(panel, clientsBox, 6);
        Ui.add(panel, Ui.button(c, "❗ Не подключается?", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                alertBox.setVisibility(alertBox.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
            }
        }));
        alertBox = Ui.column(c);
        alertBox.setVisibility(View.GONE);
        Ui.add(alertBox, Ui.text(c, Guides.VPN_TROUBLE, Ui.WARN, 14), 10);
        for (String step : Guides.VPN_TROUBLE_STEPS) {
            Ui.add(alertBox, Ui.hint(c, "• " + step), 6);
        }
        Ui.add(panel, alertBox);
        return panel;
    }

    /** Показать состояние VPN и кнопки клиентов. */
    public void showVpn(Engine.VpnState state) {
        if (vpnStatus == null) return;
        if (state == null) {
            vpnStatus.setText("VPN: не удалось проверить");
            vpnStatus.setTextColor(Ui.DIM);
            renderClients();
            return;
        }
        int decision = state.decision();
        if (AntiblockVpnService.isRunning()) {
            // Работает встроенный обход — сторонний клиент не нужен.
            vpnStatus.setText("VPN: работает встроенный обход");
            vpnStatus.setTextColor(Ui.OK);
        } else {
            vpnStatus.setText(VpnLogic.status(decision, state.client, state.controlOk, state.controlTotal));
            vpnStatus.setTextColor(decision == VpnLogic.VPN_WORKS ? Ui.OK
                    : decision == VpnLogic.VPN_NO_CLIENT ? Ui.DIM : Ui.WARN);
        }
        renderClients();
    }

    /** Кнопки клиентов: установлен — открыть, не установлен — страница установки. */
    private void renderClients() {
        Context c = host;
        clientsBox.removeAllViews();
        boolean any = false;
        for (final VpnLogic.Client client : VpnLogic.CLIENTS) {
            final boolean has = host.engine().installed(client);
            any = any || has;
            Ui.add(clientsBox, Ui.button(c, has ? "✅ " + client.name + " — открыть" : "⬇ " + client.name + " — скачать",
                    false, new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            if (has) host.engine().launchClient(client);
                            else host.engine().openWeb(client.page);
                        }
                    }), 6);
        }
        if (!any) {
            Ui.add(clientsBox, Ui.hint(c, "Ни один VPN-клиент не установлен — выбери, что скачать:"), 6);
        }
    }

    // ─── Что нажать дальше ─────────────────────────────────────────────────

    private View buildNext() {
        Context c = host;
        LinearLayout panel = Ui.panel(c, "🧭 Что нажать дальше");
        nextTabs = Ui.flow(c);
        for (int i = 0; i < Guides.NEXT_TABS.length; i++) {
            final int index = i;
            nextTabs.addView(Ui.button(c, Guides.NEXT_TABS[i], false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    showNext(index);
                }
            }));
        }
        Ui.add(panel, nextTabs, 10);
        nextSteps = Ui.column(c);
        Ui.add(panel, nextSteps, 4);
        nextHint = Ui.hint(c, "");
        Ui.add(panel, nextHint);
        showNext(0);
        return panel;
    }

    private void showNext(int index) {
        Context c = host;
        nextTab = index;
        for (int i = 0; i < nextTabs.getChildCount(); i++) {
            Ui.style((Button) nextTabs.getChildAt(i), i == index);
        }
        nextSteps.removeAllViews();
        String[][] steps = Guides.NEXT[index];
        for (int i = 0; i < steps.length; i++) {
            Ui.add(nextSteps, Ui.text(c, (i + 1) + ". " + steps[i][0], Ui.INK, 14), 10);
            if (!steps[i][1].isEmpty()) {
                final String action = steps[i][2];
                Ui.add(nextSteps, Ui.button(c, steps[i][1], false, new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        nextAction(action);
                    }
                }), 6);
            }
        }
        String hint = Guides.NEXT_HINTS[index];
        nextHint.setText(hint);
        nextHint.setVisibility(hint.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void nextAction(String action) {
        if (action == null || action.isEmpty()) return;
        if (action.startsWith("vpn:")) {
            host.openVpnClient(action.substring(4));
            return;
        }
        host.engine().openUri(action, false);
    }

    // ─── Карточки сервисов ─────────────────────────────────────────────────

    /** Пересобрать карточки: данные могли загрузиться, свои сервисы — измениться. */
    public void rebuildCards() {
        cards.removeAllViews();
        byService.clear();
        byUrl.clear();
        for (Service svc : host.engine().services()) {
            Card card = new Card(svc);
            byService.put(svc.id, card);
            Ui.add(cards, card.box, 10);
        }
    }

    /** Замеры обновились — переставить точки у кнопок способов. */
    public void onTimed(List<OpenLogic.Timed> timed) {
        if (timed == null) return;
        long now = System.currentTimeMillis();
        for (OpenLogic.Timed t : timed) {
            if (t == null || t.m == null) continue;
            Button b = byUrl.get(t.m.url);
            if (b != null) b.setText(labelFor(t.m, now));
        }
    }

    private String labelFor(Method m, long now) {
        if (m.noProbe) return m.label;
        return Ui.dot(host.engine().cache.state(m.probeTarget(), now)) + " " + m.label;
    }

    private void openAuto(final Card card) {
        card.auto.setEnabled(false);
        card.status.setVisibility(View.VISIBLE);
        card.status.setText("Пробую…");
        card.status.setTextColor(Ui.DIM);
        host.engine().openService(card.svc, new OpenLogic.Progress() {
            @Override
            public void stage(final String text) {
                host.engine().post(new Runnable() {
                    @Override
                    public void run() {
                        card.status.setText(text);
                    }
                });
            }
        }, new Engine.Done<OpenLogic.Outcome>() {
            @Override
            public void on(OpenLogic.Outcome outcome) {
                card.auto.setEnabled(true);
                card.rebuildMethods();
                if (outcome == null) {
                    card.status.setText("Не удалось проверить способы");
                    card.status.setTextColor(Ui.BAD);
                } else if ("app".equals(outcome.opened)) {
                    card.status.setText("✅ Открыто в приложении");
                    card.status.setTextColor(Ui.OK);
                } else if ("web".equals(outcome.opened) && outcome.win != null) {
                    card.status.setText("✅ Открыто: " + outcome.win.m.label
                            + (outcome.win.ms > 0 ? " · " + outcome.win.ms + " мс" : ""));
                    card.status.setTextColor(Ui.OK);
                } else {
                    card.status.setText("❌ Ни один способ не ответил. Попробуй VPN (панель выше) или диагностику.");
                    card.status.setTextColor(Ui.BAD);
                }
            }
        });
    }

    private void toggleFav(Card card) {
        String id = card.svc.id;
        host.engine().prefs.fav = id.equals(host.engine().prefs.fav) ? "" : id;
        host.engine().prefs.save(host.engine().store);
        for (Card other : byService.values()) other.refreshFav();
        host.refreshStatus();
    }

    /** Карточка одного сервиса. */
    private final class Card {

        final Service svc;
        final LinearLayout box;
        final Button auto;
        final TextView status;
        final LinearLayout methods;
        final Button fav;

        Card(final Service svc) {
            this.svc = svc;
            Context c = host;
            String heading = (svc.icon == null ? "" : svc.icon + " ") + svc.name;
            box = Ui.panel(c, heading.trim());
            if (svc.hint != null && !svc.hint.isEmpty()) Ui.add(box, Ui.hint(c, svc.hint), 6);

            LinearLayout row = Ui.row(c);
            auto = Ui.button(c, "Открыть автоматически", true, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    openAuto(Card.this);
                }
            });
            row.addView(auto, Ui.grow());
            fav = Ui.button(c, "☆", false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    toggleFav(Card.this);
                }
            });
            row.addView(fav);
            Ui.add(box, row, 10);

            status = Ui.status(c, "");
            status.setVisibility(View.GONE);
            Ui.add(box, status);

            methods = Ui.column(c);
            Ui.add(box, methods, 8);
            rebuildMethods();

            if (svc.slowHint != null && !svc.slowHint.isEmpty()) {
                final TextView slow = Ui.hint(c, svc.slowHint);
                slow.setVisibility(View.GONE);
                Ui.add(box, Ui.button(c, "🐢 Открывается, но медленно?", false, new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        slow.setVisibility(slow.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
                    }
                }), 8);
                Ui.add(box, slow, 6);
            }
            if (svc.custom) {
                Ui.add(box, Ui.button(c, "🗑 Удалить сервис", false, new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        host.confirm("Удалить сервис?", "«" + svc.name + "» пропадёт из списка.", new Runnable() {
                            @Override
                            public void run() {
                                host.engine().removeCustom(svc.id);
                                rebuildCards();
                            }
                        });
                    }
                }), 8);
            }
            refreshFav();
        }

        void rebuildMethods() {
            methods.removeAllViews();
            long now = System.currentTimeMillis();
            List<Method> list = new ArrayList<Method>(host.engine().methodsFor(svc));
            for (final Method m : list) {
                Button b = Ui.wideButton(host, labelFor(m, now), new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        host.engine().openUri(m.url, false);
                    }
                });
                byUrl.put(m.url, b);
                Ui.add(methods, b, 6);
            }
        }

        void refreshFav() {
            boolean isFav = svc.id.equals(host.engine().prefs.fav);
            fav.setText(isFav ? "★" : "☆");
        }
    }
}
