package com.games.phoneskins;

import android.app.Activity;
import android.app.SearchManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Наш экран ассистента оболочки: открывается по долгому нажатию Home/пилюли
 * и кнопке ассистента, когда Phone Skins назначен ассистентом телефона.
 * Поиск по настоящим приложениям, быстрые переходы в шторку, недавние,
 * моды и веб-поиск — в оформлении активной темы.
 */
public class AssistantActivity extends Activity {

    private Theme theme;
    private List<AppRepository.AppItem> apps = new ArrayList<>();
    private LinearLayout listBox;
    private EditText searchBox;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        theme = new ThemeStore(this).loadCurrent();
        apps = AppRepository.loadLaunchable(this);
        buildUi();
    }

    @Override
    protected void onResume() {
        super.onResume();
        theme = new ThemeStore(this).loadCurrent();
        rebuildList(searchBox != null ? searchBox.getText().toString() : "");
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
        title.setText("🎙 Ассистент оболочки");
        title.setTextSize(20);
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        title.setTextColor(ink);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Нашли приложение — нажмите. Или сразу: шторка, недавние, моды, веб.");
        sub.setTextColor(0xFF8A94A6);
        sub.setTextSize(12);
        sub.setPadding(0, ThemeRenderer.dp(this, 4), 0, ThemeRenderer.dp(this, 10));
        root.addView(sub);

        searchBox = new EditText(this);
        searchBox.setHint("Найти приложение на телефоне…");
        searchBox.setSingleLine(true);
        searchBox.setTextColor(ink);
        searchBox.setHintTextColor(0xFF9FB0C7);
        searchBox.setBackground(boxedBackground());
        searchBox.setPadding(ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 10),
                ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 10));
        searchBox.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                rebuildList(s.toString());
            }

            @Override public void afterTextChanged(Editable s) {
            }
        });
        root.addView(searchBox);

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setPadding(0, ThemeRenderer.dp(this, 10), 0, ThemeRenderer.dp(this, 10));
        actions.addView(actionButton("🔔 Шторка", NotificationsActivity.class));
        actions.addView(actionButton("🕘 Недавние", RecentsActivity.class));
        actions.addView(actionButton("🎨 Моды", ModsActivity.class));
        Button web = new Button(this);
        web.setText("🌐 Веб");
        styleAction(web);
        web.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String q = searchBox.getText().toString().trim();
                try {
                    Intent i = new Intent(Intent.ACTION_WEB_SEARCH);
                    i.putExtra(SearchManager.QUERY, q);
                    startActivity(i);
                } catch (Exception ignored) {
                }
            }
        });
        LinearLayout.LayoutParams webLp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        webLp.setMargins(ThemeRenderer.dp(this, 3), 0, ThemeRenderer.dp(this, 3), 0);
        web.setLayoutParams(webLp);
        actions.addView(web);
        root.addView(actions);

        ScrollView sv = new ScrollView(this);
        listBox = new LinearLayout(this);
        listBox.setOrientation(LinearLayout.VERTICAL);
        sv.addView(listBox);
        root.addView(sv);

        setContentView(root);
        rebuildList("");
    }

    private GradientDrawable boxedBackground() {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.RECTANGLE);
        g.setCornerRadius(ThemeRenderer.dp(this, Math.min(theme.radius, 18)));
        g.setColor(0x14000000);
        g.setStroke(ThemeRenderer.dp(this, 1), ThemeRenderer.parseColor(theme.accent, Color.BLUE));
        return g;
    }

    private Button actionButton(String text, final Class<?> target) {
        Button b = new Button(this);
        b.setText(text);
        styleAction(b);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.setMargins(ThemeRenderer.dp(this, 3), 0, ThemeRenderer.dp(this, 3), 0);
        b.setLayoutParams(lp);
        b.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    Intent i = new Intent(AssistantActivity.this, target);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    startActivity(i);
                } catch (Exception ignored) {
                }
            }
        });
        return b;
    }

    private void styleAction(Button b) {
        b.setAllCaps(false);
        b.setTextSize(13);
        b.setTextColor(Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(ThemeRenderer.dp(this, Math.min(theme.radius, 16)));
        bg.setColor(ThemeRenderer.parseColor(theme.accent, Color.BLUE));
        b.setBackground(bg);
        b.setPadding(ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 9),
                ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 9));
    }

    private void rebuildList(String query) {
        if (listBox == null) return;
        listBox.removeAllViews();
        int ink = ThemeRenderer.parseColor(theme.ink, Color.BLACK);
        String q = query == null ? "" : query.trim().toLowerCase(Locale.getDefault());
        int shown = 0;
        for (final AppRepository.AppItem app : apps) {
            if (!q.isEmpty()) {
                String label = app.label == null ? "" : app.label.toLowerCase(Locale.getDefault());
                String key = app.key == null ? "" : app.key.toLowerCase(Locale.getDefault());
                if (!label.contains(q) && !key.contains(q)) continue;
            }
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 8),
                    ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 8));
            GradientDrawable rowBg = new GradientDrawable();
            rowBg.setShape(GradientDrawable.RECTANGLE);
            rowBg.setCornerRadius(ThemeRenderer.dp(this, theme.radius));
            rowBg.setColor(0x14000000);
            rowBg.setStroke(ThemeRenderer.dp(this, 1), 0x1A000000);
            row.setBackground(rowBg);
            LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rowLp.setMargins(0, 0, 0, ThemeRenderer.dp(this, 6));
            row.setLayoutParams(rowLp);

            int iconPx = ThemeRenderer.dp(this, 40);
            FrameLayout iconBox = new FrameLayout(this);
            iconBox.setLayoutParams(new LinearLayout.LayoutParams(iconPx, iconPx));
            iconBox.setBackground(ThemeRenderer.iconBackground(this, theme, iconPx));
            if (app.icon != null) {
                ImageView iv = new ImageView(this);
                iv.setImageBitmap(app.icon);
                iv.setPadding(ThemeRenderer.dp(this, 5), ThemeRenderer.dp(this, 5),
                        ThemeRenderer.dp(this, 5), ThemeRenderer.dp(this, 5));
                ThemeRenderer.applyIconStyle(iv, theme);
                iconBox.addView(iv, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            }
            row.addView(iconBox);

            TextView label = new TextView(this);
            label.setText(app.label);
            label.setTextColor(ink);
            label.setTextSize(15);
            LinearLayout.LayoutParams labelLp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            labelLp.setMargins(ThemeRenderer.dp(this, 10), 0, 0, 0);
            label.setLayoutParams(labelLp);
            row.addView(label);

            row.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try {
                        startActivity(app.launchIntent(),
                                ThemeRenderer.launchOptions(AssistantActivity.this, theme));
                    } catch (Exception ignored) {
                    }
                    finish();
                }
            });
            listBox.addView(row);
            shown++;
            if (shown >= 60 && q.isEmpty()) break;
        }
        if (shown == 0) {
            TextView empty = new TextView(this);
            empty.setText(q.isEmpty() ? "Приложения не найдены." : "Ничего не нашлось по запросу.");
            empty.setTextColor(ink);
            empty.setTextSize(14);
            empty.setGravity(Gravity.CENTER_HORIZONTAL);
            empty.setPadding(0, ThemeRenderer.dp(this, 24), 0, 0);
            listBox.addView(empty);
        }
    }
}
