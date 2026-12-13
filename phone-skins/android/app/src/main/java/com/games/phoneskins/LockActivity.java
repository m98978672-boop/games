package com.games.phoneskins;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Наш экран блокировки оболочки: показывается при включении экрана, если
 * активный мод включает shellLock. Вид — по lockStyle мода:
 * clock (часы), pin (часы + PIN-оболочки), minimal (тихий минимал).
 * Поверх системного keyguard: системную разблокировку не отменяет, а ведёт
 * к ней кнопкой; если задан PIN оболочки — сначала он.
 */
public class LockActivity extends Activity {

    private Theme theme;
    private boolean hasPin;
    private final StringBuilder pinBuffer = new StringBuilder();
    private TextView dotsView;
    private TextView clockView;
    private TextView dateView;
    private TextView notifView;
    private float downY = 0f;

    private final Handler handler = new Handler();
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            updateClock();
            handler.postDelayed(this, 15000);
        }
    };

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        ThemeStore store = new ThemeStore(this);
        theme = store.loadCurrent();
        hasPin = ThemeStore.hasPin(this);
        buildUi();
        updateClock();
    }

    @Override
    protected void onResume() {
        super.onResume();
        handler.removeCallbacks(tick);
        handler.post(tick);
        updateClock();
    }

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(tick);
    }

    @Override
    public void onBackPressed() {
        moveTaskToBack(true);
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) downY = e.getY();
                if (e.getAction() == MotionEvent.ACTION_UP && !hasPin) {
                    if (downY - e.getY() > ThemeRenderer.dp(LockActivity.this, 110)) {
                        unlock();
                        return true;
                    }
                }
                return false;
            }
        });

        ImageView bg = new ImageView(this);
        bg.setScaleType(ImageView.ScaleType.CENTER_CROP);
        bg.setImageDrawable(ThemeRenderer.wallpaperDrawable(this, theme));
        root.addView(bg, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        View scrim = new View(this);
        int labelColor = ThemeRenderer.parseColor(theme.label, Color.WHITE);
        scrim.setBackgroundColor("minimal".equals(theme.lockStyle) ? 0x00000000 : 0x33000000);
        root.addView(scrim, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(ThemeRenderer.dp(this, 24), ThemeRenderer.dp(this, 64),
                ThemeRenderer.dp(this, 24), ThemeRenderer.dp(this, 24));
        root.addView(col, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        clockView = new TextView(this);
        clockView.setTextSize("minimal".equals(theme.lockStyle) ? 40 : 62);
        clockView.setTypeface(android.graphics.Typeface.create(
                "sans-serif-thin", android.graphics.Typeface.NORMAL));
        clockView.setTextColor(labelColor);
        clockView.setShadowLayer(10, 0, 3, 0x88000000);
        col.addView(clockView);

        dateView = new TextView(this);
        dateView.setTextSize(16);
        dateView.setTextColor(labelColor);
        dateView.setShadowLayer(8, 0, 2, 0x88000000);
        col.addView(dateView);

        notifView = new TextView(this);
        notifView.setTextSize(14);
        notifView.setTextColor(labelColor);
        notifView.setPadding(0, ThemeRenderer.dp(this, 14), 0, 0);
        notifView.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    Intent i = new Intent(LockActivity.this, NotificationsActivity.class);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception ignored) {
                }
            }
        });
        col.addView(notifView);

        View spacer = new View(this);
        spacer.setLayoutParams(new LinearLayout.LayoutParams(1, 0, 1f));
        col.addView(spacer);

        if (hasPin) {
            buildPinPad(col, labelColor);
        } else {
            Button unlockBtn = bigButton("🔓 Разблокировать  •  потяните вверх", labelColor);
            unlockBtn.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { unlock(); }
            });
            col.addView(unlockBtn);
            TextView hint = smallNote("PIN оболочки не задан: этот экран — оболочка сверху,"
                    + " системная разблокировка телефона не отменяется.", labelColor);
            col.addView(hint);
        }

        Button sysBtn = bigButton("Системная разблокировка", labelColor);
        sysBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { systemUnlock(); }
        });
        LinearLayout.LayoutParams sysLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sysLp.setMargins(0, ThemeRenderer.dp(this, 10), 0, 0);
        sysBtn.setLayoutParams(sysLp);
        col.addView(sysBtn);

        Button emergency = bigButton("Экстренный вызов", labelColor);
        emergency.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:112")));
                } catch (Exception ignored) {
                }
            }
        });
        LinearLayout.LayoutParams emLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        emLp.setMargins(0, ThemeRenderer.dp(this, 8), 0, 0);
        emergency.setLayoutParams(emLp);
        col.addView(emergency);

        setContentView(root);
    }

    private void buildPinPad(LinearLayout col, int labelColor) {
        if ("minimal".equals(theme.lockStyle)) {
            TextView note = smallNote("PIN оболочки (задан в модах Phone Skins).", labelColor);
            col.addView(note);
        }
        dotsView = new TextView(this);
        dotsView.setText("○ ○ ○ ○");
        dotsView.setTextSize(26);
        dotsView.setTextColor(labelColor);
        dotsView.setGravity(Gravity.CENTER);
        dotsView.setPadding(0, ThemeRenderer.dp(this, 6), 0, ThemeRenderer.dp(this, 14));
        col.addView(dotsView);

        String[][] rows = {
                {"1", "2", "3"},
                {"4", "5", "6"},
                {"7", "8", "9"},
                {"🔓", "0", "⌫"}
        };
        int panel = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
        int ink = ThemeRenderer.parseColor(theme.ink, Color.BLACK);
        for (String[] row : rows) {
            LinearLayout r = new LinearLayout(this);
            r.setOrientation(LinearLayout.HORIZONTAL);
            r.setGravity(Gravity.CENTER);
            for (final String key : row) {
                Button b = new Button(this);
                b.setText(key);
                b.setTextSize(22);
                b.setAllCaps(false);
                GradientDrawable bgd = new GradientDrawable();
                bgd.setShape(GradientDrawable.RECTANGLE);
                bgd.setCornerRadius(ThemeRenderer.dp(this, theme.radius));
                if ("🔓".equals(key)) {
                    bgd.setColor(ThemeRenderer.parseColor(theme.accent, Color.BLUE));
                    b.setTextColor(labelColor);
                } else {
                    bgd.setColor(Color.argb(235, Color.red(panel), Color.green(panel), Color.blue(panel)));
                    b.setTextColor(ink);
                }
                b.setBackground(bgd);
                int px = ThemeRenderer.dp(this, 68);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(px, px);
                lp.setMargins(ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 6),
                        ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 6));
                b.setLayoutParams(lp);
                b.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { onPinKey(key); }
                });
                r.addView(b);
            }
            col.addView(r);
        }
    }

    private void onPinKey(String key) {
        if ("⌫".equals(key)) {
            if (pinBuffer.length() > 0) pinBuffer.deleteCharAt(pinBuffer.length() - 1);
        } else if ("🔓".equals(key)) {
            systemUnlock();
            refreshDots();
            return;
        } else if (pinBuffer.length() < 4) {
            pinBuffer.append(key);
        }
        refreshDots();
        if (pinBuffer.length() == 4) {
            if (ThemeStore.checkPin(this, pinBuffer.toString())) {
                unlock();
            } else {
                toast("Неверный PIN оболочки.");
                pinBuffer.setLength(0);
                refreshDots();
                try {
                    dotsView.setTranslationX(ThemeRenderer.dp(LockActivity.this, 14));
                    handler.postDelayed(new Runnable() {
                        @Override public void run() {
                            if (dotsView != null) dotsView.setTranslationX(0);
                        }
                    }, 180);
                } catch (Exception ignored) {
                }
            }
        }
    }

    private void refreshDots() {
        if (dotsView == null) return;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 4; i++) {
            if (i > 0) sb.append(' ');
            sb.append(i < pinBuffer.length() ? "●" : "○");
        }
        dotsView.setText(sb.toString());
    }

    private void updateClock() {
        if (clockView == null) return;
        Date now = new Date();
        clockView.setText(new SimpleDateFormat("HH:mm", Locale.getDefault()).format(now));
        dateView.setText(new SimpleDateFormat("EEEE, d MMMM", new Locale("ru")).format(now));
        refreshNotificationsLine();
    }

    private void refreshNotificationsLine() {
        if (notifView == null) return;
        try {
            ShellNotificationListener listener = ShellNotificationListener.instance();
            if (listener == null) {
                notifView.setText("🔔 Уведомления: включите доступ в шторке (моды → оболочка)");
                return;
            }
            int count = listener.activeList().size();
            notifView.setText(count == 0 ? "🔔 Нет новых уведомлений" : "🔔 Уведомлений: " + count + " — открыть шторку");
        } catch (Exception e) {
            notifView.setText("");
        }
    }

    private Button bigButton(String text, int color) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(color);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(ThemeRenderer.dp(this, theme.radius));
        bg.setColor(0x55000000);
        b.setBackground(bg);
        b.setPadding(ThemeRenderer.dp(this, 20), ThemeRenderer.dp(this, 12),
                ThemeRenderer.dp(this, 20), ThemeRenderer.dp(this, 12));
        return b;
    }

    private TextView smallNote(String text, int color) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(12);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setPadding(ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 8),
                ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 4));
        return t;
    }

    private void unlock() {
        finish();
    }

    @SuppressWarnings("deprecation")
    private void systemUnlock() {
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (km == null) {
                if (!hasPin) unlock();
                return;
            }
            if (Build.VERSION.SDK_INT >= 26) {
                km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                    @Override
                    public void onDismissSucceeded() {
                        unlock();
                    }

                    @Override
                    public void onDismissCancelled() {
                        toast("Системная разблокировка отменена.");
                    }

                    @Override
                    public void onDismissError() {
                        if (!hasPin) {
                            unlock();
                        } else {
                            toast("Телефон защищён системным паролем: сначала наша системная кнопка, потом PIN оболочки — или снимите системный пароль в настройках телефона.");
                        }
                    }
                });
            } else {
                boolean dismissed = km.dismissKeyguard();
                if (dismissed || !hasPin) unlock();
            }
        } catch (Exception e) {
            if (!hasPin) unlock();
            else toast("Системная разблокировка недоступна из оболочки: " + e.getMessage());
        }
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }
}
