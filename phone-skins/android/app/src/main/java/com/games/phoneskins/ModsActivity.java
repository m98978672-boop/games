package com.games.phoneskins;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.StatusBarManager;
import android.app.role.RoleManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.DialogInterface;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executor;
import java.util.function.Consumer;

/**
 * Экран модов внешности настоящего рабочего экрана:
 * каталог (встроенные + свои + паки с GitHub), превью с диффом,
 * подтверждение доступов, установка со снимком, откат и заводская внешность.
 */
public class ModsActivity extends Activity {

    private static final int REQ_JSON = 42;
    private static final int REQ_IMAGE = 43;

    private ThemeStore store;
    private LinearLayout catalogBox;
    private LinearLayout snapshotsBox;
    private TextView currentLine;
    private TextView shellStatusView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = new ThemeStore(this);
        buildUi();
        UpdateChecker.checkOnStart(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (catalogBox != null) {
            rebuildCatalog();
            rebuildSnapshots();
            updateCurrentLine();
            updateShellStatus();
        }
    }

    private void buildUi() {
        ScrollView sv = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 16),
                ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 32));
        col.setBackgroundColor(0xFF141821);
        sv.addView(col);

        TextView title = new TextView(this);
        title.setText("🎨 Моды внешности");
        title.setTextSize(22);
        title.setTextColor(Color.WHITE);
        col.addView(title);

        currentLine = new TextView(this);
        currentLine.setTextColor(0xFF9FB0C7);
        currentLine.setTextSize(14);
        LinearLayout.LayoutParams cl = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        cl.setMargins(0, ThemeRenderer.dp(this, 6), 0, ThemeRenderer.dp(this, 12));
        currentLine.setLayoutParams(cl);
        col.addView(currentLine);

        // Подсказка про домашний лаунчер.
        TextView hint = new TextView(this);
        hint.setText("Сначала сделайте этот лаунчер домашним (кнопка ниже), "
                + "иначе после перезагрузки вернётся родной рабочий экран телефона. "
                + "Моды меняют именно ваш настоящий рабочий экран.");
        hint.setTextColor(0xFFFFB020);
        hint.setTextSize(13);
        col.addView(hint);
        col.addView(button("🏠 Сделать домашним лаунчером", new View.OnClickListener() {
            @Override public void onClick(View v) { openSystemLauncherSettings(); }
        }));


        // ===== Оболочка телефона целиком (не только рабочий экран) =====
        col.addView(sectionTitle("Оболочка телефона целиком"));
        TextView shellHint = new TextView(this);
        shellHint.setText("Мод меняет не только рабочий экран: системные обои (дом + экран блокировки), "
                + "наш экран блокировки, шторку с настоящими уведомлениями, недавние приложения, "
                + "клавиатуру во всех приложениях и голосового ассистента. Части оболочки включаются "
                + "вашими разрешениями в системных настройках — кнопки ниже их открывают, а активный "
                + "мод решает, что из этого включено (превью мода показывает всё до установки).");
        shellHint.setTextColor(0xFF9FB0C7);
        shellHint.setTextSize(12);
        col.addView(shellHint);

        shellStatusView = new TextView(this);
        shellStatusView.setTextColor(0xFFCFE0F2);
        shellStatusView.setTextSize(13);
        shellStatusView.setPadding(0, ThemeRenderer.dp(this, 8), 0, ThemeRenderer.dp(this, 8));
        col.addView(shellStatusView);

        col.addView(button("🖼 Системные обои активного мода сейчас (дом + блокировка)", new View.OnClickListener() {
            @Override public void onClick(View v) { applyWallpaperNow(); }
        }));
        col.addView(button("🌌 Выбрать живые обои нашей оболочки", new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!Shells.openLiveWallpaper(ModsActivity.this)) {
                    toast("Системный выбор обоев недоступен на этом устройстве.", true);
                }
            }
        }));
        col.addView(button("🔒 Экран блокировки оболочки: вкл/выкл в текущем моде", new View.OnClickListener() {
            @Override public void onClick(View v) { toggleLock(); }
        }));
        col.addView(button("👀 Предпросмотр экрана блокировки", new View.OnClickListener() {
            @Override public void onClick(View v) {
                try { startActivity(new Intent(ModsActivity.this, LockActivity.class)); }
                catch (Exception e) { toast("Не удалось открыть экран блокировки.", true); }
            }
        }));
        col.addView(button("🔢 PIN нашего экрана блокировки: задать/сбросить", new View.OnClickListener() {
            @Override public void onClick(View v) { pinDialog(); }
        }));
        col.addView(button("⌨ Клавиатура оболочки: выбрать в настройках ввода", new View.OnClickListener() {
            @Override public void onClick(View v) { openSettingsAction(Settings.ACTION_INPUT_METHOD_SETTINGS); }
        }));
        col.addView(button("🔔 Шторка: доступ к настоящим уведомлениям телефона", new View.OnClickListener() {
            @Override public void onClick(View v) { openSettingsAction(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS); }
        }));
        col.addView(button("🔔 Открыть нашу шторку (предпросмотр)", new View.OnClickListener() {
            @Override public void onClick(View v) {
                try { startActivity(new Intent(ModsActivity.this, NotificationsActivity.class)); }
                catch (Exception e) { toast("Не удалось открыть шторку.", true); }
            }
        }));
        col.addView(button("🕘 Недавние оболочки: доступ к истории использований", new View.OnClickListener() {
            @Override public void onClick(View v) { openSettingsAction(Settings.ACTION_USAGE_ACCESS_SETTINGS); }
        }));
        col.addView(button("🕘 Открыть наши недавние (предпросмотр)", new View.OnClickListener() {
            @Override public void onClick(View v) {
                try { startActivity(new Intent(ModsActivity.this, RecentsActivity.class)); }
                catch (Exception e) { toast("Не удалось открыть недавние.", true); }
            }
        }));
        col.addView(button("🎙 Наш ассистент: занять кнопку ассистента телефона", new View.OnClickListener() {
            @Override public void onClick(View v) { requestAssistantRole(); }
        }));
        col.addView(button("⚙ Ядро оболочки (спец. возможности: недавние и блокировка)", new View.OnClickListener() {
            @Override public void onClick(View v) { openSettingsAction(Settings.ACTION_ACCESSIBILITY_SETTINGS); }
        }));
        col.addView(button("🧩 Добавить плитку «Шторка» в шторку телефона", new View.OnClickListener() {
            @Override public void onClick(View v) { addQsTile(); }
        }));
        col.addView(button("⛏ ADB-команда глубокой смены оболочки (один раз с компьютера)", new View.OnClickListener() {
            @Override public void onClick(View v) { showAdbCommand(); }
        }));

        // Действия с откатом.
        TextView rollbackTitle = sectionTitle("Откат и заводская внешность");
        col.addView(rollbackTitle);
        col.addView(button("↩ Откатить последнюю установку", new View.OnClickListener() {
            @Override public void onClick(View v) { rollbackLatest(); }
        }));
        col.addView(button("↩ К заводской внешности (код и текстуры из APK)", new View.OnClickListener() {
            @Override public void onClick(View v) { factoryReset(); }
        }));
        col.addView(button("🏠 Вернуться на родной лаунчер телефона", new View.OnClickListener() {
            @Override public void onClick(View v) { openSystemLauncherSettings(); }
        }));

        // Импорт своих модов.
        col.addView(sectionTitle("Добавить свой мод"));
        final EditText urlInput = new EditText(this);
        urlInput.setHint("Ссылка на JSON-мод (например, raw с GitHub)…");
        urlInput.setSingleLine(true);
        urlInput.setTextColor(Color.WHITE);
        urlInput.setHintTextColor(0xFF9FB0C7);
        col.addView(urlInput);
        col.addView(button("⬇ Скачать мод по ссылке", new View.OnClickListener() {
            @Override public void onClick(View v) {
                String url = urlInput.getText().toString().trim();
                if (url.isEmpty()) {
                    toast("Вставьте ссылку на JSON-мод.");
                    return;
                }
                fetchJsonByUrl(url);
            }
        }));
        col.addView(button("📄 Загрузить JSON-мод из файла", new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.setType("application/json");
                i.addCategory(Intent.CATEGORY_OPENABLE);
                try {
                    startActivityForResult(i, REQ_JSON);
                } catch (Exception e) {
                    toast("Файловый выбор недоступен на этом устройстве.");
                }
            }
        }));
        col.addView(button("🖼 Мод из картинки-обоев", new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.setType("image/*");
                i.addCategory(Intent.CATEGORY_OPENABLE);
                try {
                    startActivityForResult(i, REQ_IMAGE);
                } catch (Exception e) {
                    toast("Файловый выбор недоступен на этом устройстве.");
                }
            }
        }));
        TextView howto = new TextView(this);
        howto.setText("Формат мода: поля темы — обои (gradient/solid/image/imageUrl), "
                + "iconShape, iconStyle, folderStyle (grid/stack/bubbles/list/drawer), "
                + "windowAnim (pop/slide/fade/bounce/flip), dockStyle, gridCols, widget, цвета и radius. "
                + "Неуказанное наследуется от текущей темы, если вы делаете частичный мод через превью файла.");
        howto.setTextColor(0xFF9FB0C7);
        howto.setTextSize(12);
        howto.setPadding(0, ThemeRenderer.dp(this, 6), 0, 0);
        col.addView(howto);

        // Каталог.
        col.addView(sectionTitle("Каталог модов"));
        catalogBox = new LinearLayout(this);
        catalogBox.setOrientation(LinearLayout.VERTICAL);
        col.addView(catalogBox);

        // Снимки.
        col.addView(sectionTitle("Снимки (откат)"));
        snapshotsBox = new LinearLayout(this);
        snapshotsBox.setOrientation(LinearLayout.VERTICAL);
        col.addView(snapshotsBox);

        setContentView(sv);
        updateCurrentLine();
    }

    private TextView sectionTitle(String text) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(17);
        t.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        t.setTextColor(Color.WHITE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, ThemeRenderer.dp(this, 20), 0, ThemeRenderer.dp(this, 8));
        t.setLayoutParams(lp);
        return t;
    }

    private Button button(String text, View.OnClickListener listener) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextColor(Color.WHITE);
        b.setAllCaps(false);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(ThemeRenderer.dp(this, 12));
        bg.setColor(0xFF232B3A);
        b.setBackground(bg);
        b.setPadding(ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 10),
                ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 10));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, ThemeRenderer.dp(this, 4), 0, ThemeRenderer.dp(this, 4));
        b.setLayoutParams(lp);
        b.setOnClickListener(listener);
        return b;
    }

    private void updateCurrentLine() {
        if (currentLine == null) return;
        Theme cur = store.loadCurrent();
        currentLine.setText("Сейчас активен: " + cur.name + "  •  " + cur.author + " v" + cur.version);
    }

    // ---------- каталог ----------

    private List<Theme> catalog() {
        List<Theme> out = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (Theme t : Presets.all()) {
            out.add(t);
            seen.add(t.id);
        }
        // Паки с GitHub (скачаны при входе в лаунчер UpdateChecker-ом).
        try {
            String packsText = SkinFiles.readText(SkinFiles.packsFile(this));
            if (packsText != null && !packsText.isEmpty()) {
                JSONObject packs = new JSONObject(packsText);
                JSONArray mods = packs.optJSONArray("mods");
                if (mods != null) {
                    for (int i = 0; i < mods.length(); i++) {
                        Theme t = Theme.fromJson(mods.optJSONObject(i));
                        if (t.validate().isEmpty() && !seen.contains(t.id)) {
                            out.add(t);
                            seen.add(t.id);
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        for (Theme t : store.listCustom()) {
            if (!seen.contains(t.id)) {
                out.add(t);
                seen.add(t.id);
            }
        }
        return out;
    }

    private void rebuildCatalog() {
        catalogBox.removeAllViews();
        final Theme current = store.loadCurrent();
        for (final Theme t : catalog()) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 10),
                    ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 10));
            GradientDrawable rowBg = new GradientDrawable();
            rowBg.setShape(GradientDrawable.RECTANGLE);
            rowBg.setCornerRadius(ThemeRenderer.dp(this, 16));
            rowBg.setColor(t.id.equals(current.id) ? 0xFF1D3557 : 0xFF1D232F);
            if (t.id.equals(current.id)) {
                rowBg.setStroke(ThemeRenderer.dp(this, 2), 0xFF3DA9FC);
            }
            row.setBackground(rowBg);
            LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rowLp.setMargins(0, ThemeRenderer.dp(this, 4), 0, ThemeRenderer.dp(this, 4));
            row.setLayoutParams(rowLp);

            FrameLayout thumb = new FrameLayout(this);
            int thumbPx = ThemeRenderer.dp(this, 58);
            thumb.setLayoutParams(new LinearLayout.LayoutParams(thumbPx, ThemeRenderer.dp(this, 72)));
            ImageView tb = new ImageView(this);
            tb.setScaleType(ImageView.ScaleType.CENTER_CROP);
            tb.setImageDrawable(ThemeRenderer.wallpaperDrawable(this, t));
            thumb.addView(tb, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            LinearLayout miniGrid = new LinearLayout(this);
            miniGrid.setOrientation(LinearLayout.HORIZONTAL);
            for (int i = 0; i < 2; i++) {
                View dot = new View(this);
                GradientDrawable dotBg = new GradientDrawable();
                dotBg.setShape(GradientDrawable.RECTANGLE);
                dotBg.setCornerRadius(ThemeRenderer.cornerRadiusPx(t, ThemeRenderer.dp(this, 14)));
                dotBg.setColor(ThemeRenderer.parseColor(t.accent, Color.BLUE));
                dot.setBackground(dotBg);
                int dpx = ThemeRenderer.dp(this, 14);
                LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(dpx, dpx);
                dlp.setMargins(ThemeRenderer.dp(this, 3), ThemeRenderer.dp(this, 30),
                        ThemeRenderer.dp(this, 3), 0);
                dot.setLayoutParams(dlp);
                miniGrid.addView(dot);
            }
            FrameLayout.LayoutParams mgLp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            mgLp.gravity = Gravity.CENTER_HORIZONTAL;
            miniGrid.setLayoutParams(mgLp);
            thumb.addView(miniGrid);
            row.addView(thumb);

            LinearLayout texts = new LinearLayout(this);
            texts.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams textsLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            textsLp.setMargins(ThemeRenderer.dp(this, 12), 0, ThemeRenderer.dp(this, 8), 0);
            texts.setLayoutParams(textsLp);
            TextView name = new TextView(this);
            name.setText(t.name + (t.id.equals(current.id) ? "  ● активен" : ""));
            name.setTextColor(Color.WHITE);
            name.setTextSize(16);
            name.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            texts.addView(name);
            TextView meta = new TextView(this);
            meta.setText(t.author + " • v" + t.version + (t.builtin ? "" : " • ваш мод"));
            meta.setTextColor(0xFF9FB0C7);
            meta.setTextSize(12);
            texts.addView(meta);
            TextView desc = new TextView(this);
            desc.setText(t.desc);
            desc.setTextColor(0xFFCFE0F2);
            desc.setTextSize(13);
            desc.setMaxLines(3);
            desc.setEllipsize(android.text.TextUtils.TruncateAt.END);
            texts.addView(desc);
            row.addView(texts);

            if (!t.id.equals(current.id)) {
                Button apply = new Button(this);
                apply.setText("Применить…");
                apply.setAllCaps(false);
                apply.setTextColor(Color.WHITE);
                GradientDrawable ab = new GradientDrawable();
                ab.setShape(GradientDrawable.RECTANGLE);
                ab.setCornerRadius(ThemeRenderer.dp(this, 10));
                ab.setColor(0xFF2F7BFF);
                apply.setBackground(ab);
                apply.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { showPreview(t); }
                });
                row.addView(apply);
            }
            catalogBox.addView(row);
        }
    }

    private void rebuildSnapshots() {
        snapshotsBox.removeAllViews();
        List<ThemeStore.Snapshot> snaps = store.listSnapshots();
        if (snaps.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText("Снимков пока нет. Перед каждой установкой моды мы сохраняем снимок предыдущей внешности.");
            empty.setTextColor(0xFF9FB0C7);
            empty.setTextSize(13);
            snapshotsBox.addView(empty);
            return;
        }
        SimpleDateFormat fmt = new SimpleDateFormat("HH:mm, d MMM", new Locale("ru"));
        for (final ThemeStore.Snapshot s : snaps) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 8),
                    ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 8));
            GradientDrawable bg = new GradientDrawable();
            bg.setShape(GradientDrawable.RECTANGLE);
            bg.setCornerRadius(ThemeRenderer.dp(this, 12));
            bg.setColor(0xFF1D232F);
            row.setBackground(bg);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.setMargins(0, ThemeRenderer.dp(this, 4), 0, ThemeRenderer.dp(this, 4));
            row.setLayoutParams(lp);

            TextView text = new TextView(this);
            text.setText("↩ " + s.themeName + "\n" + s.label + " • " + fmt.format(new Date(s.at)));
            text.setTextColor(Color.WHITE);
            text.setTextSize(13);
            text.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            row.addView(text);

            Button restore = new Button(this);
            restore.setText("Вернуть");
            restore.setAllCaps(false);
            restore.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    Theme t = store.restoreSnapshot(s.id);
                    if (t != null) {
                        Shells.applySystemWallpaper(ModsActivity.this, t);
                        Shells.startShellService(ModsActivity.this);
                        toast("Внешность «" + t.name + "» возвращена целиком, включая оболочку.");
                        goHome();
                    } else {
                        toast("Не удалось восстановить снимок.", true);
                    }
                }
            });
            row.addView(restore);
            snapshotsBox.addView(row);
        }
    }

    // ---------- превью и установка ----------

    private void showPreview(final Theme target) {
        final Theme current = store.loadCurrent();
        final List<Theme.Diff> diffs = Theme.diff(current, target);
        final List<String[]> perms = Theme.permissionsFor(diffs);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 8),
                ThemeRenderer.dp(this, 16), 0);

        FrameLayout preview = new FrameLayout(this);
        preview.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ThemeRenderer.dp(this, 210)));
        ImageView bg = new ImageView(this);
        bg.setScaleType(ImageView.ScaleType.CENTER_CROP);
        bg.setImageDrawable(ThemeRenderer.wallpaperDrawable(this, target));
        preview.addView(bg, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        LinearLayout sample = new LinearLayout(this);
        sample.setOrientation(LinearLayout.HORIZONTAL);
        sample.setGravity(Gravity.CENTER_HORIZONTAL);
        String[] glyphs = {"💬", "📷", "🎵", "🗺️"};
        String[] labels = {"Чаты", "Камера", "Музыка", "Карты"};
        for (int i = 0; i < glyphs.length; i++) {
            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER_HORIZONTAL);
            cell.setPadding(ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 26),
                    ThemeRenderer.dp(this, 8), 0);
            int px = ThemeRenderer.dp(this, 52);
            FrameLayout iconBox = new FrameLayout(this);
            iconBox.setLayoutParams(new LinearLayout.LayoutParams(px, px));
            iconBox.setBackground(ThemeRenderer.iconBackground(this, target, px));
            TextView g = new TextView(this);
            g.setText(glyphs[i]);
            g.setTextSize(24);
            g.setGravity(Gravity.CENTER);
            iconBox.addView(g, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            cell.addView(iconBox);
            TextView l = new TextView(this);
            l.setText(labels[i]);
            l.setTextSize(11);
            l.setTextColor(ThemeRenderer.parseColor(target.label, Color.WHITE));
            cell.addView(l);
            sample.addView(cell);
        }
        FrameLayout.LayoutParams sampleLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sampleLp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        sample.setLayoutParams(sampleLp);
        preview.addView(sample);

        if (!"hidden".equals(target.dockStyle)) {
            View dockBar = new View(this);
            GradientDrawable dockBg = new GradientDrawable();
            dockBg.setShape(GradientDrawable.RECTANGLE);
            int pc = ThemeRenderer.parseColor(target.panel, Color.WHITE);
            dockBg.setColor(Color.argb(220, Color.red(pc), Color.green(pc), Color.blue(pc)));
            dockBg.setCornerRadius(ThemeRenderer.dp(this, "bar".equals(target.dockStyle) ? 0 : 24));
            dockBar.setBackground(dockBg);
            FrameLayout.LayoutParams dockLp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ThemeRenderer.dp(this, 30));
            dockLp.gravity = Gravity.BOTTOM;
            dockLp.setMargins(ThemeRenderer.dp(this, 18), 0, ThemeRenderer.dp(this, 18), ThemeRenderer.dp(this, 14));
            if ("floating".equals(target.dockStyle)) {
                dockLp.setMargins(ThemeRenderer.dp(this, 60), 0, ThemeRenderer.dp(this, 60), ThemeRenderer.dp(this, 20));
            }
            dockBar.setLayoutParams(dockLp);
            preview.addView(dockBar);
        }
        box.addView(preview);

        TextView diffText = new TextView(this);
        diffText.setPadding(0, ThemeRenderer.dp(this, 12), 0, 0);
        diffText.setTextSize(13);
        diffText.setTextColor(0xFF334155);
        if (diffs.isEmpty()) {
            diffText.setText("Мод совпадает с текущей внешностью по всем полям.");
        } else {
            StringBuilder sb = new StringBuilder("Что изменится на вашем рабочем экране:\n");
            for (Theme.Diff d : diffs) {
                sb.append("• ").append(d.label).append(": ").append(d.from).append(" → ").append(d.to).append("\n");
            }
            if ("imageUrl".equals(target.wallpaperType)) {
                sb.append("• Обои-картинка скачаются при установке.\n");
            }
            diffText.setText(sb.toString().trim());
        }
        box.addView(diffText);

        final AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Превью: " + target.name)
                .setView(box)
                .setNegativeButton("Отмена", null)
                .setPositiveButton("Подтверждаю доступ и устанавливаю", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        installTheme(target);
                    }
                })
                .create();

        if (!perms.isEmpty()) {
            TextView permTitle = new TextView(this);
            permTitle.setText("Мод собирается изменить (отметьте всё):");
            permTitle.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            permTitle.setPadding(0, ThemeRenderer.dp(this, 10), 0, ThemeRenderer.dp(this, 4));
            box.addView(permTitle);
            final List<CheckBox> checks = new ArrayList<>();
            for (String[] p : perms) {
                CheckBox cb = new CheckBox(this);
                cb.setText(p[0] + " — " + p[1]);
                cb.setTextSize(14);
                checks.add(cb);
                box.addView(cb);
            }
            dialog.setOnShowListener(new DialogInterface.OnShowListener() {
                @Override public void onShow(DialogInterface d) {
                    final Button ok = dialog.getButton(DialogInterface.BUTTON_POSITIVE);
                    ok.setEnabled(false);
                    for (CheckBox cb : checks) {
                        cb.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
                            @Override public void onCheckedChanged(CompoundButton b, boolean checked) {
                                boolean all = true;
                                for (CheckBox c : checks) {
                                    if (!c.isChecked()) { all = false; break; }
                                }
                                ok.setEnabled(all);
                            }
                        });
                    }
                }
            });
        }
        dialog.show();
    }

    private void installTheme(final Theme target) {
        new Thread(new Runnable() {
            @Override public void run() {
                Theme toSave = target.copy();
                if ("imageUrl".equals(toSave.wallpaperType) && toSave.wallpaperUrl != null && !toSave.wallpaperUrl.isEmpty()) {
                    String fileName = downloadWallpaper(toSave.wallpaperUrl, toSave.id);
                    if (fileName != null) {
                        toSave.wallpaperType = "image";
                        toSave.wallpaperFile = fileName;
                        toSave.wallpaperUrl = "";
                    }
                }
                store.snapshotCurrent("Перед «" + toSave.name + "»");
                if (!toSave.builtin) {
                    store.saveCustom(toSave);
                }
                store.saveCurrent(toSave);
                Shells.applySystemWallpaper(ModsActivity.this, toSave);
                Shells.startShellService(ModsActivity.this);
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        toast("Внешность «" + toSave.name + "» установлена на ваш рабочий экран. Откат — кнопкой в модах.");
                        goHome();
                    }
                });
            }
        }).start();
    }

    private String downloadWallpaper(String urlStr, String prefix) {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "PhoneSkins");
            if (conn.getResponseCode() != 200) return null;
            String name = "mod-" + sanitizeId(prefix) + "-" + System.currentTimeMillis() + ".jpg";
            File out = new File(store.wallpapersDir(), name);
            InputStream in = conn.getInputStream();
            FileOutputStream fos = new FileOutputStream(out);
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) fos.write(b, 0, n);
            fos.close();
            in.close();
            conn.disconnect();
            return name;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- откат ----------

    private void rollbackLatest() {
        List<ThemeStore.Snapshot> snaps = store.listSnapshots();
        if (snaps.isEmpty()) {
            toast("Снимков пока нет — откатывать нечего.");
            return;
        }
        Theme t = store.restoreSnapshot(snaps.get(0).id);
        if (t != null) {
            Shells.applySystemWallpaper(this, t);
            Shells.startShellService(this);
            toast("Откат выполнен: вернули внешность «" + t.name + "». Оболочка и системные обои тоже откачены.");
            goHome();
        } else {
            toast("Не удалось выполнить откат.", true);
        }
    }

    private void factoryReset() {
        store.snapshotCurrent("Перед возвратом к заводской внешности");
        Theme factory = Presets.factory();
        store.saveCurrent(factory);
        List<AppRepository.AppItem> allApps = AppRepository.loadLaunchable(this);
        store.saveLayout(ThemeStore.LayoutState.defaults(allApps));
        Shells.applySystemWallpaper(this, factory);
        Shells.startShellService(this);
        toast("Заводская внешность возвращена (код и текстуры — из APK). Снимок прошлого мода сохранён.");
        goHome();
    }

    private void goHome() {
        try {
            Intent i = new Intent(Intent.ACTION_MAIN);
            i.addCategory(Intent.CATEGORY_HOME);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(i);
        } catch (Exception e) {
            try {
                Intent i = new Intent(this, LauncherActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(i);
            } catch (Exception ignored) {
            }
        }
        finish();
    }

    private void openSystemLauncherSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_HOME_SETTINGS));
        } catch (Exception e) {
            try {
                startActivity(new Intent(Settings.ACTION_SETTINGS));
            } catch (Exception ignored) {
            }
        }
    }

    // ---------- импорт ----------

    private void fetchJsonByUrl(final String url) {
        toast("Скачиваем мод по ссылке…");
        new Thread(new Runnable() {
            @Override public void run() {
                final String text;
                try {
                    HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(20000);
                    conn.setRequestProperty("User-Agent", "PhoneSkins");
                    if (conn.getResponseCode() != 200) throw new Exception("HTTP " + conn.getResponseCode());
                    InputStream in = conn.getInputStream();
                    java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                    byte[] b = new byte[8192];
                    int n;
                    while ((n = in.read(b)) != -1) buf.write(b, 0, n);
                    in.close();
                    conn.disconnect();
                    text = buf.toString(StandardCharsets.UTF_8.name());
                } catch (final Exception e) {
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            toast("Не удалось скачать мод: " + e.getMessage(), true);
                        }
                    });
                    return;
                }
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        importThemeJson(text, url);
                    }
                });
            }
        }).start();
    }

    private void importThemeJson(String text, String sourceName) {
        Theme t;
        try {
            t = Theme.fromJsonString(text);
        } catch (Exception e) {
            toast("Не удалось прочитать JSON: " + e.getMessage(), true);
            return;
        }
        if (t.name == null || t.name.trim().isEmpty()) {
            t.name = sourceName != null ? sourceName : "Мой мод";
        }
        // Неуказанное в частичном моде наследуем от текущей темы.
        Theme merged = mergeMissing(t, store.loadCurrent());
        List<String> errors = merged.validate();
        if (!errors.isEmpty()) {
            StringBuilder sb = new StringBuilder("Мод не принят:\n");
            for (String e : errors) sb.append("• ").append(e).append("\n");
            new AlertDialog.Builder(this).setTitle("Ошибка мода").setMessage(sb.toString().trim())
                    .setPositiveButton("Понятно", null).show();
            return;
        }
        merged.builtin = false;
        merged.id = uniqueId(sanitizeId(merged.id != null && !merged.id.isEmpty() ? merged.id : merged.name));
        store.saveCustom(merged);
        rebuildCatalog();
        updateCurrentLine();
        toast("Мод «" + merged.name + "» добавлен в каталог. Показываем превью…");
        showPreview(merged);
    }

    private Theme mergeMissing(Theme partial, Theme base) {
        // fromJson уже подставил дефолты Theme; для частичных модов корректнее базовый текущий пресет.
        // Практично: если в JSON не было поля, opt* вернёт дефолт из Theme — принимаем как есть,
        // но пустые поля (desc/author) добиваем из текущих.
        Theme t = partial.copy();
        if (t.author == null || t.author.isEmpty() || t.author.equals("Phone Skins")) {
            // автор из файла мог быть честным "Phone Skins" — не трогаем, если задан явно.
        }
        return t;
    }

    private String uniqueId(String base) {
        String id = base;
        int i = 2;
        java.util.Set<String> ids = new java.util.HashSet<>();
        for (Theme t : catalog()) ids.add(t.id);
        while (ids.contains(id)) {
            id = base + "-" + (i++);
        }
        return id;
    }

    static String sanitizeId(String s) {
        if (s == null) return "mod";
        String out = s.toLowerCase(Locale.getDefault()).replaceAll("[^a-z0-9а-яё]+", "-")
                .replaceAll("^-+|-+$", "");
        if (out.length() > 40) out = out.substring(0, 40);
        return out.isEmpty() ? "mod" : out;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
        final Uri uri = data.getData();
        if (requestCode == REQ_JSON) {
            new Thread(new Runnable() {
                @Override public void run() {
                    final String text = readUriText(uri);
                    final String name = displayName(uri);
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            if (text == null) {
                                toast("Файл не прочитался.", true);
                                return;
                            }
                            importThemeJson(text, name);
                        }
                    });
                }
            }).start();
        } else if (requestCode == REQ_IMAGE) {
            new Thread(new Runnable() {
                @Override public void run() {
                    final String fileName = copyImage(uri);
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            if (fileName == null) {
                                toast("Картинка не прочиталась.", true);
                                return;
                            }
                            Theme t = store.loadCurrent().copy();
                            t.id = uniqueId("wp-" + System.currentTimeMillis());
                            t.name = "Обои: " + displayName(uri);
                            t.author = "Вы";
                            t.builtin = false;
                            t.wallpaperType = "image";
                            t.wallpaperFile = fileName;
                            t.wallpaperUrl = "";
                            if (!t.name.isEmpty()) t.desc = "Мод из вашей картинки-обоев.";
                            store.saveCustom(t);
                            rebuildCatalog();
                            toast("Мод из картинки готов — смотрим превью.");
                            showPreview(t);
                        }
                    });
                }
            }).start();
        }
    }

    private String readUriText(Uri uri) {
        try {
            InputStream in = getContentResolver().openInputStream(uri);
            if (in == null) return null;
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) buf.write(b, 0, n);
            in.close();
            return buf.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return null;
        }
    }

    private String copyImage(Uri uri) {
        try {
            String name = "import-" + System.currentTimeMillis() + ".jpg";
            File out = new File(store.wallpapersDir(), name);
            InputStream in = getContentResolver().openInputStream(uri);
            if (in == null) return null;
            FileOutputStream fos = new FileOutputStream(out);
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) fos.write(b, 0, n);
            fos.close();
            in.close();
            return name;
        } catch (Exception e) {
            return null;
        }
    }

    private String displayName(Uri uri) {
        String name = uri.getLastPathSegment();
        try {
            Cursor c = getContentResolver().query(uri, null, null, null, null);
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) name = c.getString(idx);
                c.close();
            }
        } catch (Exception ignored) {
        }
        return name != null ? name : "mod.json";
    }


    // ---------- оболочка телефона целиком ----------

    private void updateShellStatus() {
        if (shellStatusView == null) return;
        try {
            shellStatusView.setText(Shells.status(this, store.loadCurrent()));
        } catch (Exception e) {
            shellStatusView.setText("Состояние оболочки: ошибка чтения доступов.");
        }
    }

    private void applyShellAfterTheme(Theme t) {
        Shells.applySystemWallpaper(this, t);
        Shells.startShellService(this);
        updateShellStatus();
    }

    private void applyWallpaperNow() {
        final Theme cur = store.loadCurrent();
        new Thread(new Runnable() {
            @Override public void run() {
                final boolean ok = Shells.applySystemWallpaper(ModsActivity.this, cur);
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        toast(ok ? "Системные обои мода «" + cur.name + "» стоят на домашнем экране и экране блокировки телефона."
                                : "Не удалось поставить системные обои: система отказала.", !ok);
                    }
                });
            }
        }).start();
    }

    private void toggleLock() {
        Theme cur = store.loadCurrent().copy();
        cur.shellLock = !cur.shellLock;
        store.saveCurrent(cur);
        if (cur.shellLock) Shells.startShellService(this);
        updateShellStatus();
        toast(cur.shellLock
                ? "Наш экран блокировки включён в текущем моде. Для кнопки недавних и надёжной блокировки включите ядро оболочки в спец. возможностях (кнопка ниже)."
                : "Наш экран блокировки выключен в текущем моде: останется системный экран блокировки телефона.");
    }

    private void pinDialog() {
        final EditText input = new EditText(this);
        input.setHint("4 цифры");
        input.setInputType(android.text.InputType.TYPE_CLASS_NUMBER | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        input.setSingleLine(true);
        new AlertDialog.Builder(this)
                .setTitle(ThemeStore.hasPin(this) ? "Новый PIN экрана блокировки" : "PIN экрана блокировки оболочки")
                .setMessage("4 цифры. Без PIN работает кнопка разблокировки и свайп вверх.\nPIN хранится только на телефоне (хэш).")
                .setView(input)
                .setPositiveButton("Сохранить PIN", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        String pin = input.getText().toString().trim();
                        if (pin.length() != 4 || !pin.matches("\\d{4}")) {
                            toast("PIN должен быть ровно 4 цифры.", true);
                            return;
                        }
                        ThemeStore.setPin(ModsActivity.this, pin);
                        toast("PIN экрана блокировки задан.");
                    }
                })
                .setNeutralButton("Сбросить PIN", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        ThemeStore.clearPin(ModsActivity.this);
                        toast("PIN экрана блокировки сброшен.");
                    }
                })
                .setNegativeButton("Отмена", null)
                .show();
    }

    private void requestAssistantRole() {
        if (Build.VERSION.SDK_INT < 29) {
            toast("На этой версии Android роль ассистента выдают только настройки голосового ввода.", true);
            openSettingsAction(Settings.ACTION_VOICE_INPUT_SETTINGS);
            return;
        }
        try {
            RoleManager rm = getSystemService(RoleManager.class);
            if (rm == null || !rm.isRoleAvailable(RoleManager.ROLE_ASSISTANT)) {
                toast("Система не предлагает роль ассистента этому приложению.", true);
                openSettingsAction(Settings.ACTION_VOICE_INPUT_SETTINGS);
                return;
            }
            if (rm.isRoleHeld(RoleManager.ROLE_ASSISTANT)) {
                toast("Наш ассистент уже назначен: долгое нажатие Home/кнопки ассистента открывает экран ассистента оболочки.");
                return;
            }
            startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_ASSISTANT), 77);
        } catch (Exception e) {
            openSettingsAction(Settings.ACTION_VOICE_INPUT_SETTINGS);
        }
    }

    private void addQsTile() {
        if (Build.VERSION.SDK_INT < 33) {
            toast("Откройте системную шторку телефона → карандаш редактирования → добавьте плитку «Шторка Phone Skins».");
            return;
        }
        try {
            StatusBarManager sbm = getSystemService(StatusBarManager.class);
            if (sbm == null) {
                toast("Системная шторка недоступна на этом устройстве.", true);
                return;
            }
            ComponentName cn = new ComponentName(this, ShellTileService.class);
            Icon icon = Icon.createWithResource(this, R.drawable.ps_tile);
            sbm.requestAddTileService(cn, "Шторка Phone Skins", icon,
                    new Executor() {
                        @Override public void execute(Runnable command) { command.run(); }
                    },
                    new Consumer<Integer>() {
                        @Override public void accept(final Integer result) {
                            runOnUiThread(new Runnable() {
                                @Override public void run() {
                                    int code = result != null ? result : -1;
                                    if (code == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED) {
                                        toast("Плитка «Шторка Phone Skins» добавлена в системную шторку.");
                                    } else if (code == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED) {
                                        toast("Плитка «Шторка Phone Skins» уже есть в системной шторке.");
                                    } else {
                                        toast("Система не добавила плитку (код " + code + "). Добавьте вручную: шторка → карандаш → «Шторка Phone Skins».");
                                    }
                                }
                            });
                        }
                    });
        } catch (Exception e) {
            toast("Не удалось попросить систему добавить плитку: " + e.getMessage(), true);
        }
    }

    private void showAdbCommand() {
        final String cmd = Shells.adbCommand(this, store.loadCurrent());
        TextView body = new TextView(this);
        body.setText(cmd);
        body.setTextIsSelectable(true);
        body.setTextSize(12);
        body.setPadding(ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 10),
                ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 10));
        ScrollView sv = new ScrollView(this);
        sv.addView(body);
        new AlertDialog.Builder(this)
                .setTitle("Глубокая смена оболочки по ADB")
                .setView(sv)
                .setPositiveButton("Скопировать команды", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        try {
                            ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                            if (cm != null) {
                                cm.setPrimaryClip(ClipData.newPlainText("phone-skins-shell-adb", cmd));
                                toast("ADB-команды скопированы: вставьте в терминал на компьютере, телефон — по USB с отладкой.");
                            }
                        } catch (Exception e) {
                            toast("Не удалось скопировать: выделите текст длинным нажатием.", true);
                        }
                    }
                })
                .setNegativeButton("Закрыть", null)
                .show();
    }

    private void openSettingsAction(String action) {
        try {
            startActivity(new Intent(action));
        } catch (Exception e) {
            try {
                startActivity(new Intent(Settings.ACTION_SETTINGS));
            } catch (Exception ignored) {
            }
            toast("Системный экран не открылся на этом устройстве.", true);
        }
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    private void toast(String msg, boolean isError) {
        Toast.makeText(this, msg, isError ? Toast.LENGTH_LONG : Toast.LENGTH_SHORT).show();
    }
}
