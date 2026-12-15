package com.antiblock.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.antiblock.app.ui.Ui;

import java.util.List;

/**
 * Отдельное окно журнала: ошибки, что запускается и сколько времени прошло.
 *
 * Сверху — операции, которые идут прямо сейчас (время обновляется каждую
 * секунду). Ниже — записи, новые сверху: «+мм:сс» с запуска приложения,
 * время на часах, значок, сколько длилась операция и что случилось.
 */
public class LogActivity extends Activity {

    private static final String TAG = "Antiblock";
    /** Сколько последних записей показываем. */
    private static final int SHOW_MAX = 300;
    private static final int FILTER_ALL = 0;
    private static final int FILTER_ERRORS = 1;
    private static final int FILTER_LAUNCHES = 2;

    private LinearLayout activeBox;
    private LinearLayout list;
    private Button filterAll;
    private Button filterErrors;
    private Button filterLaunches;
    private int filter = FILTER_ALL;
    private int shownRevision = -1;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        @Override
        public void run() {
            render();
        }
    };
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            renderActive();
            main.postDelayed(this, 1000L);
        }
    };
    private final EventLog.Listener listener = new EventLog.Listener() {
        @Override
        public void onChanged() {
            main.post(refresh);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(build());
        EventLog.info("Журнал", "окно журнала открыто");
        Log.i(TAG, "log window shown");
        render();
        renderActive();
    }

    @Override
    protected void onResume() {
        super.onResume();
        EventLog.setListener(listener);
        render();
        renderActive();
        main.removeCallbacks(tick);
        main.postDelayed(tick, 1000L);
    }

    @Override
    protected void onPause() {
        EventLog.setListener(null);
        main.removeCallbacks(tick);
        main.removeCallbacks(refresh);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        Log.i(TAG, "log window closed");
        super.onDestroy();
    }

    // ─── Разметка ──────────────────────────────────────────────────────────

    private View build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Ui.BG);

        LinearLayout header = Ui.column(this);
        header.setPadding(Ui.dp(this, 14), Ui.dp(this, 12), Ui.dp(this, 14), Ui.dp(this, 6));

        LinearLayout top = Ui.row(this);
        TextView title = Ui.text(this, "📜 Журнал", Ui.INK, 20);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        top.addView(title, Ui.grow());
        top.addView(Ui.button(this, "Копировать", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                copy();
            }
        }));
        top.addView(Ui.button(this, "Очистить", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                EventLog.clear();
                EventLog.info("Журнал", "журнал очищен");
            }
        }));
        Ui.add(header, top, 0);

        LinearLayout filters = Ui.row(this);
        filterAll = filterButton("Все", FILTER_ALL);
        filterErrors = filterButton("Ошибки", FILTER_ERRORS);
        filterLaunches = filterButton("Запуски", FILTER_LAUNCHES);
        filters.addView(filterAll, Ui.grow());
        LinearLayout.LayoutParams second = Ui.grow();
        second.leftMargin = Ui.dp(this, 8);
        filters.addView(filterErrors, second);
        LinearLayout.LayoutParams third = Ui.grow();
        third.leftMargin = Ui.dp(this, 8);
        filters.addView(filterLaunches, third);
        Ui.add(header, filters, 8);

        Ui.add(header, Ui.hint(this, "«+мм:сс» — сколько прошло с запуска приложения, затем время на часах; "
                + "в конце строки — сколько длилась операция."), 8);

        activeBox = Ui.column(this);
        Ui.add(header, activeBox, 8);
        root.addView(header);

        ScrollView scroll = new ScrollView(this);
        list = Ui.column(this);
        list.setPadding(Ui.dp(this, 12), Ui.dp(this, 4), Ui.dp(this, 12), Ui.dp(this, 28));
        scroll.addView(list);
        root.addView(scroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        return root;
    }

    private Button filterButton(String label, final int mode) {
        Button b = Ui.button(this, label, false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                filter = mode;
                styleFilters();
                shownRevision = -1;
                render();
            }
        });
        return b;
    }

    private void styleFilters() {
        Ui.style(filterAll, filter == FILTER_ALL);
        Ui.style(filterErrors, filter == FILTER_ERRORS);
        Ui.style(filterLaunches, filter == FILTER_LAUNCHES);
    }

    // ─── Содержимое ────────────────────────────────────────────────────────

    private void render() {
        int revision = EventLog.revision();
        if (revision == shownRevision) return;
        shownRevision = revision;
        styleFilters();
        list.removeAllViews();
        List<EventLog.Entry> entries = EventLog.snapshot();
        int shown = 0;
        for (int i = entries.size() - 1; i >= 0 && shown < SHOW_MAX; i--) {
            EventLog.Entry entry = entries.get(i);
            if (!matches(entry)) continue;
            shown++;
            Ui.add(list, Ui.text(this, EventLog.line(entry), colorOf(entry.level), 13), 10);
        }
        if (shown == 0) {
            Ui.add(list, Ui.hint(this, filter == FILTER_ALL ? "Записей пока нет."
                    : "В этом фильтре записей нет."), 8);
        }
    }

    private boolean matches(EventLog.Entry entry) {
        if (filter == FILTER_ERRORS) return entry.level == EventLog.ERROR || entry.level == EventLog.WARN;
        if (filter == FILTER_LAUNCHES) return entry.level == EventLog.LAUNCH;
        return true;
    }

    private int colorOf(int level) {
        switch (level) {
            case EventLog.LAUNCH: return Ui.ACCENT;
            case EventLog.WARN: return Ui.WARN;
            case EventLog.ERROR: return Ui.BAD;
            default: return Ui.INK;
        }
    }

    private void renderActive() {
        activeBox.removeAllViews();
        List<EventLog.Op> ops = EventLog.active();
        if (ops.isEmpty()) {
            Ui.add(activeBox, Ui.status(this, "Сейчас ничего не выполняется."), 0);
            return;
        }
        long now = System.currentTimeMillis();
        for (EventLog.Op op : ops) {
            Ui.add(activeBox, Ui.text(this, "⏳ " + op.name + " — " + EventLog.duration(Math.max(0L, now - op.started)),
                    Ui.INK, 14), 4);
        }
    }

    private void copy() {
        StringBuilder sb = new StringBuilder();
        for (EventLog.Entry entry : EventLog.snapshot()) {
            sb.append(EventLog.format(entry)).append('\n');
        }
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm == null) {
            Toast.makeText(this, "Буфер обмена недоступен", Toast.LENGTH_SHORT).show();
            return;
        }
        cm.setPrimaryClip(ClipData.newPlainText("Журнал Антиблока", sb.toString()));
        Toast.makeText(this, "Журнал скопирован", Toast.LENGTH_SHORT).show();
    }
}
