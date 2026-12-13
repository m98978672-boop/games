package com.games.phoneskins;

import android.app.Activity;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Наши недавние приложения оболочки: порядок запуска — из истории
 * использований телефона (UsageStats), оформление — активной темой.
 * Открывается по кнопке APP_SWITCH через ядро оболочки, плиткой шторки
 * и из шторки. Долгое нажатие прячет приложение из нашего списка
 * (системные недавние Android этим не трогаются — честно в подписи).
 */
public class RecentsActivity extends Activity {

    private Theme theme;
    private LinearLayout listBox;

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

        TextView title = new TextView(this);
        title.setText("🕘 Недавние оболочки");
        title.setTextSize(19);
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        title.setTextColor(ink);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("В порядке запуска на телефоне. Касание — открыть, долгое нажатие — убрать из нашего списка.");
        sub.setTextColor(0xFF8A94A6);
        sub.setTextSize(12);
        sub.setPadding(0, ThemeRenderer.dp(this, 4), 0, ThemeRenderer.dp(this, 12));
        root.addView(sub);

        ScrollView sv = new ScrollView(this);
        listBox = new LinearLayout(this);
        listBox.setOrientation(LinearLayout.VERTICAL);
        sv.addView(listBox);
        root.addView(sv);

        LinearLayout footer = new LinearLayout(this);
        footer.setOrientation(LinearLayout.HORIZONTAL);
        footer.setPadding(0, ThemeRenderer.dp(this, 10), 0, 0);
        Button shade = footerButton("🔔 Шторка", NotificationsActivity.class);
        footer.addView(shade);
        Button mods = footerButton("🎨 Моды", ModsActivity.class);
        footer.addView(mods);
        Button reset = footerButton("↺ Сбросить скрытые", null);
        reset.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                prefs().edit().remove("hidden_recents").apply();
                rebuildList();
            }
        });
        footer.addView(reset);
        root.addView(footer);

        setContentView(root);
    }

    private Button footerButton(String text, final Class<?> target) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(12);
        b.setTextColor(Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(ThemeRenderer.dp(this, Math.min(theme.radius, 16)));
        bg.setColor(ThemeRenderer.parseColor(theme.accent, Color.BLUE));
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.setMargins(ThemeRenderer.dp(this, 3), 0, ThemeRenderer.dp(this, 3), 0);
        b.setLayoutParams(lp);
        if (target != null) {
            b.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try {
                        Intent i = new Intent(RecentsActivity.this, target);
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                        startActivity(i);
                    } catch (Exception ignored) {
                    }
                }
            });
        }
        return b;
    }

    private SharedPreferences prefs() {
        return getSharedPreferences("shell_prefs", Context.MODE_PRIVATE);
    }

    private Set<String> hidden() {
        Set<String> s = prefs().getStringSet("hidden_recents", new HashSet<String>());
        return s == null ? new HashSet<String>() : new HashSet<>(s);
    }

    private void rebuildList() {
        if (listBox == null) return;
        listBox.removeAllViews();
        int ink = ThemeRenderer.parseColor(theme.ink, Color.BLACK);

        if (!Shells.isUsageAllowed(this)) {
            listBox.addView(note("Доступ к истории использований не выдан.\n"
                    + "Нашим недавним нужен порядок запуска приложений телефона — по вашему разрешению."));
            Button open = new Button(this);
            open.setText("⚙ Выдать доступ к истории использований");
            open.setAllCaps(false);
            open.setTextColor(Color.WHITE);
            GradientDrawable bg = new GradientDrawable();
            bg.setShape(GradientDrawable.RECTANGLE);
            bg.setCornerRadius(ThemeRenderer.dp(this, Math.min(theme.radius, 16)));
            bg.setColor(ThemeRenderer.parseColor(theme.accent, Color.BLUE));
            open.setBackground(bg);
            open.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try {
                        startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
                    } catch (Exception ignored) {
                    }
                }
            });
            listBox.addView(open);
            return;
        }

        List<String> pkgs = recentPackages();
        Set<String> hiddenSet = hidden();
        final SimpleDateFormat fmt = new SimpleDateFormat("HH:mm", Locale.getDefault());
        PackageManager pm = getPackageManager();
        int shown = 0;
        for (final String pkg : pkgs) {
            if (hiddenSet.contains(pkg)) continue;
            Intent launch = pm.getLaunchIntentForPackage(pkg);
            if (launch == null) continue;
            String label = pkg;
            Drawable icon = null;
            try {
                ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                label = String.valueOf(pm.getApplicationLabel(ai));
                icon = pm.getApplicationIcon(pkg);
            } catch (Exception ignored) {
            }

            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 10),
                    ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 10));
            GradientDrawable rowBg = new GradientDrawable();
            rowBg.setShape(GradientDrawable.RECTANGLE);
            rowBg.setCornerRadius(ThemeRenderer.dp(this, theme.radius));
            rowBg.setColor(0x14000000);
            rowBg.setStroke(ThemeRenderer.dp(this, 1), 0x1A000000);
            row.setBackground(rowBg);
            LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rowLp.setMargins(0, 0, 0, ThemeRenderer.dp(this, 8));
            row.setLayoutParams(rowLp);

            int iconPx = ThemeRenderer.dp(this, 46);
            FrameLayout iconBox = new FrameLayout(this);
            iconBox.setLayoutParams(new LinearLayout.LayoutParams(iconPx, iconPx));
            iconBox.setBackground(ThemeRenderer.iconBackground(this, theme, iconPx));
            if (icon != null) {
                ImageView iv = new ImageView(this);
                iv.setImageDrawable(icon);
                iv.setPadding(ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 6),
                        ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 6));
                ThemeRenderer.applyIconStyle(iv, theme);
                iconBox.addView(iv, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            }
            row.addView(iconBox);

            LinearLayout texts = new LinearLayout(this);
            texts.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams textsLp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            textsLp.setMargins(ThemeRenderer.dp(this, 10), 0, 0, 0);
            texts.setLayoutParams(textsLp);
            TextView labelView = new TextView(this);
            labelView.setText(label);
            labelView.setTextColor(ink);
            labelView.setTextSize(16);
            labelView.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            texts.addView(labelView);
            TextView pkgView = new TextView(this);
            pkgView.setText(pkg);
            pkgView.setTextColor(0xFF8A94A6);
            pkgView.setTextSize(11);
            pkgView.setMaxLines(1);
            pkgView.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
            texts.addView(pkgView);
            row.addView(texts);

            final Intent launchFinal = launch;
            final String pkgFinal = pkg;
            row.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try {
                        startActivity(launchFinal, ThemeRenderer.launchOptions(RecentsActivity.this, theme));
                    } catch (Exception ignored) {
                    }
                    finish();
                }
            });
            row.setOnLongClickListener(new View.OnLongClickListener() {
                @Override public boolean onLongClick(View v) {
                    Set<String> h = hidden();
                    h.add(pkgFinal);
                    prefs().edit().putStringSet("hidden_recents", h).apply();
                    rebuildList();
                    return true;
                }
            });
            listBox.addView(row);
            shown++;
        }
        if (shown == 0) {
            listBox.addView(note("Пока пусто: запустите что-нибудь — порядок запуска появится здесь.\n"
                    + "В последнее время запусков не зафиксировано даже нашим."));
        }
    }

    private TextView note(String text) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextColor(ThemeRenderer.parseColor(theme.ink, Color.BLACK));
        t.setTextSize(14);
        t.setGravity(Gravity.CENTER_HORIZONTAL);
        t.setPadding(ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 28),
                ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 16));
        return t;
    }

    /** Пакеты в порядке последнего запуска (события ACTIVITY_RESUMED за неделю). */
    private List<String> recentPackages() {
        List<String> out = new ArrayList<>();
        try {
            UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) return out;
            long now = System.currentTimeMillis();
            long begin = now - 7L * 24 * 3600 * 1000;
            UsageEvents events = usm.queryEvents(begin, now);
            Map<String, Long> last = new LinkedHashMap<>();
            UsageEvents.Event e = new UsageEvents.Event();
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(e);
                if (e.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED && e.getPackageName() != null) {
                    last.put(e.getPackageName(), e.getTimeStamp());
                }
            }
            List<Map.Entry<String, Long>> entries = new ArrayList<>(last.entrySet());
            Collections.sort(entries, new Comparator<Map.Entry<String, Long>>() {
                @Override public int compare(Map.Entry<String, Long> a, Map.Entry<String, Long> b) {
                    return Long.compare(b.getValue(), a.getValue());
                }
            });
            for (Map.Entry<String, Long> en : entries) out.add(en.getKey());
        } catch (Exception ignored) {
        }
        return out;
    }
}
