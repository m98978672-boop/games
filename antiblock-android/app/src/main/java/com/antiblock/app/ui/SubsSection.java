package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.Guides;
import com.antiblock.app.MainActivity;
import com.antiblock.app.logic.SubsLogic;
import com.antiblock.app.logic.VpnLogic;

import java.util.List;

/**
 * Подписки VLESS: добавление в клиент одним нажатием, копирование, QR-код.
 * Канал раздачи выбирается автоматически — по тому, какой отвечает.
 */
public final class SubsSection implements Section {

    private final MainActivity host;
    private final LinearLayout root;
    private final TextView status;
    private final LinearLayout rows;
    private SubsLogic.Channel channel = SubsLogic.JSDELIVR;
    private boolean checked;

    public SubsSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        LinearLayout panel = Ui.panel(c, "📡 Подписки для VPN-клиентов");
        Ui.add(panel, Ui.hint(c, Guides.SUBS_HINT), 8);
        status = Ui.status(c, "Каналы подписки: проверяю…");
        Ui.add(panel, status, 8);
        Ui.add(panel, Ui.button(c, "🔍 Проверить каналы", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                check();
            }
        }), 8);
        rows = Ui.column(c);
        Ui.add(panel, rows, 10);
        Ui.add(root, panel);

        LinearLayout steps = Ui.panel(c, "Как подключиться");
        for (int i = 0; i < Guides.SUBS_STEPS.length; i++) {
            Ui.add(steps, Ui.text(c, (i + 1) + ". " + Guides.SUBS_STEPS[i], Ui.INK, 14), 8);
        }
        Ui.add(root, steps, 10);

        LinearLayout warn = Ui.panel(c, "Честно о бесплатных серверах");
        Ui.add(warn, Ui.hint(c, Guides.SUBS_WARN), 8);
        Ui.add(root, warn, 10);

        rebuildRows();
    }

    @Override
    public String id() {
        return "subs";
    }

    @Override
    public String title() {
        return "📡 Подписки";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        if (!checked) check();
    }

    private void check() {
        checked = true;
        status.setText("Каналы подписки: проверяю…");
        status.setTextColor(Ui.DIM);
        host.engine().checkSubs(new Engine.Done<Engine.SubsState>() {
            @Override
            public void on(Engine.SubsState state) {
                if (state == null) {
                    status.setText("Не удалось проверить каналы подписки");
                    status.setTextColor(Ui.BAD);
                    return;
                }
                channel = state.best != null ? state.best : SubsLogic.JSDELIVR;
                status.setText(SubsLogic.status(state.best, state.nodes));
                status.setTextColor(state.best == null ? Ui.WARN : Ui.OK);
                rebuildRows();
            }
        });
    }

    private void rebuildRows() {
        Context c = host;
        rows.removeAllViews();
        final String main = SubsLogic.subUrl(channel, SubsLogic.DEFAULT_PATH);
        // Кнопки на каждый клиент: подписка добавляется в тот, который нажали.
        Ui.Flow add = Ui.flow(c);
        for (int i = 0; i < VpnLogic.CLIENTS.size(); i++) {
            final VpnLogic.Client client = VpnLogic.CLIENTS.get(i);
            add.addView(Ui.button(c, "➕ В " + client.name, i == 0, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.engine().openUri(VpnLogic.subLink(client, main, SubsLogic.APP_NAME), false);
                }
            }));
        }
        Ui.add(rows, add, 4);

        List<String> urls = Engine.subUrls(channel);
        List<String> labels = Engine.subLabels();
        for (int i = 0; i < urls.size() && i < labels.size(); i++) {
            final String url = urls.get(i);
            final String label = labels.get(i);
            LinearLayout row = Ui.row(c);
            Button copy = Ui.button(c, label, false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.copy("Подписка", url);
                }
            });
            copy.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
            row.addView(copy, Ui.grow());
            row.addView(Ui.button(c, "QR", false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.showQr(label, url);
                }
            }));
            Ui.add(rows, row, 6);
        }
    }
}
