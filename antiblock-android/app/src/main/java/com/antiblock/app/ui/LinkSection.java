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
import com.antiblock.app.logic.OpenLogic;
import com.antiblock.app.logic.PlayerLogic;
import com.antiblock.app.model.Method;

/**
 * «Открой любую ссылку»: разбор адреса, список способов и автоматический
 * выбор рабочего. Сюда же попадает текст из «Поделиться».
 */
public final class LinkSection implements Section {

    private final MainActivity host;
    private final LinearLayout root;
    private final EditText input;
    private final LinearLayout result;

    public LinkSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        LinearLayout panel = Ui.panel(c, "🔗 Открой любую ссылку");
        Ui.add(panel, Ui.hint(c, Guides.LINK_HINT), 8);
        input = Ui.input(c, "https://… или текст со ссылкой", true);
        Ui.add(panel, input, 10);
        Ui.Flow row = Ui.flow(c);
        row.addView(Ui.button(c, "🚀 Открыть", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                open();
            }
        }));
        row.addView(Ui.button(c, "🧹 Очистить", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                input.setText("");
                result.removeAllViews();
            }
        }));
        Ui.add(panel, row, 10);
        Ui.add(root, panel);
        result = Ui.column(c);
        Ui.add(root, result, 12);
    }

    @Override
    public String id() {
        return "link";
    }

    @Override
    public String title() {
        return "🔗 Ссылка";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        // Разметка статична; результат остаётся с прошлого раза.
    }

    /** Открыть текст, которым поделились из другого приложения. */
    public void openText(String text) {
        input.setText(text);
        open();
    }

    private void open() {
        final String raw = input.getText().toString().trim();
        if (raw.isEmpty()) {
            host.toast("Вставь ссылку");
            return;
        }
        final String videoId = PlayerLogic.videoIdFrom(raw);
        if (!videoId.isEmpty() && host.engine().prefs.playerFirst) {
            host.openPlayer(videoId);
            return;
        }
        result.removeAllViews();
        final TextView status = Ui.status(host, "Разбираю ссылку…");
        Ui.add(result, status, 10);
        host.engine().prepareLink(raw, new Engine.Done<Engine.Prepared>() {
            @Override
            public void on(Engine.Prepared prepared) {
                result.removeAllViews();
                if (prepared == null || !prepared.target.ok) {
                    String err = prepared == null || prepared.target.err.isEmpty()
                            ? "Не удалось разобрать ссылку" : prepared.target.err;
                    Ui.add(result, Ui.text(host, "❌ " + err, Ui.BAD, 14), 10);
                    return;
                }
                render(prepared, videoId);
            }
        });
    }

    private void render(final Engine.Prepared prepared, final String videoId) {
        Context c = host;
        LinearLayout panel = Ui.panel(c, "Что это");
        Ui.add(panel, Ui.text(c, prepared.target.label, Ui.INK, 15), 8);
        Ui.add(panel, Ui.hint(c, prepared.target.url), 4);
        if (!prepared.built.note.isEmpty()) Ui.add(panel, Ui.hint(c, prepared.built.note), 6);

        final TextView status = Ui.status(c, "");
        status.setVisibility(View.GONE);

        if (!videoId.isEmpty()) {
            Ui.add(panel, Ui.button(c, "▶ Смотреть во встроенном плеере", true, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.openPlayer(videoId);
                }
            }), 10);
        }
        Ui.add(panel, Ui.button(c, "🚀 Открыть автоматически", videoId.isEmpty(), new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openAuto(prepared, status);
            }
        }), 10);
        Ui.add(panel, status, 8);
        Ui.add(result, panel);

        LinearLayout methods = Ui.panel(c, "Способы (" + prepared.built.methods.size() + ")");
        for (final Method m : prepared.built.methods) {
            Ui.add(methods, Ui.wideButton(c, m.label, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    host.engine().openUri(m.url, false);
                }
            }), 6);
        }
        Ui.add(result, methods, 10);
    }

    private void openAuto(final Engine.Prepared prepared, final TextView status) {
        status.setVisibility(View.VISIBLE);
        status.setText("Пробую…");
        status.setTextColor(Ui.DIM);
        host.engine().openLink(prepared.target, new OpenLogic.Progress() {
            @Override
            public void stage(final String text) {
                host.engine().post(new Runnable() {
                    @Override
                    public void run() {
                        status.setText(text);
                    }
                });
            }
        }, new Engine.Done<Engine.LinkResult>() {
            @Override
            public void on(Engine.LinkResult res) {
                if (res == null || res.outcome == null) {
                    status.setText("Не удалось проверить способы");
                    status.setTextColor(Ui.BAD);
                } else if ("app".equals(res.outcome.opened)) {
                    status.setText("✅ Открыто в приложении");
                    status.setTextColor(Ui.OK);
                } else if ("web".equals(res.outcome.opened) && res.outcome.win != null) {
                    status.setText("✅ Открыто: " + res.outcome.win.m.label
                            + (res.outcome.win.ms > 0 ? " · " + res.outcome.win.ms + " мс" : ""));
                    status.setTextColor(Ui.OK);
                } else {
                    status.setText("❌ Ни один способ не ответил. Попробуй VPN (раздел «Сервисы») или диагностику.");
                    status.setTextColor(Ui.BAD);
                }
            }
        });
    }
}
