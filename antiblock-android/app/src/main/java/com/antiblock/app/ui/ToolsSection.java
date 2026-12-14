package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.LinearLayout;

import com.antiblock.app.Guides;
import com.antiblock.app.MainActivity;

/**
 * Инструменты обхода, сводка по технологиям, «как это работает» и ограничения.
 * Раздел статичен: данные не зависят от сети.
 */
public final class ToolsSection implements Section {

    private final LinearLayout root;

    public ToolsSection(MainActivity host) {
        Context c = host;
        root = Ui.column(c);

        LinearLayout tools = Ui.panel(c, "🧰 Инструменты");
        Ui.add(tools, Ui.hint(c, Guides.TOOLS_HINT), 8);
        for (String[] tool : Guides.TOOLS) {
            Ui.add(tools, Ui.text(c, "• " + tool[0], Ui.INK, 15), 10);
            Ui.add(tools, Ui.hint(c, tool[1]), 2);
        }
        Ui.add(root, tools);

        LinearLayout tech = Ui.panel(c, "🧪 Что работает сейчас");
        Ui.add(tech, Ui.hint(c, Guides.NEW_TECH), 8);
        Ui.add(root, tech, 10);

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
        return "tools";
    }

    @Override
    public String title() {
        return "🧰 Инструменты";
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
