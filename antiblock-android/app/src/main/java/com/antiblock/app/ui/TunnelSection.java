package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.EventLog;
import com.antiblock.app.MainActivity;
import com.antiblock.app.vpn.AntiblockVpnService;

import java.util.List;

/**
 * Встроенный VPN: обход «белых списков» одной кнопкой. Пользователь не
 * вставляет ни ключей, ни подписок: приложение само находит узел, проверяет
 * его и поднимает туннель.
 *
 * Один и тот же экземпляр показывается и на первой вкладке (короткая панель),
 * и в списке разделов (полная).
 */
public final class TunnelSection implements Section, AntiblockVpnService.Listener {

    private static final String LOG_TAG = "Встроенный VPN";
    private static final int LOG_LINES = 4;

    private final MainActivity host;
    private final LinearLayout root;
    private final LinearLayout compact;
    private final Button power;
    private final Button powerCompact;
    private final Button switchNode;
    private final TextView status;
    private final TextView statusCompact;
    private final TextView traffic;
    private final TextView log;

    public TunnelSection(MainActivity host) {
        this.host = host;
        Context c = host;
        View.OnClickListener toggle = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                TunnelSection.this.host.toggleTunnel();
            }
        };

        root = Ui.column(c);
        LinearLayout panel = Ui.panel(c, "🛡 Обход белых списков");
        Ui.add(panel, Ui.hint(c, "Встроенный VPN: без ключей, без подписок и без сторонних клиентов. "
                + "Приложение само находит узлы для белых сетей, проверяет их и поднимает туннель — "
                + "весь трафик телефона идёт через выбранный узел."), 8);
        power = Ui.button(c, "🟢 Включить обход", true, toggle);
        Ui.add(panel, power, 12);
        status = Ui.status(c, "VPN выключен");
        Ui.add(panel, status);
        traffic = Ui.hint(c, "");
        traffic.setVisibility(View.GONE);
        Ui.add(panel, traffic, 4);
        switchNode = Ui.button(c, "🔄 Сменить узел", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                TunnelSection.this.host.switchTunnelNode();
            }
        });
        switchNode.setVisibility(View.GONE);
        Ui.add(panel, switchNode, 8);
        Ui.add(panel, Ui.hint(c, "Узлы берутся из открытых списков для белых сетей "
                + "(igareck/vpn-configs-for-russia, GPL-3.0). Если узел перестанет отвечать, "
                + "приложение переключится на следующий само."), 8);
        log = Ui.hint(c, "");
        log.setVisibility(View.GONE);
        Ui.add(panel, log, 6);
        Ui.add(root, panel);

        compact = Ui.panel(c, "🛡 Обход белых списков");
        Ui.add(compact, Ui.hint(c, "Встроенный VPN без ключей: приложение само найдёт узел и поднимет туннель."),
                6);
        powerCompact = Ui.button(c, "🟢 Включить обход", true, toggle);
        Ui.add(compact, powerCompact, 10);
        statusCompact = Ui.status(c, "VPN выключен");
        Ui.add(compact, statusCompact);

        onTunnelState(AntiblockVpnService.state());
    }

    @Override
    public String id() {
        return "tunnel";
    }

    @Override
    public String title() {
        return "🛡 Обход белых списков";
    }

    @Override
    public View view() {
        return root;
    }

    /** Короткая панель для первой вкладки. */
    public View compactView() {
        return compact;
    }

    @Override
    public void onShow() {
        onTunnelState(AntiblockVpnService.state());
    }

    @Override
    public void onTunnelState(AntiblockVpnService.State s) {
        boolean on = s.phase != AntiblockVpnService.PHASE_IDLE && s.phase != AntiblockVpnService.PHASE_FAILED;
        String label = on ? "🔴 Выключить обход" : "🟢 Включить обход";
        power.setText(label);
        powerCompact.setText(label);
        String text = describe(s);
        int color;
        if (s.phase == AntiblockVpnService.PHASE_CONNECTED) color = Ui.OK;
        else if (s.phase == AntiblockVpnService.PHASE_FAILED) color = Ui.BAD;
        else if (s.phase == AntiblockVpnService.PHASE_IDLE) color = Ui.DIM;
        else color = Ui.WARN;
        status.setText(text);
        status.setTextColor(color);
        statusCompact.setText(text);
        statusCompact.setTextColor(color);
        boolean connected = s.phase == AntiblockVpnService.PHASE_CONNECTED;
        switchNode.setVisibility(connected ? View.VISIBLE : View.GONE);
        if (connected) {
            traffic.setVisibility(View.VISIBLE);
            traffic.setText("Через туннель: ↑ " + size(s.up) + " · ↓ " + size(s.down)
                    + " · рабочих узлов: " + s.candidates);
        } else {
            traffic.setVisibility(View.GONE);
        }
        showLog();
    }

    private static String describe(AntiblockVpnService.State s) {
        switch (s.phase) {
            case AntiblockVpnService.PHASE_SEARCH:
                return "⏳ " + s.text;
            case AntiblockVpnService.PHASE_CONNECTING:
                return "⏳ " + s.text;
            case AntiblockVpnService.PHASE_CONNECTED:
                return "✅ " + s.text + (s.node.isEmpty() ? "" : " · " + s.node);
            case AntiblockVpnService.PHASE_FAILED:
                return "❌ " + s.text;
            default:
                return s.text;
        }
    }

    private void showLog() {
        List<EventLog.Entry> entries = EventLog.snapshot();
        StringBuilder sb = new StringBuilder();
        int shown = 0;
        for (int i = entries.size() - 1; i >= 0 && shown < LOG_LINES; i--) {
            EventLog.Entry e = entries.get(i);
            if (!LOG_TAG.equals(e.tag)) continue;
            if (sb.length() > 0) sb.insert(0, '\n');
            sb.insert(0, EventLog.clock(e.at) + " " + EventLog.icon(e.level) + " " + e.text);
            shown++;
        }
        log.setVisibility(shown > 0 ? View.VISIBLE : View.GONE);
        log.setText(sb.toString());
    }

    /** Байты в человеческий вид: 1 234 → «1,2 КБ». */
    static String size(long bytes) {
        if (bytes < 1024) return bytes + " Б";
        if (bytes < 1024 * 1024) return String.format(java.util.Locale.US, "%.1f КБ", bytes / 1024.0);
        if (bytes < 1024L * 1024L * 1024L) {
            return String.format(java.util.Locale.US, "%.1f МБ", bytes / (1024.0 * 1024.0));
        }
        return String.format(java.util.Locale.US, "%.2f ГБ", bytes / (1024.0 * 1024.0 * 1024.0));
    }
}
