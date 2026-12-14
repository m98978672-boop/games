package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.Guides;
import com.antiblock.app.MainActivity;
import com.antiblock.app.logic.DiagLogic;

/**
 * Диагностика сети: прямой доступ к ключевым адресам, шифрованный DNS,
 * ретранслятор, скорость CDN YouTube и состояние WARP.
 */
public final class DiagSection implements Section {

    private final MainActivity host;
    private final LinearLayout root;
    private final TextView progress;
    private final LinearLayout results;
    private final TextView verdict;

    public DiagSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        LinearLayout panel = Ui.panel(c, "🩺 Диагностика");
        Ui.add(panel, Ui.hint(c, Guides.DIAG_HINT), 8);
        Ui.add(panel, Ui.button(c, "🩺 Запустить диагностику", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                run();
            }
        }), 10);
        progress = Ui.status(c, "");
        progress.setVisibility(View.GONE);
        Ui.add(panel, progress, 8);
        results = Ui.column(c);
        Ui.add(panel, results, 8);
        verdict = Ui.text(c, "", Ui.INK, 14);
        verdict.setVisibility(View.GONE);
        Ui.add(panel, verdict, 10);
        Ui.add(root, panel);

        LinearLayout dns = Ui.panel(c, "Смена DNS");
        for (String step : Guides.DNS_GUIDE) {
            Ui.add(dns, Ui.hint(c, "• " + step), 6);
        }
        Ui.add(root, dns, 10);
    }

    @Override
    public String id() {
        return "diag";
    }

    @Override
    public String title() {
        return "🩺 Диагностика";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        // Результаты остаются с прошлого запуска.
    }

    private void run() {
        if (!host.engine().isOnline()) {
            host.toast("Нет сети — диагностика покажет «офлайн»");
        }
        results.removeAllViews();
        verdict.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        progress.setText("Идёт диагностика: прямые адреса, DoH, ретранслятор… (до 30 с)");
        host.engine().runDiagnostics(new Engine.Done<Engine.Diag>() {
            @Override
            public void on(Engine.Diag diag) {
                progress.setVisibility(View.GONE);
                results.removeAllViews();
                if (diag == null) {
                    Ui.add(results, Ui.text(host, "❌ Диагностика не завершилась", Ui.BAD, 14));
                    return;
                }
                Ui.add(results, Ui.text(host, diag.report.netLine, Ui.INK, 14));
                for (DiagLogic.Line line : diag.report.lines) {
                    Ui.add(results, Ui.text(host, line.text, Ui.colorFor(line.level), 14), 6);
                }
                verdict.setVisibility(View.VISIBLE);
                verdict.setText(diag.report.verdict);
                verdict.setTextColor(Ui.colorFor(diag.report.verdictLevel));
            }
        });
    }
}
