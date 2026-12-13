package com.games.phoneskins;

import android.app.Activity;
import android.app.Notification;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Наша шторка уведомлений оболочки: настоящие уведомления телефона
 * (слушатель ShellNotificationListener), оформленные активной темой.
 * Касание открывает уведомление, долгое — смахивает его, «Очистить всё» —
 * все. Системная шторка при этом остаётся системной; нашу открывают
 * плиткой QS, ассистентом, кнопкой KEYCODE_ASSIST или из экрана блокировки.
 */
public class NotificationsActivity extends Activity {

    private Theme theme;
    private LinearLayout listBox;
    private TextView headerCount;
    private float downY = 0f;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        theme = new ThemeStore(this).loadCurrent();
        buildUi();
    }

    @Override
    protected void onResume() {
        super.onResume();
        theme = new ThemeStore(this).loadCurrent();
        rebuildList();
    }

    private void buildUi() {
        int panel = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
        int ink = ThemeRenderer.parseColor(theme.ink, Color.BLACK);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(panel);
        root.setPadding(ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 28),
                ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 12));
        root.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) downY = e.getY();
                if (e.getAction() == MotionEvent.ACTION_UP
                        && e.getY() - downY > ThemeRenderer.dp(NotificationsActivity.this, 120)) {
                    finish();
                    return true;
                }
                return false;
            }
        });

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = new TextView(this);
        title.setText("🔔 Шторка Phone Skins");
        title.setTextSize(19);
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        title.setTextColor(ink);
        title.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        header.addView(title);
        headerCount = new TextView(this);
        headerCount.setTextColor(ink);
        headerCount.setTextSize(13);
        header.addView(headerCount);
        Button clear = smallButton("Очистить всё");
        clear.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                ShellNotificationListener l = ShellNotificationListener.instance();
                if (l != null) l.cancelEverything();
                rebuildList();
            }
        });
        header.addView(clear);
        root.addView(header);

        TextView dateLine = new TextView(this);
        dateLine.setText(new SimpleDateFormat("EEEE, d MMMM • HH:mm", new Locale("ru")).format(new Date()));
        dateLine.setTextColor(ink);
        dateLine.setTextSize(13);
        dateLine.setPadding(0, ThemeRenderer.dp(this, 4), 0, ThemeRenderer.dp(this, 10));
        root.addView(dateLine);

        ScrollView sv = new ScrollView(this);
        listBox = new LinearLayout(this);
        listBox.setOrientation(LinearLayout.VERTICAL);
        sv.addView(listBox);
        root.addView(sv);

        LinearLayout footer = new LinearLayout(this);
        footer.setOrientation(LinearLayout.HORIZONTAL);
        footer.setPadding(0, ThemeRenderer.dp(this, 10), 0, 0);
        footer.addView(footerButton("🕘 Недавние", RecentsActivity.class));
        footer.addView(footerButton("🎨 Моды", ModsActivity.class));
        footer.addView(footerButton("⚙ Оболочка", null));
        root.addView(footer);

        setContentView(root);
    }

    private Button footerButton(final String text, final Class<?> target) {
        Button b = smallButton(text);
        b.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ((LinearLayout.LayoutParams) b.getLayoutParams()).setMargins(ThemeRenderer.dp(this, 3), 0,
                ThemeRenderer.dp(this, 3), 0);
        b.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (target == null) {
                    try {
                        startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                    } catch (Exception ignored) {
                    }
                    return;
                }
                try {
                    Intent i = new Intent(NotificationsActivity.this, target);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    startActivity(i);
                } catch (Exception ignored) {
                }
            }
        });
        return b;
    }

    private Button smallButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(13);
        int accent = ThemeRenderer.parseColor(theme.accent, Color.BLUE);
        b.setTextColor(Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(ThemeRenderer.dp(this, Math.min(theme.radius, 16)));
        bg.setColor(accent);
        b.setBackground(bg);
        b.setPadding(ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 8),
                ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 8));
        return b;
    }

    private void rebuildList() {
        if (listBox == null) return;
        listBox.removeAllViews();
        int ink = ThemeRenderer.parseColor(theme.ink, Color.BLACK);
        ShellNotificationListener listener = ShellNotificationListener.instance();
        if (listener == null) {
            if (headerCount != null) headerCount.setText("");
            TextView empty = emptyText("Доступ к уведомлениям не выдан.\n"
                    + "Наша шторка читает настоящие уведомления телефона только с вашего разрешения.");
            listBox.addView(empty);
            Button open = smallButton("⚙ Выдать доступ к уведомлениям");
            open.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try {
                        startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                    } catch (Exception ignored) {
                    }
                }
            });
            listBox.addView(open);
            return;
        }
        final List<StatusBarNotification> items = listener.activeList();
        if (headerCount != null) headerCount.setText(items.size() + " шт.");
        if (items.isEmpty()) {
            listBox.addView(emptyText("🔔 Новых уведомлений нет.\n"
                    + "Настоящие уведомления приложений появятся здесь в оформлении вашего мода."));
            return;
        }
        final SimpleDateFormat timeFmt = new SimpleDateFormat("HH:mm", Locale.getDefault());
        for (final StatusBarNotification sbn : items) {
            Notification n = sbn.getNotification();
            String title = "";
            String text = "";
            String appName = sbn.getPackageName();
            try {
                ApplicationInfo ai = getPackageManager().getApplicationInfo(sbn.getPackageName(), 0);
                appName = String.valueOf(getPackageManager().getApplicationLabel(ai));
            } catch (Exception ignored) {
            }
            if (n != null && n.extras != null) {
                CharSequence t = n.extras.getCharSequence(Notification.EXTRA_TITLE);
                CharSequence x = n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
                if (x == null) x = n.extras.getCharSequence(Notification.EXTRA_TEXT);
                if (t != null) title = t.toString();
                if (x != null) text = x.toString();
            }
            if (title.isEmpty()) title = appName;
            if (text.isEmpty()) text = appName;

            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 10),
                    ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 10));
            GradientDrawable rowBg = new GradientDrawable();
            rowBg.setShape(GradientDrawable.RECTANGLE);
            rowBg.setCornerRadius(ThemeRenderer.dp(this, theme.radius));
            int panel = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
            rowBg.setColor(lightenOrDarken(panel, 0.06f, ink));
            rowBg.setStroke(ThemeRenderer.dp(this, 1), 0x22000000);
            row.setBackground(rowBg);
            LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rowLp.setMargins(0, 0, 0, ThemeRenderer.dp(this, 8));
            row.setLayoutParams(rowLp);

            int iconPx = ThemeRenderer.dp(this, 44);
            FrameLayout iconBox = new FrameLayout(this);
            iconBox.setLayoutParams(new LinearLayout.LayoutParams(iconPx, iconPx));
            iconBox.setBackground(ThemeRenderer.iconBackground(this, theme, iconPx));
            try {
                Drawable icon = getPackageManager().getApplicationIcon(sbn.getPackageName());
                ImageView iv = new ImageView(this);
                iv.setImageDrawable(icon);
                iv.setPadding(ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 6),
                        ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 6));
                ThemeRenderer.applyIconStyle(iv, theme);
                iconBox.addView(iv, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            } catch (Exception ignored) {
            }
            row.addView(iconBox);

            LinearLayout texts = new LinearLayout(this);
            texts.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams textsLp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            textsLp.setMargins(ThemeRenderer.dp(this, 10), 0, ThemeRenderer.dp(this, 8), 0);
            texts.setLayoutParams(textsLp);
            TextView titleView = new TextView(this);
            titleView.setText(title);
            titleView.setTextColor(ink);
            titleView.setTextSize(15);
            titleView.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            titleView.setMaxLines(1);
            titleView.setEllipsize(android.text.TextUtils.TruncateAt.END);
            texts.addView(titleView);
            TextView textView = new TextView(this);
            textView.setText(text);
            textView.setTextColor(ink);
            textView.setTextSize(13);
            textView.setMaxLines(2);
            textView.setEllipsize(android.text.TextUtils.TruncateAt.END);
            texts.addView(textView);
            TextView meta = new TextView(this);
            meta.setText(appName + " • " + timeFmt.format(new Date(sbn.getPostTime())));
            meta.setTextColor(0xFF8A94A6);
            meta.setTextSize(11);
            texts.addView(meta);
            row.addView(texts);
            row.addView(chevron(ink));

            row.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try {
                        if (sbn.getNotification() != null && sbn.getNotification().contentIntent != null) {
                            sbn.getNotification().contentIntent.send();
                        }
                    } catch (Exception ignored) {
                    }
                    finish();
                }
            });
            row.setOnLongClickListener(new View.OnLongClickListener() {
                @Override public boolean onLongClick(View v) {
                    ShellNotificationListener l = ShellNotificationListener.instance();
                    if (l != null) l.cancelOne(sbn.getKey());
                    rebuildList();
                    return true;
                }
            });
            listBox.addView(row);
        }
    }

    private TextView chevron(int ink) {
        TextView t = new TextView(this);
        t.setText("›");
        t.setTextSize(22);
        t.setTextColor(ink);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private TextView emptyText(String text) {
        int ink = ThemeRenderer.parseColor(theme.ink, Color.BLACK);
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextColor(ink);
        t.setTextSize(14);
        t.setGravity(Gravity.CENTER_HORIZONTAL);
        t.setPadding(ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 28),
                ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 16));
        return t;
    }

    /** Чуть светлее/темнее панели под фон строки в зависимости от темы. */
    private int lightenOrDarken(int panel, float amount, int ink) {
        int r = Color.red(panel), g = Color.green(panel), b = Color.blue(panel);
        boolean lightTheme = (r + g + b) / 3 > 127;
        int target = lightTheme ? 0 : 255;
        r = (int) (r + (target - r) * amount);
        g = (int) (g + (target - g) * amount);
        b = (int) (b + (target - b) * amount);
        if (lightTheme) {
            r = Math.max(0, r - 14); g = Math.max(0, g - 14); b = Math.max(0, b - 14);
        }
        return Color.rgb(r, g, b);
    }
}
