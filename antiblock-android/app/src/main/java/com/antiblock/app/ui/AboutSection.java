package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.BuildConfig;
import com.antiblock.app.Engine;
import com.antiblock.app.Guides;
import com.antiblock.app.MainActivity;

/**
 * О приложении: версия, обновления, самопроверка логики, ограничения.
 */
public final class AboutSection implements Section {

    private final MainActivity host;
    private final LinearLayout root;
    private final TextView selfCheck;

    public AboutSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        selfCheck = Ui.status(c, "");

        LinearLayout panel = Ui.panel(c, "ℹ О приложении");
        Ui.add(panel, Ui.text(c, "Антиблок " + BuildConfig.VERSION_NAME + " (сборка " + BuildConfig.VERSION_CODE + ")",
                Ui.INK, 15), 8);
        Ui.add(panel, Ui.hint(c, "Нативное приложение на Java: без WebView и без веб-страницы. Всё, что умела "
                + "страница, работает прямо в приложении — подбор рабочего способа, встроенный плеер, зеркала, "
                + "подписки и диагностика."), 6);
        Ui.add(panel, Ui.button(c, "🔄 Проверить обновления", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                host.checkUpdates();
            }
        }), 12);
        Ui.add(panel, Ui.button(c, "↗ Поделиться", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                host.share();
            }
        }), 8);
        Ui.add(panel, Ui.button(c, "🌐 Открыть страницу в браузере", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                host.openSite();
            }
        }), 8);
        Ui.add(panel, Ui.button(c, "🧪 Самопроверка логики", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                selfCheck.setText("Самопроверка идёт…");
                selfCheck.setTextColor(Ui.DIM);
                host.runSelfCheck(true, new Engine.Done<Boolean>() {
                    @Override
                    public void on(Boolean ok) {
                        boolean passed = Boolean.TRUE.equals(ok);
                        selfCheck.setText(passed ? "✅ Самопроверка пройдена" : "❌ Самопроверка не пройдена — подробности в журнале");
                        selfCheck.setTextColor(passed ? Ui.OK : Ui.BAD);
                    }
                });
            }
        }), 8);
        Ui.add(panel, selfCheck, 8);
        Ui.add(root, panel);

        LinearLayout updates = Ui.panel(c, "⬆ Обновления");
        Ui.add(updates, Ui.hint(c, "Приложение само проверяет новую версию при запуске (не чаще раза в 6 часов) "
                + "и по кнопке. Все сборки подписаны одним ключом, поэтому обновление ставится поверх старой "
                + "версии; последний шаг — установку — подтверждает человек."), 8);
        Ui.add(root, updates, 10);

        LinearLayout how = Ui.panel(c, "⚙ Как это работает");
        for (String line : Guides.HOW_IT_WORKS) {
            Ui.add(how, Ui.hint(c, "• " + line), 6);
        }
        Ui.add(root, how, 10);

        LinearLayout limits = Ui.panel(c, "⚠ Ограничения");
        for (String line : Guides.LIMITS) {
            Ui.add(limits, Ui.hint(c, "• " + line), 6);
        }
        Ui.add(root, limits, 10);
    }

    @Override
    public String id() {
        return "about";
    }

    @Override
    public String title() {
        return "ℹ О программе";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        // Статичный раздел.
    }
}
