package com.antiblock.app.ui;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.TypedValue;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.EventLog;
import com.antiblock.app.MainActivity;
import com.antiblock.app.logic.InstanceLogic;
import com.antiblock.app.logic.VpnLogic;
import com.antiblock.app.vpn.AntiblockVpnService;

/**
 * Первая вкладка приложения: одна кнопка «Включить всё».
 *
 * Нажал — и приложение само проходит по шагам: списки → способы → подписки →
 * зеркала → VPN. У каждого шага своя строка: что делается и что получилось.
 * На последнем шаге приложение проверяет, включён ли VPN-туннель. Если нет —
 * открывает VPN-клиент (Hiddify, v2rayNG, NekoBox, Karing) и добавляет в него
 * подписку: включить подключение в клиенте может только человек.
 *
 * Всё остальное живёт на вкладке «Разделы».
 */
public final class OneTapSection implements Section {

    private static final String TAG = "Antiblock";
    private static final String[] NAMES = { "lists", "ways", "subs", "mirrors", "vpn" };
    private static final String[] LABELS = { "Списки", "Способы", "Подписки", "Зеркала", "VPN" };
    private static final String[] BUSY = {
            "загружаю…",
            "проверяю, какие отвечают…",
            "ищу живой канал…",
            "проверяю…",
            "проверяю VPN…",
    };
    private static final int LAST = NAMES.length - 1;
    private static final String BUTTON_LABEL = "🚀 Включить всё";
    /** Если шаг не ответил за это время — считаем, что он не получился. */
    private static final long WATCHDOG_MS = 360_000L;

    private static final int PENDING = 0;
    private static final int RUNNING = 1;
    private static final int OK = 2;
    private static final int WARN = 3;
    private static final int FAIL = 4;
    private static final String[] ICONS = { "⚪", "⏳", "✅", "⚠", "❌" };
    private static final int[] COLORS = { Ui.DIM, Ui.INK, Ui.OK, Ui.WARN, Ui.BAD };

    private final MainActivity host;
    private final LinearLayout root;
    private final Button power;
    private final TextView summary;
    private final Button services;
    private final TextView[] rows = new TextView[NAMES.length];
    private final int[] states = new int[NAMES.length];
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable watchdog = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            Log.e(TAG, "onetap failed: нет ответа на шаге " + NAMES[step]);
            set(step, FAIL, LABELS[step] + ": не дождался ответа");
            finish();
        }
    };
    private boolean running;
    private boolean finished;
    private int step;
    private long op;
    /** Номер запуска: ответы прошлого запуска не трогают строки нового. */
    private int generation;

    public OneTapSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);

        LinearLayout panel = Ui.panel(c, "⚡ Всё — одной кнопкой");
        Ui.add(panel, Ui.hint(c, "Одна кнопка: приложение само загрузит списки, проверит способы, подписки и зеркала, "
                + "а если VPN выключен — откроет VPN-клиент и добавит в него подписку. "
                + "Всё остальное — на вкладке «Разделы»."), 8);

        power = Ui.button(c, BUTTON_LABEL, true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                start();
            }
        });
        power.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        power.setMinimumHeight(Ui.dp(c, 72));
        Ui.add(panel, power, 14);

        for (int i = 0; i < NAMES.length; i++) {
            rows[i] = Ui.text(c, "", Ui.DIM, 15);
            Ui.add(panel, rows[i], 10);
        }

        summary = Ui.text(c, "", Ui.INK, 15);
        summary.setVisibility(View.GONE);
        Ui.add(panel, summary, 14);

        services = Ui.button(c, "🚀 К сервисам", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                host.showSection("vpn");
            }
        });
        services.setVisibility(View.GONE);
        Ui.add(panel, services, 10);

        Ui.add(root, panel);
        showIdle();
    }

    @Override
    public String id() {
        return "start";
    }

    @Override
    public String title() {
        return "⚡ Включить";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        if (!running && !finished) showIdle();
    }

    /** Кнопку нажали: пройти все шаги по очереди. */
    public void start() {
        if (running) return;
        running = true;
        finished = false;
        step = 0;
        generation++;
        op = EventLog.begin("Включить всё");
        power.setEnabled(false);
        power.setText("⏳ Включаю…");
        summary.setVisibility(View.GONE);
        services.setVisibility(View.GONE);
        for (int i = 0; i < rows.length; i++) set(i, PENDING, LABELS[i] + ": ждёт очереди");
        Log.i(TAG, "onetap started");
        main.postDelayed(watchdog, WATCHDOG_MS);
        run(0);
    }

    /** Приложение вернулось на экран: VPN могли включить в клиенте. */
    public void onVpn(Engine.VpnState state) {
        if (running || state == null) return;
        int decision = state.decision();
        if (!finished) {
            // До первого нажатия показываем то, что уже известно.
            set(LAST, decision == VpnLogic.VPN_WORKS ? OK : decision == VpnLogic.VPN_NO_CLIENT ? PENDING : WARN,
                    VpnLogic.state(decision, state.client));
            return;
        }
        if (AntiblockVpnService.isRunning()) {
            set(LAST, OK, "VPN: работает встроенный обход");
            updateSummary();
        } else if (decision == VpnLogic.VPN_WORKS) {
            set(LAST, OK, VpnLogic.state(decision, state.client));
            updateSummary();
        } else if (states[LAST] == OK) {
            set(LAST, WARN, VpnLogic.state(decision, state.client));
            updateSummary();
        }
    }

    // ─── Шаги ──────────────────────────────────────────────────────────────

    private void run(int index) {
        step = index;
        set(index, RUNNING, LABELS[index] + ": " + BUSY[index]);
        final int gen = generation;
        switch (index) {
            case 0:
                host.engine().ensureData(new Engine.Done<Void>() {
                    @Override
                    public void on(Void value) {
                        onStep(gen, 0, value);
                    }
                });
                break;
            case 1:
                host.checkAll(new Engine.Done<int[]>() {
                    @Override
                    public void on(int[] count) {
                        onStep(gen, 1, count);
                    }
                });
                break;
            case 2:
                host.engine().checkSubs(new Engine.Done<Engine.SubsState>() {
                    @Override
                    public void on(Engine.SubsState state) {
                        onStep(gen, 2, state);
                    }
                });
                break;
            case 3:
                host.engine().checkMirrors(new Engine.Done<int[]>() {
                    @Override
                    public void on(int[] result) {
                        onStep(gen, 3, result);
                    }
                });
                break;
            default:
                host.engine().checkVpn(true, new Engine.Done<Engine.VpnState>() {
                    @Override
                    public void on(Engine.VpnState state) {
                        onStep(gen, LAST, state);
                    }
                });
                break;
        }
    }

    /** Ответ шага пришёл: записать строку и перейти к следующему. */
    private void onStep(int gen, int index, Object value) {
        if (!running || gen != generation) return;
        try {
            describe(index, value);
        } catch (RuntimeException e) {
            Log.e(TAG, "onetap failed at " + NAMES[index] + ": " + e, e);
            EventLog.error("Включить всё", "шаг «" + LABELS[index] + "»: " + e);
            set(index, FAIL, LABELS[index] + ": ошибка — см. журнал");
        }
        if (index < LAST) run(index + 1);
        else finish();
    }

    private void describe(int index, Object value) {
        switch (index) {
            case 0: {
                InstanceLogic.Instances inst = host.engine().instances();
                if (inst == null) {
                    set(0, WARN, "Списки: сеть не ответила — работаю на встроенном резерве");
                } else {
                    set(0, OK, "Списки: " + host.engine().autoProxies().size() + " прокси · клиенты YouTube "
                            + inst.inv.size() + " + " + inst.piped.size());
                }
                return;
            }
            case 1: {
                int[] count = (int[]) value;
                if (count == null) {
                    set(1, FAIL, "Способы: не удалось проверить");
                } else if (count[1] == 0) {
                    set(1, WARN, "Способы: нечего проверять");
                } else if (count[0] == 0) {
                    set(1, FAIL, "Способы: ни один не ответил");
                } else {
                    set(1, OK, "Способы: отвечают " + count[0] + " из " + count[1]);
                }
                return;
            }
            case 2: {
                Engine.SubsState state = (Engine.SubsState) value;
                if (state == null || state.best == null) {
                    set(2, WARN, "Подписки: каналы не ответили — есть резервная");
                } else {
                    set(2, OK, "Подписки: " + state.best.name + ", узлов: " + state.nodes);
                }
                return;
            }
            case 3: {
                int[] result = (int[]) value;
                if (result == null) {
                    set(3, WARN, "Зеркала: не удалось проверить");
                    return;
                }
                int ok = 0;
                for (int v : result) {
                    if (v == 1) ok++;
                }
                set(3, ok > 0 ? OK : FAIL, "Зеркала: отвечают " + ok + " из " + result.length);
                return;
            }
            default: {
                Engine.VpnState state = (Engine.VpnState) value;
                if (state == null) {
                    set(LAST, FAIL, "VPN: не удалось проверить");
                    return;
                }
                int decision = state.decision();
                if (AntiblockVpnService.isRunning()) {
                    // Работает встроенный обход — сторонний клиент не нужен.
                    set(LAST, OK, "VPN: работает встроенный обход");
                } else if (decision == VpnLogic.VPN_WORKS) {
                    set(LAST, OK, VpnLogic.brief(decision, state.client));
                } else if (state.client != null) {
                    host.openVpn();
                    set(LAST, WARN, VpnLogic.brief(decision, state.client));
                } else {
                    // Клиента нет: не тянем на страницу установки, а напоминаем про встроенный обход.
                    set(LAST, WARN, "VPN: нет клиента — включи «Обход белых списков» кнопкой выше");
                }
            }
        }
    }

    private void finish() {
        running = false;
        finished = true;
        main.removeCallbacks(watchdog);
        power.setEnabled(true);
        power.setText(BUTTON_LABEL);
        summary.setVisibility(View.VISIBLE);
        services.setVisibility(View.VISIBLE);
        updateSummary();
        int ok = 0;
        int failed = 0;
        int warned = 0;
        for (int state : states) {
            if (state == OK) ok++;
            else if (state == FAIL) failed++;
            else if (state == WARN) warned++;
        }
        Log.i(TAG, "onetap done ok=" + ok + " failed=" + failed + " of=" + rows.length);
        EventLog.end(op, failed > 0 ? EventLog.ERROR : warned > 0 ? EventLog.WARN : EventLog.LAUNCH,
                "успешно: " + ok + ", с предупреждением: " + warned + ", ошибок: " + failed);
        host.refreshStatus();
    }

    // ─── Строки ────────────────────────────────────────────────────────────

    private void set(int index, int state, String text) {
        states[index] = state;
        rows[index].setText(ICONS[state] + " " + text);
        rows[index].setTextColor(COLORS[state]);
    }

    /** До первого нажатия: что известно уже сейчас. */
    private void showIdle() {
        for (int i = 0; i < rows.length; i++) set(i, PENDING, LABELS[i]);
        onVpn(host.engine().lastVpn());
    }

    private void updateSummary() {
        int failed = 0;
        int warned = 0;
        for (int state : states) {
            if (state == FAIL) failed++;
            else if (state == WARN) warned++;
        }
        if (failed > 0) {
            summary.setText("⚠ Включено не всё — смотри строки выше");
            summary.setTextColor(Ui.WARN);
        } else if (warned > 0) {
            summary.setText("Почти всё включено — смотри строки с ⚠");
            summary.setTextColor(Ui.WARN);
        } else {
            summary.setText("✅ Всё включено");
            summary.setTextColor(Ui.OK);
        }
    }
}
