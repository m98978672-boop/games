package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.Guides;
import com.antiblock.app.MainActivity;

/**
 * Зеркала страницы «Антиблок» на независимых CDN: проверка с устройства
 * и открытие в браузере.
 */
public final class MirrorsSection implements Section {

    private final MainActivity host;
    private final LinearLayout root;
    private final TextView offline;
    private final TextView[] states;

    public MirrorsSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        LinearLayout panel = Ui.panel(c, "🛟 Зеркала");
        Ui.add(panel, Ui.hint(c, Guides.MIRRORS_HINT), 8);
        Ui.add(panel, Ui.button(c, "🔍 Проверить зеркала", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                check();
            }
        }), 10);
        offline = Ui.status(c, "");
        offline.setVisibility(View.GONE);
        Ui.add(panel, offline, 8);
        Ui.add(root, panel);

        String[][] mirrors = Engine.MIRRORS;
        states = new TextView[mirrors.length];
        for (int i = 0; i < mirrors.length; i++) {
            final String url = mirrors[i][1];
            LinearLayout row = Ui.panel(c, mirrors[i][0]);
            Ui.add(row, Ui.hint(c, url), 6);
            LinearLayout actions = Ui.row(c);
            TextView state = Ui.status(c, "⚪ не проверялось");
            actions.addView(state, Ui.grow());
            actions.addView(Ui.button(c, "Открыть", false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.engine().openWeb(url);
                }
            }));
            Ui.add(row, actions, 8);
            states[i] = state;
            Ui.add(root, row, 10);
        }
    }

    @Override
    public String id() {
        return "mirrors";
    }

    @Override
    public String title() {
        return "🛟 Зеркала";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        if (!host.engine().isOnline()) {
            offline.setVisibility(View.VISIBLE);
            offline.setText("Устройство офлайн — зеркала не проверяются. Список ниже пригодится, когда сеть появится.");
        } else {
            offline.setVisibility(View.GONE);
        }
    }

    private void check() {
        if (!host.engine().isOnline()) {
            host.toast("Нет сети — проверять нечего");
            onShow();
            return;
        }
        for (TextView state : states) {
            state.setText("… проверяю");
            state.setTextColor(Ui.DIM);
        }
        host.engine().checkMirrors(new Engine.Done<int[]>() {
            @Override
            public void on(int[] result) {
                if (result == null) {
                    for (TextView state : states) {
                        state.setText("не удалось проверить");
                        state.setTextColor(Ui.BAD);
                    }
                    return;
                }
                for (int i = 0; i < states.length && i < result.length; i++) {
                    boolean ok = result[i] == 1;
                    states[i].setText(ok ? "🟢 отвечает" : "🔴 не отвечает");
                    states[i].setTextColor(ok ? Ui.OK : Ui.BAD);
                }
            }
        });
    }
}
