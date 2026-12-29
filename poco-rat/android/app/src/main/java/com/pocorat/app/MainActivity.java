package com.pocorat.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Главный экран «Пискли» — крыски для Poco X6 5G.
 *
 * Всё управление здесь продублировано в уведомлении службы RatService:
 * красная кнопка «⏻ Выключить крыску» в шторке мгновенно убирает крыску
 * с экрана (окно оверлея снимается, foreground-уведомление гасится).
 */
public class MainActivity extends Activity {
    private static final int REQ_NOTIF = 77;

    private SharedPreferences prefs;
    private RatView preview;
    private TextView statusPerm, statusNotif, statusRun, statusHome, statusUpdate;
    private Button btnPause, btnUpdate;
    private Switch swPassTouch;

    private float dp(float v) { return v * getResources().getDisplayMetrics().density; }

    private SharedPreferences ratPrefs() {
        return getSharedPreferences("rat", MODE_PRIVATE);
    }

    private boolean isRunning() {
        return ratPrefs().getBoolean("running", false);
    }

    private void sendAction(String action) {
        Intent i = new Intent(this, RatService.class).setAction(action);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
        else startService(i);
    }

    private void sendToy(int kind) {
        if (preview != null) preview.throwToy(kind);
        if (isRunning()) {
            Intent i = new Intent(this, RatService.class).setAction(RatService.ACTION_TOY);
            i.putExtra(RatService.EXTRA_TOY, kind);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
            else startService(i);
        } else {
            Toast.makeText(this, "Крыска играет в превью. Нажми «Запустить крыску» — "
                    + "и она побежит поверх всех приложений.", Toast.LENGTH_LONG).show();
        }
    }

    private Button bigButton(String text, int bg, int fg) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTypeface(b.getTypeface(), android.graphics.Typeface.BOLD);
        b.setTextColor(fg);
        GradientDrawable g = new GradientDrawable();
        g.setColor(bg);
        g.setCornerRadius(dp(16));
        b.setBackground(g);
        b.setMinimumHeight((int) dp(56));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) dp(56));
        lp.bottomMargin = (int) dp(10);
        b.setLayoutParams(lp);
        return b;
    }

    private TextView label(String text, int size, int color) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setLineSpacing(dp(3), 1f);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = (int) dp(8);
        t.setLayoutParams(lp);
        return t;
    }

    private Switch settingSwitch(String text, boolean checked,
                                 CompoundButton.OnCheckedChangeListener l) {
        Switch s = new Switch(this);
        s.setText(text);
        s.setTextColor(Color.WHITE);
        s.setTextSize(15);
        s.setChecked(checked);
        if (l != null) s.setOnCheckedChangeListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) dp(52));
        lp.bottomMargin = (int) dp(6);
        s.setLayoutParams(lp);
        return s;
    }

    private void refreshUpdateUi() {
        java.io.File pending = Updater.pendingFile(this);
        if (btnUpdate != null) {
            if (pending != null) {
                btnUpdate.setText("⬇ Установить обновление " + Updater.pendingName(this));
                btnUpdate.setVisibility(View.VISIBLE);
            } else {
                btnUpdate.setVisibility(View.GONE);
            }
        }
        if (statusUpdate != null) {
            if (pending != null) {
                statusUpdate.setText("✅ Обновление " + Updater.pendingName(this)
                        + " уже скачалось само — нажми оранжевую кнопку.");
            } else if (Updater.isEnabled(this)) {
                statusUpdate.setText("🔄 Автообновление ВКЛ: новые версии сами качаются с GitHub "
                        + "в фоне (текущая: " + BuildConfig.VERSION_NAME + ")");
            } else {
                statusUpdate.setText("🔄 Автообновление ВЫКЛ (текущая: " + BuildConfig.VERSION_NAME + ")");
            }
        }
    }

    private void checkForUpdate(boolean force) {
        if (statusUpdate != null) statusUpdate.setText("🔄 Проверяю обновления на GitHub…");
        Updater.checkAsync(this, force, new Updater.Callback() {
            @Override public void onResult(final Updater.Info info, final java.io.File apk,
                                           final String error) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        if (apk != null) {
                            refreshUpdateUi();
                            Toast.makeText(MainActivity.this,
                                    "Обновление скачалось! Нажми оранжевую кнопку.",
                                    Toast.LENGTH_LONG).show();
                        } else if (error == null && info != null) {
                            if (statusUpdate != null) {
                                statusUpdate.setText("✅ Стоит последняя версия "
                                        + BuildConfig.VERSION_NAME + " — обновлять нечего");
                            }
                        } else if (error != null && !"skip".equals(error)) {
                            if (statusUpdate != null) {
                                statusUpdate.setText("⚠️ Проверка обновлений: " + error
                                        + " (попробуй ещё раз позже)");
                            }
                        }
                        refreshStatus();
                    }
                });
            }
        });
    }

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = ratPrefs();

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(0xFF1B1035);
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) dp(16);
        root.setPadding(pad, pad, pad, pad);

        TextView title = label("🐀 Пискля — крыска на рабочем столе", 22, Color.WHITE);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        root.addView(title);
        root.addView(label("Настоящая крыска бегает не внутри этого окна, а буквально "
                + "на главном экране Poco X6 5G — поверх иконок, виджетов и обоев, "
                + "а ещё поверх игр и мессенджеров. Играет с сыром, клубком и шариком. "
                + "В шторке всегда есть красная кнопка «⏻ Выключить крыску».", 14, 0xFFD8D2FF));

        // превью: та же RatView, что бегает в оверлее
        preview = new RatView(this);
        GradientDrawable previewBg = new GradientDrawable();
        previewBg.setColor(0xFF2A1A5E);
        previewBg.setCornerRadius(dp(20));
        preview.setBackground(previewBg);
        LinearLayout.LayoutParams prevLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) dp(176));
        prevLp.bottomMargin = (int) dp(10);
        preview.setLayoutParams(prevLp);
        root.addView(preview);
        root.addView(label("👆 В превью можно тыкнуть крыску, сыр или пустое место — "
                + "она прибежит и поиграет.", 13, 0xFFB8B2E0));

        statusPerm = label("", 14, 0xFFFFD76A);
        statusNotif = label("", 14, 0xFFFFD76A);
        statusRun = label("", 14, 0xFF9DFFC4);
        statusHome = label("", 14, 0xFF9DFFC4);
        statusUpdate = label("", 14, 0xFFFFD76A);
        root.addView(statusPerm);
        root.addView(statusNotif);
        root.addView(statusRun);
        root.addView(statusHome);
        root.addView(statusUpdate);

        Button btnPerm = bigButton("🔓 Разрешить поверх рабочего стола и приложений", 0xFF3B2A6B, Color.WHITE);
        btnPerm.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            }
        });
        root.addView(btnPerm);

        Button btnNotifPerm = bigButton("🔔 Разрешить уведомления (кнопка выключения!)", 0xFF3B2A6B, Color.WHITE);
        btnNotifPerm.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (Build.VERSION.SDK_INT >= 33) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
                } else {
                    Toast.makeText(MainActivity.this, "Уведомления разрешены системой", Toast.LENGTH_SHORT).show();
                }
            }
        });
        root.addView(btnNotifPerm);

        Button btnStart = bigButton("▶ Пустить крыску на рабочий стол", 0xFF2FA84F, Color.WHITE);
        btnStart.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!Settings.canDrawOverlays(MainActivity.this)) {
                    Toast.makeText(MainActivity.this, "Сначала разреши «Поверх других приложений» 👆",
                            Toast.LENGTH_LONG).show();
                    return;
                }
                prefs.edit().putBoolean("paused", false).apply();
                if (preview != null) preview.setPaused(false);
                sendAction(RatService.ACTION_START);
                Toast.makeText(MainActivity.this, "Крыска побежала по рабочему столу! "
                        + "Выключить — красная кнопка в уведомлении (шторка вниз).", Toast.LENGTH_LONG).show();
                refreshStatus();
            }
        });
        root.addView(btnStart);

        // буквально на главный экран телефона — к иконкам и обоям Poco Launcher
        Button btnHome = bigButton("🏠 Показать крыску на рабочем столе", 0xFF1565C0, Color.WHITE);
        btnHome.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!isRunning()) {
                    Toast.makeText(MainActivity.this, "Сначала нажми зелёную кнопку выше 👆",
                            Toast.LENGTH_LONG).show();
                    return;
                }
                Intent home = new Intent(Intent.ACTION_MAIN);
                home.addCategory(Intent.CATEGORY_HOME);
                home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(home);
            }
        });
        root.addView(btnHome);

        btnPause = bigButton("⏸ Пауза", 0xFF8A6D00, Color.WHITE);
        btnPause.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!isRunning()) {
                    preview.setPaused(!preview.isPaused());
                    refreshStatus();
                    return;
                }
                sendAction(RatService.ACTION_PAUSE);
                // служба инвертирует pref; визуально подхватим после refreshStatus в onResume/след. тике
                preview.setPaused(!ratPrefs().getBoolean("paused", false));
                refreshStatus();
            }
        });
        root.addView(btnPause);

        LinearLayout toys = new LinearLayout(this);
        toys.setOrientation(LinearLayout.HORIZONTAL);
        Button bCheese = bigButton("🧀 Сыр", 0xFFB87900, Color.WHITE);
        Button bYarn = bigButton("🧶 Клубок", 0xFFB03060, Color.WHITE);
        Button bBell = bigButton("🔔 Шарик", 0xFF8A6D00, Color.WHITE);
        LinearLayout.LayoutParams toyLp = new LinearLayout.LayoutParams(0, (int) dp(56), 1f);
        toyLp.rightMargin = (int) dp(8);
        bCheese.setLayoutParams(toyLp);
        LinearLayout.LayoutParams toyLp2 = new LinearLayout.LayoutParams(0, (int) dp(56), 1f);
        toyLp2.rightMargin = (int) dp(8);
        bYarn.setLayoutParams(toyLp2);
        bBell.setLayoutParams(new LinearLayout.LayoutParams(0, (int) dp(56), 1f));
        bCheese.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { sendToy(RatView.TOY_CHEESE); }
        });
        bYarn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { sendToy(RatView.TOY_YARN); }
        });
        bBell.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { sendToy(RatView.TOY_BELL); }
        });
        toys.addView(bCheese); toys.addView(bYarn); toys.addView(bBell);
        LinearLayout.LayoutParams toysLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) dp(56));
        toysLp.bottomMargin = (int) dp(10);
        toys.setLayoutParams(toysLp);
        root.addView(toys);

        // красная кнопка — главная страховка: крыска исчезает сразу
        Button btnStop = bigButton("⏻ ВЫКЛЮЧИТЬ КРЫСКУ", 0xFFD81F2E, Color.WHITE);
        btnStop.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent stop = new Intent(MainActivity.this, RatService.class)
                        .setAction(RatService.ACTION_STOP);
                if (isRunning()) startService(stop);
                else stopService(stop);
                prefs.edit().putBoolean("running", false).putBoolean("paused", false).apply();
                if (preview != null) preview.setPaused(true);
                Toast.makeText(MainActivity.this, "Крыска выключена 🐀💤", Toast.LENGTH_SHORT).show();
                refreshStatus();
            }
        });
        root.addView(btnStop);

        swPassTouch = new Switch(this);
        swPassTouch.setText("Касания проходят сквозь крыску (не мешать приложениям)");
        swPassTouch.setTextColor(Color.WHITE);
        swPassTouch.setTextSize(15);
        swPassTouch.setChecked(prefs.getBoolean("pass_touch", true));
        swPassTouch.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                prefs.edit().putBoolean("pass_touch", checked).apply();
                if (isRunning()) {
                    // флаги окна меняются только пересозданием окна службы
                    stopService(new Intent(MainActivity.this, RatService.class));
                    sendAction(RatService.ACTION_START);
                }
            }
        });
        LinearLayout.LayoutParams swLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) dp(52));
        swLp.bottomMargin = (int) dp(6);
        swPassTouch.setLayoutParams(swLp);
        root.addView(swPassTouch);

        // --- буквально на рабочем столе: крыска знает, где главный экран ---
        root.addView(settingSwitch("🏠 Только на рабочем столе (в играх прятаться)",
                prefs.getBoolean("home_only", true),
                new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                        prefs.edit().putBoolean("home_only", checked).apply();
                        if (preview != null) preview.setOnHomeScreen(true);
                        if (isRunning()) sendAction(RatService.ACTION_START);
                        refreshStatus();
                    }
                }));

        Button btnUsage = bigButton("📊 Разрешить знать, когда ты на рабочем столе", 0xFF1565C0, Color.WHITE);
        btnUsage.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Открой вручную: Настройки → "
                            + "Приложения → Особый доступ → Доступ к статистике использования",
                            Toast.LENGTH_LONG).show();
                }
            }
        });
        root.addView(btnUsage);

        // --- автономность: после перезагрузки, без открывания приложения ---
        root.addView(settingSwitch("🚀 Сама запускаться после перезагрузки телефона",
                prefs.getBoolean("autostart", true),
                new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                        prefs.edit().putBoolean("autostart", checked).apply();
                    }
                }));

        // --- автономное автообновление с GitHub ---
        root.addView(settingSwitch("🔄 Автообновление (само скачает новую версию)",
                prefs.getBoolean("auto_update", true),
                new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                        prefs.edit().putBoolean("auto_update", checked).apply();
                        refreshUpdateUi();
                        if (checked) checkForUpdate(true);
                    }
                }));

        Button btnCheck = bigButton("🔄 Проверить обновления сейчас", 0xFF3B2A6B, Color.WHITE);
        btnCheck.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { checkForUpdate(true); }
        });
        root.addView(btnCheck);

        btnUpdate = bigButton("⬇ Установить обновление", 0xFFE65100, Color.WHITE);
        btnUpdate.setVisibility(View.GONE);
        btnUpdate.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                java.io.File pending = Updater.pendingFile(MainActivity.this);
                if (pending == null) { refreshUpdateUi(); return; }
                if (Build.VERSION.SDK_INT >= 26
                        && !getPackageManager().canRequestPackageInstalls()) {
                    Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                    Toast.makeText(MainActivity.this,
                            "Разреши установку из этого источника и нажми кнопку ещё раз",
                            Toast.LENGTH_LONG).show();
                    return;
                }
                startActivity(Updater.installIntent(MainActivity.this, pending));
            }
        });
        root.addView(btnUpdate);

        final TextView speedLabel = label("", 14, 0xFFD8D2FF);
        final SeekBar speedBar = new SeekBar(this);
        float mult = prefs.getFloat("speed_mult", 1f);
        speedBar.setMax(200);
        speedBar.setProgress(Math.round(mult * 100));
        speedLabel.setText("🏃 Скорость бега: " + Math.round(mult * 100) + "%");
        speedBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int p, boolean fromUser) {
                int v = Math.max(50, p);
                speedLabel.setText("🏃 Скорость бега: " + v + "%");
            }
            @Override public void onStartTrackingTouch(SeekBar s) { }
            @Override public void onStopTrackingTouch(SeekBar s) {
                float v = Math.max(50, s.getProgress()) / 100f;
                prefs.edit().putFloat("speed_mult", v).apply();
                if (preview != null) preview.reloadPrefs();
                if (isRunning()) sendAction(RatService.ACTION_START);
            }
        });
        root.addView(speedLabel);
        root.addView(speedBar);

        final String[] furNames = {"серая 🩶", "белая 🤍", "рыжая 🧡", "шоколад 🤎", "розовая 🩷"};
        Button btnFur = bigButton("🎨 Цвет шерсти: " + furNames[prefs.getInt("fur", 0)], 0xFF3B2A6B, Color.WHITE);
        btnFur.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                int next = (prefs.getInt("fur", 0) + 1) % furNames.length;
                prefs.edit().putInt("fur", next).apply();
                ((Button) v).setText("🎨 Цвет шерсти: " + furNames[next]);
                if (preview != null) preview.reloadPrefs();
                if (isRunning()) sendAction(RatService.ACTION_START);
            }
        });
        root.addView(btnFur);

        Button btnHyper = bigButton("⚙️ Настройки приложения (автозапуск и батарея)", 0xFF3B2A6B, Color.WHITE);
        btnHyper.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            }
        });
        root.addView(btnHyper);

        root.addView(label("📱 Poco X6 5G / HyperOS — чтобы крыску не убивала система:\n"
                + "1) Автозапуск — ВКЛ\n"
                + "2) Батарея → Без ограничений\n"
                + "3) Разрешить поверх других приложений — ВКЛ\n"
                + "4) Уведомления — ВКЛ (иначе не будет кнопки выключения в шторке)\n"
                + "5) Доступ к статистике использования — ВКЛ (тогда крыска знает,\n"
                + "   где рабочий стол, и живёт только там)\n\n"
                + "🐀 Крыска полностью непрозрачная — с тёмным контуром видна на любых обоях. "
                + "Прозрачно только пустое окно вокруг неё, иначе не было бы видно сам рабочий стол.\n"
                + "🔄 Автообновление: крыска сама проверяет GitHub раз в 6 часов и скачивает "
                + "новую версию в фоне; останется одно нажатие «Установить» из уведомления.\n"
                + "🚀 После перезагрузки телефона крыска сама возвращается на рабочий стол.\n\n"
                + "⏻ Как вырубить в любой момент: опусти шторку сверху → красная кнопка "
                + "«Выключить крыску» в уведомлении. Крыска исчезнет сразу и полностью.", 14, 0xFFD8D2FF));

        scroll.addView(root);
        setContentView(scroll);
        refreshStatus();
        if (Updater.isEnabled(this)) checkForUpdate(true);
    }

    private void refreshStatus() {
        if (statusPerm != null) {
            boolean ok = Settings.canDrawOverlays(this);
            statusPerm.setText(ok ? "✅ Поверх других приложений: разрешено"
                    : "⚠️ Поверх других приложений: НЕ разрешено — нажми кнопку ниже");
        }
        if (statusNotif != null) {
            boolean ok = true;
            if (Build.VERSION.SDK_INT >= 33) {
                ok = checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
            }
            statusNotif.setText(ok ? "✅ Уведомления: разрешены (кнопка выключения в шторке будет)"
                    : "⚠️ Уведомления запрещены — кнопка выключения в шторке не появится!");
        }
        if (statusRun != null) {
            boolean run = isRunning();
            boolean paused = ratPrefs().getBoolean("paused", false);
            statusRun.setText(run ? (paused ? "⏸ Крыска запущена и спит (пауза)"
                    : "🐀 Крыска бегает поверх приложений!")
                    : "💤 Крыска выключена");
        }
        if (btnPause != null) {
            boolean paused = ratPrefs().getBoolean("paused", false);
            btnPause.setText(paused ? "▶ Играть" : "⏸ Пауза");
        }
        if (statusHome != null) {
            boolean usage = RatService.hasUsageAccess(this);
            boolean homeOnly = ratPrefs().getBoolean("home_only", true);
            if (!usage) {
                statusHome.setText("⚠️ Крыска не знает, где рабочий стол: дай доступ "
                        + "«Статистика использования» (синяя кнопка ниже)");
            } else {
                statusHome.setText(homeOnly
                        ? "🏠 Крыска живёт на рабочем столе и прячется в других приложениях"
                        : "🏠 Крыска бегает везде; на рабочем столе — по сетке иконок");
            }
        }
        refreshUpdateUi();
    }

    @Override protected void onResume() {
        super.onResume();
        refreshStatus();
        if (preview != null) preview.reloadPrefs();
    }
}
