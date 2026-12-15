package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.Guides;
import com.antiblock.app.MainActivity;
import com.antiblock.app.logic.PlayerLogic;
import com.antiblock.app.logic.Texts;

/**
 * Поиск по YouTube через альтернативные клиенты (Invidious, Piped).
 * Само видео открывает встроенный плеер — PlayerActivity.
 */
public final class PlayerSection implements Section {

    private static final int MAX_RESULTS = 20;

    private final MainActivity host;
    private final LinearLayout root;
    private final EditText input;
    private final TextView status;
    private final LinearLayout results;

    public PlayerSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        LinearLayout panel = Ui.panel(c, "🎬 Смотреть YouTube — прямо здесь");
        Ui.add(panel, Ui.hint(c, Guides.PLAYER_HINT), 8);
        input = Ui.input(c, "Ссылка на видео или что посмотреть", false);
        Ui.add(panel, input, 10);
        Ui.Flow row = Ui.flow(c);
        row.addView(Ui.button(c, "🔍 Найти", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                search();
            }
        }));
        row.addView(Ui.button(c, "🧹 Очистить", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                input.setText("");
                results.removeAllViews();
                status.setText("");
            }
        }));
        Ui.add(panel, row, 10);
        status = Ui.status(c, "");
        Ui.add(panel, status, 10);
        Ui.add(panel, Ui.hint(c, Guides.PLAYER_HONEST), 8);
        Ui.add(root, panel);
        results = Ui.column(c);
        Ui.add(root, results, 12);
    }

    @Override
    public String id() {
        return "player";
    }

    @Override
    public String title() {
        return "🎬 Плеер";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        // Результаты остаются с прошлого поиска.
    }

    private void search() {
        final String query = input.getText().toString().trim();
        if (query.isEmpty()) {
            host.toast("Напиши, что хочешь посмотреть");
            return;
        }
        String videoId = PlayerLogic.videoIdFrom(query);
        if (!videoId.isEmpty()) {
            host.openPlayer(videoId);
            return;
        }
        results.removeAllViews();
        status.setText("Ищу через альтернативные клиенты…");
        status.setTextColor(Ui.DIM);
        host.engine().search(query, new Engine.Done<PlayerLogic.SearchResult>() {
            @Override
            public void on(PlayerLogic.SearchResult found) {
                results.removeAllViews();
                if (found == null || found.items.isEmpty()) {
                    status.setText("❌ Ни один клиент не ответил. Попробуй VPN (раздел «Сервисы») или открой видео по прямой ссылке.");
                    status.setTextColor(Ui.BAD);
                    return;
                }
                status.setText("Найдено: " + found.items.size()
                        + (found.source != null ? " · источник: " + found.source.label() : ""));
                status.setTextColor(Ui.OK);
                int count = Math.min(MAX_RESULTS, found.items.size());
                for (int i = 0; i < count; i++) {
                    final PlayerLogic.Item item = found.items.get(i);
                    StringBuilder label = new StringBuilder(item.title);
                    StringBuilder meta = new StringBuilder();
                    if (item.author != null && !item.author.isEmpty()) meta.append(item.author);
                    if (item.duration > 0) {
                        if (meta.length() > 0) meta.append(" · ");
                        meta.append(Texts.fmtDuration(item.duration));
                    }
                    if (item.views > 0) {
                        if (meta.length() > 0) meta.append(" · ");
                        meta.append(Texts.fmtCount(item.views));
                    }
                    if (meta.length() > 0) label.append('\n').append(meta);
                    Button b = Ui.wideButton(host, label.toString(), new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            host.openPlayer(item.id);
                        }
                    });
                    Ui.add(results, b, 8);
                }
            }
        });
    }
}
