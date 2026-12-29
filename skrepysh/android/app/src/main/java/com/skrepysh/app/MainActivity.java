package com.skrepysh.app;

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
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Главный экран «Скрепыша» — офисного помощника в углу экрана.
 * Скрепыш всплывает поверх приложений, сам понимает обстановку
 * (AssistantBrain) и подсказывает по делу. Выключить можно красной
 * кнопкой в уведомлении шторки — она дублируется здесь.
 */
public class MainActivity extends Activity {
    private static final int REQ_NOTIF = 77;

    private SharedPreferences prefs;
    private ClippyView preview;
    private TextView statusPerm, statusNotif, statusRun, statusUsage, statusDevice, statusUpdate;
    private Button btnPause, btnUpdate;

    private float dp(float v) { return v * getResources().getDisplayMetrics().density; }

    private SharedPreferences store() {
        return getSharedPreferences("skrepysh", MODE_PRIVATE);
    }

    private boolean isRunning() {
        return store().getBoolean("running", false);
    }

    private void sendAction(String action) {
        Intent i = new Intent(this, AssistantService.class).setAction(action);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
        else startService(i);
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

    private void askPreviewTip() {
        AssistantBrain.Ctx bx = AssistantBrain.buildContext(this);
        bx.fgPackage = getPackageName();
        bx.fgLabel = "Скрепыш";
        bx.isHome = false;
        bx.assistantRunning = isRunning();
        AssistantBrain.Tip tip = AssistantBrain.ask(this, bx, true);
        if (preview != null && tip != null) preview.say(tip.text, tip.mood);
    }

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = store();
        DeviceProfile.ensureDetected(this);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(0xFF141A26);
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) dp(16);
        root.setPadding(pad, pad, pad, pad);

        TextView title = label("📎 Скрепыш — помощник в углу экрана", 22, Color.WHITE);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        root.addView(title);
        root.addView(label("Скрепыш живёт в углу поверх любого приложения, сам понимает, "
                + "что открыто (документ, браузер, игра, рабочий стол), и подсказывает по делу. "
                + "Учится на кнопках 👍/👎 ниже. Устройство определяется автоматически: "
                + "размер, плавность и советы подстраиваются под твой экран.", 14, 0xFFD8DEFF));

        // превью: тот же Скрепыш, что всплывает поверх экрана
        preview = new ClippyView(this);
        GradientDrawable previewBg = new GradientDrawable();
        previewBg.setColor(0xFF22304A);
        previewBg.setCornerRadius(dp(20));
        preview.setBackground(previewBg);
        LinearLayout.LayoutParams prevLp = new LinearLayout.LayoutParams(
                (int) dp(190), (int) dp(205));
        prevLp.gravity = Gravity.CENTER_HORIZONTAL;
        prevLp.bottomMargin = (int) dp(10);
        preview.setLayoutParams(prevLp);
        root.addView(preview);

        LinearLayout tipRow = new LinearLayout(this);
        tipRow.setOrientation(LinearLayout.HORIZONTAL);
        Button btnTip = bigButton("💡 Совет", 0xFF1565C0, Color.WHITE);
        Button btnGood = bigButton("👍 Полезно", 0xFF2FA84F, Color.WHITE);
        Button btnBad = bigButton("👎 Не надо", 0xFF8A6D00, Color.WHITE);
        LinearLayout.LayoutParams r1 = new LinearLayout.LayoutParams(0, (int) dp(56), 1.3f);
        r1.rightMargin = (int) dp(8);
        btnTip.setLayoutParams(r1);
        LinearLayout.LayoutParams r2 = new LinearLayout.LayoutParams(0, (int) dp(56), 1f);
        r2.rightMargin = (int) dp(8);
        btnGood.setLayoutParams(r2);
        btnBad.setLayoutParams(new LinearLayout.LayoutParams(0, (int) dp(56), 1f));
        btnTip.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { askPreviewTip(); }
        });
        btnGood.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                AssistantBrain.feedback(MainActivity.this, true);
                Toast.makeText(MainActivity.this, "Понял! Буду показывать такое чаще 📎", Toast.LENGTH_SHORT).show();
                askPreviewTip();
            }
        });
        btnBad.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                AssistantBrain.feedback(MainActivity.this, false);
                Toast.makeText(MainActivity.this, "Понял, эту тему приберёгу 🤐", Toast.LENGTH_SHORT).show();
                askPreviewTip();
            }
        });
        tipRow.addView(btnTip); tipRow.addView(btnGood); tipRow.addView(btnBad);
        LinearLayout.LayoutParams tipLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) dp(56));
        tipLp.bottomMargin = (int) dp(10);
        tipRow.setLayoutParams(tipLp);
        root.addView(tipRow);

        statusPerm = label("", 14, 0xFFFFD76A);
        statusNotif = label("", 14, 0xFFFFD76A);
        statusRun = label("", 14, 0xFF9DFFC4);
        statusUsage = label("", 14, 0xFF9DFFC4);
        statusDevice = label("", 14, 0xFF9DFFC4);
        statusUpdate = label("", 14, 0xFFFFD76A);
        root.addView(statusPerm);
        root.addView(statusNotif);
        root.addView(statusRun);
        root.addView(statusUsage);
        root.addView(statusDevice);
        root.addView(statusUpdate);

        Button btnPerm = bigButton("🔓 Разрешить всплывать поверх экрана", 0xFF3B4A6B, Color.WHITE);
        btnPerm.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            }
        });
        root.addView(btnPerm);

        Button btnNotifPerm = bigButton("🔔 Разрешить уведомления (кнопка выключения!)", 0xFF3B4A6B, Color.WHITE);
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

        Button btnUsage = bigButton("📊 Разрешить понимать, что открыто (для точных советов)", 0xFF1565C0, Color.WHITE);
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

        Button btnStart = bigButton("▶ Включить Скрепыша", 0xFF2FA84F, Color.WHITE);
        btnStart.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!Settings.canDrawOverlays(MainActivity.this)) {
                    Toast.makeText(MainActivity.this, "Сначала разреши «Поверх других приложений» 👆",
                            Toast.LENGTH_LONG).show();
                    return;
                }
                prefs.edit().putBoolean("paused", false).apply();
                if (preview != null) preview.setPaused(false);
                sendAction(AssistantService.ACTION_START);
                Toast.makeText(MainActivity.this, "Скрепыш включён! Он в углу экрана. "
                        + "Выключить — красная кнопка в уведомлении (шторка вниз).", Toast.LENGTH_LONG).show();
                refreshStatus();
            }
        });
        root.addView(btnStart);

        Button btnHome = bigButton("🏠 Показать Скрепыша на рабочем столе", 0xFF1565C0, Color.WHITE);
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
                    if (preview != null) preview.setPaused(!preview.isPaused());
                    refreshStatus();
                    return;
                }
                sendAction(AssistantService.ACTION_PAUSE);
                refreshStatus();
            }
        });
        root.addView(btnPause);

        Button btnStop = bigButton("⏻ ВЫКЛЮЧИТЬ СКРЕПЫША", 0xFFD81F2E, Color.WHITE);
        btnStop.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent stop = new Intent(MainActivity.this, AssistantService.class)
                        .setAction(AssistantService.ACTION_STOP);
                if (isRunning()) startService(stop);
                else stopService(stop);
                prefs.edit().putBoolean("running", false).putBoolean("paused", false).apply();
                Toast.makeText(MainActivity.this, "Скрепыш выключен 📎💤", Toast.LENGTH_SHORT).show();
                refreshStatus();
            }
        });
        root.addView(btnStop);

        root.addView(settingSwitch("🚀 Сама запускаться после перезагрузки телефона",
                prefs.getBoolean("autostart", true),
                new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                        prefs.edit().putBoolean("autostart", checked).apply();
                    }
                }));

        root.addView(settingSwitch("🔄 Автообновление (само скачает новую версию)",
                prefs.getBoolean("auto_update", true),
                new CompoundButton.OnCheckedChangeListener() {
                    @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                        prefs.edit().putBoolean("auto_update", checked).apply();
                        refreshUpdateUi();
                        if (checked) checkForUpdate(true);
                    }
                }));

        Button btnCheck = bigButton("🔄 Проверить обновления сейчас", 0xFF3B4A6B, Color.WHITE);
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

        Button btnDevice = bigButton("📱 Устройство: определить заново", 0xFF3B4A6B, Color.WHITE);
        btnDevice.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String s = DeviceProfile.detectAndSave(MainActivity.this);
                Toast.makeText(MainActivity.this, s, Toast.LENGTH_LONG).show();
                refreshStatus();
                if (isRunning()) sendAction(AssistantService.ACTION_START);
            }
        });
        root.addView(btnDevice);

        Button btnHyper = bigButton("⚙️ Настройки приложения (автозапуск и батарея)", 0xFF3B4A6B, Color.WHITE);
        btnHyper.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            }
        });
        root.addView(btnHyper);

        root.addView(label("📱 Чтобы Скрепыша не убивала система (Xiaomi/HyperOS):\n"
                + "1) Автозапуск — ВКЛ\n"
                + "2) Батарея → Без ограничений\n"
                + "3) Разрешить поверх других приложений — ВКЛ\n"
                + "4) Уведомления — ВКЛ (иначе не будет кнопки выключения в шторке)\n"
                + "5) Доступ к статистике использования — ВКЛ (тогда советы точные)\n\n"
                + "🧠 Как работает мозг: Скрепыш на телефоне сам следит за открытым "
                + "приложением, временем, батареей и настройками и решает, что подсказать. "
                + "Серверов и интернета для советов не нужно — сеть только для автообновления с GitHub.\n\n"
                + "⏻ Как вырубить в любой момент: опусти шторку сверху → красная кнопка "
                + "«Выключить Скрепыша» в уведомлении. Он исчезнет сразу и полностью.", 14, 0xFFD8DEFF));

        scroll.addView(root);
        setContentView(scroll);
        refreshStatus();
        if (Updater.isEnabled(this)) checkForUpdate(true);
        askPreviewTip();
    }

    private void refreshStatus() {
        if (statusPerm != null) {
            boolean ok = Settings.canDrawOverlays(this);
            statusPerm.setText(ok ? "✅ Поверх экрана: разрешено"
                    : "⚠️ Поверх экрана: НЕ разрешено — нажми кнопку ниже");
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
            boolean paused = store().getBoolean("paused", false);
            statusRun.setText(run ? (paused ? "⏸ Скрепыш запущен и спит (пауза)"
                    : "📎 Скрепыш помогает в углу экрана!")
                    : "💤 Скрепыш выключен");
        }
        if (btnPause != null) {
            btnPause.setText(store().getBoolean("paused", false) ? "▶ Дальше" : "⏸ Пауза");
        }
        if (statusUsage != null) {
            statusUsage.setText(AssistantBrain.hasUsageAccess(this)
                    ? "✅ Понимает, что открыто — советы точные"
                    : "⚠️ Не видит открытые приложения — дай доступ к статистике (синяя кнопка)");
        }
        if (statusDevice != null) {
            statusDevice.setText(DeviceProfile.summary(this));
        }
        refreshUpdateUi();
    }

    @Override protected void onResume() {
        super.onResume();
        refreshStatus();
    }
}
