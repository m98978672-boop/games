package com.games.phoneskins;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.provider.Settings;
import android.view.DragEvent;
import android.view.Gravity;
import android.view.MenuItem;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.ScrollView;
import android.widget.TableLayout;
import android.widget.TableRow;
import android.widget.TextView;
import android.widget.Toast;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Настоящий домашний экран телефона (лаунчер): ставится как HOME-приложение
 * и заменяет рабочий экран. Всё рисуется нативно под активную тему:
 * обои, сетка приложений, папки (5 стилей), док, ящик приложений,
 * анимации открытия папок/ящика и запуска приложений.
 */
public class LauncherActivity extends Activity {

    private static final int MODE_HOME = 0;
    private static final int MODE_DOCK = 1;
    private static final int MODE_FOLDER = 2;
    private static final int MODE_DRAWER = 3;

    private ThemeStore store;
    private Theme theme;
    private ThemeStore.LayoutState layout;
    private List<AppRepository.AppItem> apps = new ArrayList<>();
    private java.util.Map<String, AppRepository.AppItem> byKey = new java.util.LinkedHashMap<>();

    private FrameLayout root;
    private FrameLayout folderOverlay;
    private FrameLayout drawerOverlay;
    private TextView trashView;
    private TextView clockText;
    private TextView dateText;
    private TextView dotsView;
    private HorizontalScrollView pager;
    private String openFolderId;
    private boolean needsRebuildAfterDrag = false;

    private final Handler clockHandler = new Handler();
    private final Runnable clockTick = new Runnable() {
        @Override
        public void run() {
            updateClock();
            clockHandler.postDelayed(this, 20000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = new ThemeStore(this);
        theme = store.loadCurrent();
        apps = AppRepository.loadLaunchable(this);
        byKey.clear();
        for (AppRepository.AppItem a : apps) byKey.put(a.key, a);
        layout = store.loadLayout(apps);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
        Shells.startShellService(this);
        UpdateChecker.checkOnStart(this);
        rebuildAll();
    }

    @Override
    protected void onResume() {
        super.onResume();
        clockHandler.removeCallbacks(clockTick);
        clockHandler.post(clockTick);
        // Тема могла смениться в ModsActivity — перечитаем тихо, если файл новее.
        Theme fresh = store.loadCurrent();
        if (fresh != null && (theme == null || !fresh.toJson().toString().equals(theme.toJson().toString()))) {
            theme = fresh;
            layout = store.loadLayout(apps);
            rebuildAll();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        clockHandler.removeCallbacks(clockTick);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        closeOverlays();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        rebuildAll();
    }

    @Override
    public void onBackPressed() {
        if (drawerOverlay != null && drawerOverlay.getVisibility() == View.VISIBLE) {
            drawerOverlay.setVisibility(View.GONE);
            return;
        }
        if (folderOverlay != null && folderOverlay.getVisibility() == View.VISIBLE) {
            folderOverlay.setVisibility(View.GONE);
            openFolderId = null;
            return;
        }
        // На домашнем экране BACK ничего не делает (как у родного лаунчера).
    }

    // ---------- сборка экрана ----------

    private void rebuildAll() {
        fallbackTriedReset();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        ImageView wallpaper = new ImageView(this);
        wallpaper.setScaleType(ImageView.ScaleType.CENTER_CROP);
        wallpaper.setImageDrawable(ThemeRenderer.wallpaperDrawable(this, theme));
        wallpaper.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        wallpaper.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) {
                showHomeMenu(v);
                return true;
            }
        });
        root.addView(wallpaper);

        applyStatusBarStyle();

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        int statusH = statusBarHeightPx();
        content.setPadding(0, statusH, 0, 0);
        root.addView(content);

        // Виджет часов или просто отступ от статус-бара.
        LinearLayout widgetBox = new LinearLayout(this);
        widgetBox.setOrientation(LinearLayout.VERTICAL);
        widgetBox.setGravity(Gravity.CENTER_HORIZONTAL);
        widgetBox.setPadding(0, ThemeRenderer.dp(this, 10), 0, ThemeRenderer.dp(this, 6));
        if (theme.widget) {
            clockText = new TextView(this);
            clockText.setTextSize(52);
            clockText.setTypeface(android.graphics.Typeface.create("sans-serif-thin", android.graphics.Typeface.NORMAL));
            clockText.setTextColor(ThemeRenderer.parseColor(theme.label, Color.WHITE));
            clockText.setShadowLayer(8, 0, 2, 0x66000000);
            dateText = new TextView(this);
            dateText.setTextSize(14);
            dateText.setTextColor(ThemeRenderer.parseColor(theme.label, Color.WHITE));
            dateText.setShadowLayer(6, 0, 1, 0x66000000);
            widgetBox.addView(clockText);
            widgetBox.addView(dateText);
            updateClock();
            widgetBox.setOnTouchListener(new View.OnTouchListener() {
                float downY;
                long downAt;
                @Override public boolean onTouch(View v, MotionEvent e) {
                    if (e.getAction() == MotionEvent.ACTION_DOWN) {
                        downY = e.getY();
                        downAt = System.currentTimeMillis();
                    } else if (e.getAction() == MotionEvent.ACTION_UP) {
                        if (downY - e.getY() > ThemeRenderer.dp(LauncherActivity.this, 60)
                                && System.currentTimeMillis() - downAt < 450) {
                            openDrawer();
                        }
                    }
                    return false;
                }
            });
        } else {
            widgetBox.setMinimumHeight(ThemeRenderer.dp(this, 18));
        }
        content.addView(widgetBox);

        // Страницы домашнего экрана.
        pager = new HorizontalScrollView(this);
        pager.setHorizontalScrollBarEnabled(false);
        LinearLayout.LayoutParams pagerLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        pager.setLayoutParams(pagerLp);
        LinearLayout pages = new LinearLayout(this);
        pages.setOrientation(LinearLayout.HORIZONTAL);
        pager.addView(pages);
        buildPages(pages);
        content.addView(pager);

        dotsView = new TextView(this);
        dotsView.setGravity(Gravity.CENTER);
        dotsView.setTextColor(ThemeRenderer.parseColor(theme.label, Color.WHITE));
        LinearLayout.LayoutParams dotsLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        dotsLp.setMargins(0, ThemeRenderer.dp(this, 2), 0, 0);
        dotsView.setLayoutParams(dotsLp);
        updateDots(0);
        content.addView(dotsView);

        // Кнопка ящика приложений (+ свайп вверх по виджету).
        TextView drawerBtn = new TextView(this);
        drawerBtn.setText("▲ Все приложения");
        drawerBtn.setTextSize(13);
        drawerBtn.setTextColor(ThemeRenderer.parseColor(theme.label, Color.WHITE));
        drawerBtn.setShadowLayer(5, 0, 1, 0x66000000);
        drawerBtn.setGravity(Gravity.CENTER);
        drawerBtn.setPadding(ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 6),
                ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 6));
        drawerBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openDrawer(); }
        });
        LinearLayout.LayoutParams drawerLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        drawerLp.gravity = Gravity.CENTER_HORIZONTAL;
        drawerLp.setMargins(0, ThemeRenderer.dp(this, 2), 0, ThemeRenderer.dp(this, 6));
        drawerBtn.setLayoutParams(drawerLp);
        content.addView(drawerBtn);

        // Док.
        if (!"hidden".equals(theme.dockStyle) && !layout.dock.isEmpty()) {
            LinearLayout dock = buildDock();
            content.addView(dock);
        } else {
            View spacer = new View(this);
            spacer.setLayoutParams(new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ThemeRenderer.dp(this, 10)));
            content.addView(spacer);
        }

        // Зона удаления (видна только во время перетаскивания).
        trashView = new TextView(this);
        trashView.setText("🗑 Убрать с экрана");
        trashView.setTextColor(Color.WHITE);
        trashView.setTextSize(15);
        trashView.setGravity(Gravity.CENTER);
        trashView.setPadding(ThemeRenderer.dp(this, 18), ThemeRenderer.dp(this, 10),
                ThemeRenderer.dp(this, 18), ThemeRenderer.dp(this, 10));
        GradientDrawable trashBg = new GradientDrawable();
        trashBg.setShape(GradientDrawable.RECTANGLE);
        trashBg.setCornerRadius(ThemeRenderer.dp(this, 24));
        trashBg.setColor(0xCCE8402C);
        trashView.setBackground(trashBg);
        FrameLayout.LayoutParams trashLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        trashLp.gravity = Gravity.CENTER_HORIZONTAL | Gravity.BOTTOM;
        trashLp.setMargins(0, 0, 0, ThemeRenderer.dp(this, 110));
        trashView.setLayoutParams(trashLp);
        trashView.setVisibility(View.GONE);
        trashView.setOnDragListener(trashDragListener);
        root.addView(trashView);

        // Кнопка модов.
        TextView modsBtn = new TextView(this);
        modsBtn.setText("🎨 Моды");
        modsBtn.setTextSize(13);
        modsBtn.setTextColor(ThemeRenderer.parseColor(theme.ink, Color.BLACK));
        modsBtn.setPadding(ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 7),
                ThemeRenderer.dp(this, 12), ThemeRenderer.dp(this, 7));
        GradientDrawable mb = new GradientDrawable();
        mb.setShape(GradientDrawable.RECTANGLE);
        mb.setCornerRadius(ThemeRenderer.dp(this, 20));
        mb.setColor(ThemeRenderer.parseColor(theme.panel, Color.WHITE));
        mb.setAlpha(230);
        modsBtn.setBackground(mb);
        modsBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openMods(); }
        });
        FrameLayout.LayoutParams modsLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        modsLp.gravity = Gravity.TOP | Gravity.END;
        modsLp.setMargins(0, statusH + ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 12), 0);
        modsBtn.setLayoutParams(modsLp);
        root.addView(modsBtn);

        folderOverlay = new FrameLayout(this);
        folderOverlay.setBackgroundColor(0xB0000000);
        folderOverlay.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        folderOverlay.setVisibility(View.GONE);
        folderOverlay.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { closeFolderOverlay(); }
        });
        root.addView(folderOverlay);

        drawerOverlay = new FrameLayout(this);
        int panelColor = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
        drawerOverlay.setBackgroundColor(Color.argb(245, Color.red(panelColor), Color.green(panelColor), Color.blue(panelColor)));
        drawerOverlay.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        drawerOverlay.setVisibility(View.GONE);
        root.addView(drawerOverlay);

        setContentView(root);
    }

    private void fallbackTriedReset() {
        // Сброс флага не нужен (фолбэк одноразовый на запуск), метод — заглушка структуры.
    }

    private int statusBarHeightPx() {
        int resId = getResources().getIdentifier("status_bar_height", "dimen", "android");
        return resId > 0 ? getResources().getDimensionPixelSize(resId) : ThemeRenderer.dp(this, 24);
    }

    private void applyStatusBarStyle() {
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        int c = ThemeRenderer.parseColor(theme.wallpaperColor, 0xFF2F6FD6);
        double lum = (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255.0;
        int flags = getWindow().getDecorView().getSystemUiVisibility();
        if (lum > 0.65) {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        } else {
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        }
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    private void updateClock() {
        if (clockText == null) return;
        java.text.DateFormat timeFmt = new SimpleDateFormat("H:mm", Locale.getDefault());
        java.text.DateFormat dateFmt = new SimpleDateFormat("EEEE, d MMMM", new Locale("ru"));
        String now = timeFmt.format(new Date());
        clockText.setText(now);
        if (dateText != null) {
            String d = dateFmt.format(new Date());
            dateText.setText(d.substring(0, 1).toUpperCase(Locale.getDefault()) + d.substring(1));
        }
    }

    // ---------- страницы и док ----------

    private void buildPages(final LinearLayout pagesHolder) {
        int cols = Math.max(3, Math.min(5, theme.gridCols));
        int rows = theme.widget ? 5 : 6;
        int capacity = cols * rows;
        int screenW = getResources().getDisplayMetrics().widthPixels;

        List<List<String>> chunks = new ArrayList<>();
        List<String> items = layout.home;
        if (items.isEmpty()) {
            chunks.add(new ArrayList<String>());
        } else {
            for (int i = 0; i < items.size(); i += capacity) {
                chunks.add(new ArrayList<>(items.subList(i, Math.min(items.size(), i + capacity))));
            }
        }

        for (List<String> chunk : chunks) {
            TableLayout table = new TableLayout(this);
            table.setLayoutParams(new LinearLayout.LayoutParams(screenW, ViewGroup.LayoutParams.MATCH_PARENT));
            table.setStretchAllColumns(true);
            for (int r = 0; r < rows; r++) {
                TableRow row = new TableRow(this);
                for (int c = 0; c < cols; c++) {
                    int idx = r * cols + c;
                    View cell;
                    if (idx < chunk.size()) {
                        cell = makeHomeCell(chunk.get(idx), MODE_HOME);
                    } else {
                        cell = new View(this);
                    }
                    TableRow.LayoutParams lp = new TableRow.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                    lp.gravity = Gravity.CENTER;
                    cell.setLayoutParams(lp);
                    row.addView(cell);
                }
                table.addView(row);
            }
            pagesHolder.addView(table);
        }

        pager.setOnScrollChangeListener(new View.OnScrollChangeListener() {
            @Override
            public void onScrollChange(View v, int scrollX, int scrollY, int oldScrollX, int oldScrollY) {
                int screenW2 = getResources().getDisplayMetrics().widthPixels;
                int page = screenW2 > 0 ? Math.round((float) scrollX / screenW2) : 0;
                updateDots(page);
            }
        });
        updateDots(0);
    }

    private void updateDots(int current) {
        if (dotsView == null || pager == null) return;
        int cols = Math.max(3, Math.min(5, theme.gridCols));
        int rows = theme.widget ? 5 : 6;
        int pages = Math.max(1, (int) Math.ceil((double) Math.max(1, layout.home.size()) / (cols * rows)));
        if (pages <= 1 || layout.home.isEmpty()) {
            dotsView.setVisibility(View.GONE);
            return;
        }
        dotsView.setVisibility(View.VISIBLE);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < pages; i++) {
            sb.append(i == current ? "●" : "○").append(" ");
        }
        dotsView.setText(sb.toString().trim());
    }

    private LinearLayout buildDock() {
        LinearLayout dock = new LinearLayout(this);
        dock.setOrientation(LinearLayout.HORIZONTAL);
        dock.setGravity(Gravity.CENTER);
        int padH = ThemeRenderer.dp(this, 14);
        int padV = ThemeRenderer.dp(this, 10);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.gravity = Gravity.CENTER_HORIZONTAL;
        int panelColor = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        if ("bar".equals(theme.dockStyle)) {
            lp.width = ViewGroup.LayoutParams.MATCH_PARENT;
            lp.setMargins(0, 0, 0, 0);
            bg.setColor(Color.argb(200, Color.red(panelColor), Color.green(panelColor), Color.blue(panelColor)));
            bg.setCornerRadius(0);
        } else if ("floating".equals(theme.dockStyle)) {
            lp.setMargins(ThemeRenderer.dp(this, 44), ThemeRenderer.dp(this, 6),
                    ThemeRenderer.dp(this, 44), ThemeRenderer.dp(this, 18));
            bg.setColor(Color.argb(242, Color.red(panelColor), Color.green(panelColor), Color.blue(panelColor)));
            bg.setCornerRadius(ThemeRenderer.dp(this, 28));
        } else { // pill
            lp.setMargins(ThemeRenderer.dp(this, 18), ThemeRenderer.dp(this, 4),
                    ThemeRenderer.dp(this, 18), ThemeRenderer.dp(this, 16));
            bg.setColor(Color.argb(210, Color.red(panelColor), Color.green(panelColor), Color.blue(panelColor)));
            bg.setCornerRadius(ThemeRenderer.dp(this, 36));
        }
        dock.setBackground(bg);
        dock.setPadding(padH, padV, padH, padV);
        dock.setLayoutParams(lp);
        dock.setOnDragListener(dockDragListener);
        for (String key : layout.dock) {
            View cell = makeHomeCell(key, MODE_DOCK);
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            clp.setMargins(ThemeRenderer.dp(this, 8), 0, ThemeRenderer.dp(this, 8), 0);
            cell.setLayoutParams(clp);
            dock.addView(cell);
        }
        return dock;
    }

    // ---------- ячейки ----------

    /** key: "pkg/cls" приложение или "folder:<id>" папка. */
    private View makeHomeCell(final String key, final int mode) {
        LinearLayout cell = new LinearLayout(this);
        cell.setOrientation(LinearLayout.VERTICAL);
        cell.setGravity(Gravity.CENTER_HORIZONTAL);
        cell.setPadding(ThemeRenderer.dp(this, 4), ThemeRenderer.dp(this, 8),
                ThemeRenderer.dp(this, 4), ThemeRenderer.dp(this, 4));
        cell.setTag(key);

        boolean isFolder = key.startsWith("folder:");
        int iconSizeDp = mode == MODE_DOCK ? 54 : 58;
        int iconPx = ThemeRenderer.dp(this, iconSizeDp);

        FrameLayout iconBox = new FrameLayout(this);
        FrameLayout.LayoutParams iconLp = new FrameLayout.LayoutParams(iconPx, iconPx);
        iconLp.gravity = Gravity.CENTER_HORIZONTAL;
        iconBox.setLayoutParams(iconLp);
        iconBox.setBackground(ThemeRenderer.iconBackground(this, theme, iconPx));

        TextView label = new TextView(this);
        label.setSingleLine(true);
        label.setEllipsize(android.text.TextUtils.TruncateAt.END);
        label.setTextSize(11);
        label.setGravity(Gravity.CENTER);
        label.setMaxWidth(ThemeRenderer.dp(this, 76));
        LinearLayout.LayoutParams labelLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        labelLp.gravity = Gravity.CENTER_HORIZONTAL;
        labelLp.setMargins(0, ThemeRenderer.dp(this, 3), 0, 0);
        label.setLayoutParams(labelLp);

        if (isFolder) {
            String fid = key.substring("folder:".length());
            ThemeStore.Folder folder = layout.folders.get(fid);
            if (folder != null) {
                label.setText(folder.name);
                iconBox.addView(buildFolderMiniIcon(folder, iconPx));
            } else {
                label.setText("Папка");
                TextView glyph = new TextView(this);
                glyph.setText("📁");
                glyph.setTextSize(26);
                glyph.setGravity(Gravity.CENTER);
                iconBox.addView(glyph, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            }
        } else {
            AppRepository.AppItem app = byKey.get(key);
            if (app == null) {
                label.setText("?");
            } else {
                label.setText(app.label);
                if (app.icon != null) {
                    ImageView iv = new ImageView(this);
                    iv.setImageBitmap(app.icon);
                    iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
                    int pad = ThemeRenderer.dp(this, 7);
                    iv.setPadding(pad, pad, pad, pad);
                    ThemeRenderer.applyIconStyle(iv, theme);
                    if (iconClipNeeded()) {
                        iv.setClipToOutline(true);
                        iv.setOutlineProvider(new android.view.ViewOutlineProvider() {
                            @Override
                            public void getOutline(View view, android.graphics.Outline outline) {
                                float r = ThemeRenderer.cornerRadiusPx(theme, view.getWidth());
                                outline.setRoundRect(0, 0, view.getWidth(), view.getHeight(), r);
                            }
                        });
                    }
                    iconBox.addView(iv, new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                }
            }
            label.setShadowLayer(4, 0, 1, 0x99000000);
        }
        label.setTextColor(ThemeRenderer.parseColor(theme.label, Color.WHITE));
        cell.addView(iconBox);
        cell.addView(label);

        cell.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (key.startsWith("folder:")) {
                    openFolder(key.substring("folder:".length()));
                } else {
                    AppRepository.AppItem app = byKey.get(key);
                    if (app != null) launchApp(app);
                }
            }
        });

        if (mode == MODE_HOME || mode == MODE_DOCK) {
            cell.setOnLongClickListener(new View.OnLongClickListener() {
                @Override public boolean onLongClick(View v) {
                    startCellDrag(v, key);
                    return true;
                }
            });
            cell.setOnDragListener(cellDragListener);
        }
        if (mode == MODE_DOCK) {
            label.setVisibility(View.GONE);
        }
        return cell;
    }

    private boolean iconClipNeeded() {
        return true;
    }

    private View buildFolderMiniIcon(ThemeStore.Folder folder, int sizePx) {
        FrameLayout box = new FrameLayout(this);
        box.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        int pad = ThemeRenderer.dp(this, 8);
        box.setPadding(pad, pad, pad, pad);
        int shown = 0;
        for (String appKey : folder.apps) {
            if (shown >= 4) break;
            AppRepository.AppItem app = byKey.get(appKey);
            if (app == null || app.icon == null) continue;
            ImageView iv = new ImageView(this);
            iv.setImageBitmap(app.icon);
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            ThemeRenderer.applyIconStyle(iv, theme);
            int cell = (sizePx - pad * 2) / 2;
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(cell, cell);
            lp.gravity = Gravity.TOP | Gravity.START;
            lp.setMargins((shown % 2) * cell, (shown / 2) * cell, 0, 0);
            iv.setLayoutParams(lp);
            box.addView(iv);
            shown++;
        }
        if (shown == 0) {
            TextView glyph = new TextView(this);
            glyph.setText("📁");
            glyph.setTextSize(24);
            glyph.setGravity(Gravity.CENTER);
            box.addView(glyph, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        return box;
    }

    private void launchApp(AppRepository.AppItem app) {
        try {
            startActivity(app.launchIntent(), ThemeRenderer.launchOptions(this, theme));
        } catch (Exception e) {
            Toast.makeText(this, "Не удалось открыть: " + app.label, Toast.LENGTH_SHORT).show();
        }
    }

    // ---------- перетаскивание ----------

    private void startCellDrag(View v, String key) {
        try {
            ClipData data = ClipData.newPlainText("phoneskins-item", key);
            View.DragShadowBuilder shadow = new View.DragShadowBuilder(v);
            v.startDragAndDrop(data, shadow, null, 0);
            if (trashView != null) trashView.setVisibility(View.VISIBLE);
        } catch (Exception e) {
            Toast.makeText(this, "Перетаскивание недоступно на этом устройстве", Toast.LENGTH_SHORT).show();
        }
    }

    private String draggedKey(DragEvent e) {
        try {
            ClipData data = e.getClipData();
            if (data == null || data.getItemCount() == 0) return null;
            CharSequence t = data.getItemAt(0).getText();
            return t == null ? null : t.toString();
        } catch (Exception ex) {
            return null;
        }
    }

    private final View.OnDragListener cellDragListener = new View.OnDragListener() {
        @Override
        public boolean onDrag(View v, DragEvent e) {
            String dragged = draggedKey(e);
            switch (e.getAction()) {
                case DragEvent.ACTION_DRAG_ENTERED:
                    v.setBackgroundColor(0x33FFFFFF);
                    break;
                case DragEvent.ACTION_DRAG_EXITED:
                    v.setBackground(null);
                    break;
                case DragEvent.ACTION_DROP:
                    v.setBackground(null);
                    String targetKey = String.valueOf(v.getTag());
                    if (dragged != null && !dragged.equals(targetKey)) {
                        handleDropOnCell(dragged, targetKey);
                    }
                    break;
                case DragEvent.ACTION_DRAG_ENDED:
                    v.setBackground(null);
                    if (trashView != null) trashView.setVisibility(View.GONE);
                    if (needsRebuildAfterDrag) {
                        needsRebuildAfterDrag = false;
                        store.saveLayout(layout);
                        rebuildAll();
                    }
                    break;
                default:
                    break;
            }
            return true;
        }
    };

    private final View.OnDragListener dockDragListener = new View.OnDragListener() {
        @Override
        public boolean onDrag(View v, DragEvent e) {
            String dragged = draggedKey(e);
            switch (e.getAction()) {
                case DragEvent.ACTION_DROP:
                    if (dragged != null && !layout.dock.contains(dragged)) {
                        if (layout.dock.size() >= 6) {
                            Toast.makeText(LauncherActivity.this, "Док полон (максимум 6 значков)", Toast.LENGTH_SHORT).show();
                        } else {
                            removeFromLists(dragged);
                            layout.dock.add(dragged);
                            needsRebuildAfterDrag = true;
                        }
                    }
                    break;
                case DragEvent.ACTION_DRAG_ENDED:
                    if (needsRebuildAfterDrag) {
                        needsRebuildAfterDrag = false;
                        store.saveLayout(layout);
                        rebuildAll();
                    }
                    break;
                default:
                    break;
            }
            return true;
        }
    };

    private final View.OnDragListener trashDragListener = new View.OnDragListener() {
        @Override
        public boolean onDrag(View v, DragEvent e) {
            String dragged = draggedKey(e);
            switch (e.getAction()) {
                case DragEvent.ACTION_DRAG_ENTERED:
                    v.setAlpha(1.3f);
                    break;
                case DragEvent.ACTION_DRAG_EXITED:
                    v.setAlpha(0.85f);
                    break;
                case DragEvent.ACTION_DROP:
                    if (dragged != null) {
                        removeEverywhere(dragged);
                        needsRebuildAfterDrag = true;
                    }
                    break;
                case DragEvent.ACTION_DRAG_ENDED:
                    v.setAlpha(1f);
                    if (trashView != null) trashView.setVisibility(View.GONE);
                    if (needsRebuildAfterDrag) {
                        needsRebuildAfterDrag = false;
                        store.saveLayout(layout);
                        rebuildAll();
                    }
                    break;
                default:
                    break;
            }
            return true;
        }
    };

    private void handleDropOnCell(String dragged, String target) {
        boolean draggedIsFolder = dragged.startsWith("folder:");
        boolean targetIsFolder = target.startsWith("folder:");
        if (!draggedIsFolder && targetIsFolder) {
            String fid = target.substring("folder:".length());
            moveAppToFolder(dragged, fid);
            needsRebuildAfterDrag = true;
            return;
        }
        if (!draggedIsFolder && !targetIsFolder && !byKey.containsKey(target)) {
            return;
        }
        if (!draggedIsFolder && !targetIsFolder) {
            // Бросок приложения на приложение — создать папку из двух.
            createFolderFromDrop(dragged, target);
            needsRebuildAfterDrag = true;
            return;
        }
        // Папка или прочие комбинации — свап в списках home/dock.
        swapItems(dragged, target);
        needsRebuildAfterDrag = true;
    }

    private List<String> listContaining(String item) {
        if (layout.home.contains(item)) return layout.home;
        if (layout.dock.contains(item)) return layout.dock;
        return null;
    }

    private void swapItems(String a, String b) {
        List<String> la = listContaining(a);
        List<String> lb = listContaining(b);
        if (la == null || lb == null) return;
        int ia = la.indexOf(a);
        int ib = lb.indexOf(b);
        la.set(ia, b);
        lb.set(ib, a);
    }

    private void removeFromLists(String item) {
        layout.home.remove(item);
        layout.dock.remove(item);
        for (ThemeStore.Folder f : layout.folders.values()) {
            f.apps.remove(item);
        }
    }

    private void moveAppToFolder(String appKey, String folderId) {
        ThemeStore.Folder f = layout.folders.get(folderId);
        if (f == null) return;
        removeFromLists(appKey);
        if (!f.apps.contains(appKey)) f.apps.add(appKey);
    }

    private void createFolderFromDrop(String draggedApp, String targetApp) {
        // Папка занимает место целевого приложения; брошенное добавляется следом.
        String fid = "f" + System.currentTimeMillis();
        ThemeStore.Folder f = new ThemeStore.Folder();
        f.id = fid;
        f.name = "Папка";
        f.apps.add(targetApp);
        f.apps.add(draggedApp);
        layout.folders.put(fid, f);
        String folderItem = "folder:" + fid;
        replaceInLists(targetApp, folderItem);
        removeFromListsExcept(draggedApp, null);
        // draggedApp мог быть до папки — убрать из home/dock (он теперь в папке).
        layout.home.remove(draggedApp);
        layout.dock.remove(draggedApp);
    }

    private void replaceInLists(String from, String to) {
        int ih = layout.home.indexOf(from);
        if (ih >= 0) layout.home.set(ih, to);
        int idc = layout.dock.indexOf(from);
        if (idc >= 0) layout.dock.set(idc, to);
    }

    private void removeFromListsExcept(String item, Object keep) {
        // no-op заглушка (удаление брошенного делается в createFolderFromDrop)
    }

    private void removeEverywhere(String item) {
        if (item.startsWith("folder:")) {
            String fid = item.substring("folder:".length());
            ThemeStore.Folder f = layout.folders.remove(fid);
            removeFromLists(item);
            if (f != null) {
                // Растворить папку: приложения — на её место в home.
                int insertAt = Math.max(0, Math.min(layout.home.size(), 0));
                layout.home.addAll(insertAt, f.apps);
            }
        } else {
            boolean wasVisible = layout.home.contains(item) || layout.dock.contains(item);
            removeFromLists(item);
            if (wasVisible) layout.hidden.add(item);
        }
        cleanupEmptyFolders();
    }

    private void cleanupEmptyFolders() {
        java.util.List<String> empty = new ArrayList<>();
        for (ThemeStore.Folder f : layout.folders.values()) {
            if (f.apps.isEmpty()) empty.add(f.id);
        }
        for (String fid : empty) {
            layout.folders.remove(fid);
            layout.home.remove("folder:" + fid);
            layout.dock.remove("folder:" + fid);
        }
    }

    // ---------- папки ----------

    private void openFolder(final String fid) {
        final ThemeStore.Folder folder = layout.folders.get(fid);
        if (folder == null) return;
        openFolderId = fid;
        folderOverlay.removeAllViews();
        int panelColor = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
        int inkColor = ThemeRenderer.parseColor(theme.ink, Color.BLACK);

        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setClickable(true);
        panel.setPadding(ThemeRenderer.dp(this, 18), ThemeRenderer.dp(this, 14),
                ThemeRenderer.dp(this, 18), ThemeRenderer.dp(this, 16));
        GradientDrawable panelBg = new GradientDrawable();
        panelBg.setShape(GradientDrawable.RECTANGLE);
        panelBg.setColor(panelColor);
        panelBg.setCornerRadius(ThemeRenderer.dp(this, Math.max(8, theme.radius)));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = new TextView(this);
        title.setText(folder.name);
        title.setTextSize(19);
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        title.setTextColor(inkColor);
        title.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        title.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) {
                renameFolder(folder);
                return true;
            }
        });
        header.addView(title);
        TextView close = new TextView(this);
        close.setText("✕");
        close.setTextSize(17);
        close.setTextColor(ThemeRenderer.parseColor(theme.accent, Color.BLUE));
        close.setPadding(ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 6),
                ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 6));
        close.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { closeFolderOverlay(); }
        });
        header.addView(close);
        panel.addView(header);

        View content = buildFolderContent(folder, panelColor, inkColor);
        LinearLayout.LayoutParams contentLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        contentLp.setMargins(0, ThemeRenderer.dp(this, 10), 0, 0);
        content.setLayoutParams(contentLp);
        panel.addView(content);
        panel.setBackground(panelBg);

        FrameLayout.LayoutParams panelLp;
        String style = theme.folderStyle == null ? "grid" : theme.folderStyle;
        if ("list".equals(style) || "drawer".equals(style)) {
            panelLp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            panelLp.setMargins(ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 34),
                    ThemeRenderer.dp(this, 10), ThemeRenderer.dp(this, 10));
            if ("drawer".equals(style)) {
                panelLp.setMargins(0, statusBarHeightPx(), 0, 0);
                panelBg.setCornerRadius(0);
            }
        } else if ("bubbles".equals(style)) {
            panelLp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            panelLp.gravity = Gravity.CENTER;
            panelBg.setColor(Color.TRANSPARENT);
            title.setTextColor(ThemeRenderer.parseColor(theme.label, Color.WHITE));
            close.setTextColor(ThemeRenderer.parseColor(theme.label, Color.WHITE));
        } else {
            panelLp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            panelLp.gravity = Gravity.CENTER;
            panelLp.setMargins(ThemeRenderer.dp(this, 22), 0, ThemeRenderer.dp(this, 22), 0);
        }
        panel.setLayoutParams(panelLp);
        folderOverlay.addView(panel);
        folderOverlay.setVisibility(View.VISIBLE);
        ThemeRenderer.animateOpen(panel, theme.windowAnim);
    }

    private View buildFolderContent(final ThemeStore.Folder folder, int panelColor, final int inkColor) {
        String style = theme.folderStyle == null ? "grid" : theme.folderStyle;
        if (folder.apps.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText("Папка пуста. Перетащите сюда приложение с рабочего экрана.");
            empty.setTextColor(inkColor);
            empty.setPadding(0, ThemeRenderer.dp(this, 12), 0, ThemeRenderer.dp(this, 12));
            return empty;
        }
        if ("stack".equals(style)) {
            HorizontalScrollView hsv = new HorizontalScrollView(this);
            hsv.setHorizontalScrollBarEnabled(false);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(ThemeRenderer.dp(this, 4), ThemeRenderer.dp(this, 10),
                    ThemeRenderer.dp(this, 4), ThemeRenderer.dp(this, 10));
            int i = 0;
            for (String appKey : folder.apps) {
                AppRepository.AppItem app = byKey.get(appKey);
                if (app == null) continue;
                LinearLayout card = new LinearLayout(this);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setGravity(Gravity.CENTER_HORIZONTAL);
                card.setPadding(ThemeRenderer.dp(this, 14), ThemeRenderer.dp(this, 18),
                        ThemeRenderer.dp(this, 14), ThemeRenderer.dp(this, 14));
                GradientDrawable cardBg = new GradientDrawable();
                cardBg.setShape(GradientDrawable.RECTANGLE);
                int accent = ThemeRenderer.parseColor(theme.accent, Color.BLUE);
                cardBg.setColor(Color.argb(38, Color.red(accent), Color.green(accent), Color.blue(accent)));
                cardBg.setCornerRadius(ThemeRenderer.dp(this, Math.max(8, theme.radius)));
                card.setBackground(cardBg);
                card.setRotation(i % 2 == 0 ? -2f : 2f);
                card.addView(makeFolderAppIcon(app, 58));
                TextView lbl = folderAppLabel(app, inkColor);
                card.addView(lbl);
                attachFolderAppHandlers(card, app, folder);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ThemeRenderer.dp(this, 108), ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.setMargins(ThemeRenderer.dp(this, 5), 0, ThemeRenderer.dp(this, 5), 0);
                card.setLayoutParams(lp);
                row.addView(card);
                i++;
            }
            hsv.addView(row);
            return hsv;
        }
        if ("list".equals(style) || "drawer".equals(style)) {
            LinearLayout list = new LinearLayout(this);
            list.setOrientation(LinearLayout.VERTICAL);
            for (String appKey : folder.apps) {
                AppRepository.AppItem app = byKey.get(appKey);
                if (app == null) continue;
                LinearLayout rowItem = makeFolderRow(app, inkColor, panelColor);
                attachFolderAppHandlers(rowItem, app, folder);
                list.addView(rowItem);
            }
            ScrollView sv = new ScrollView(this);
            sv.addView(list);
            return sv;
        }
        // grid / bubbles — таблица 3 колонки
        TableLayout table = new TableLayout(this);
        table.setStretchAllColumns(true);
        int cols = 3;
        TableRow row = null;
        int idx = 0;
        for (String appKey : folder.apps) {
            AppRepository.AppItem app = byKey.get(appKey);
            if (app == null) continue;
            if (idx % cols == 0) {
                row = new TableRow(this);
                table.addView(row);
            }
            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER_HORIZONTAL);
            cell.setPadding(ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 10),
                    ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 6));
            int iconDp = "bubbles".equals(theme.folderStyle) ? 66 : 56;
            cell.addView(makeFolderAppIcon(app, iconDp));
            TextView lbl = folderAppLabel(app, "bubbles".equals(theme.folderStyle)
                    ? ThemeRenderer.parseColor(theme.label, Color.WHITE) : inkColor);
            cell.addView(lbl);
            attachFolderAppHandlers(cell, app, folder);
            TableRow.LayoutParams lp = new TableRow.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            cell.setLayoutParams(lp);
            row.addView(cell);
            idx++;
        }
        if ("bubbles".equals(theme.folderStyle)) {
            ScrollView sv = new ScrollView(this);
            sv.addView(table);
            return sv;
        }
        return table;
    }

    private FrameLayout makeFolderAppIcon(AppRepository.AppItem app, int sizeDp) {
        int px = ThemeRenderer.dp(this, sizeDp);
        FrameLayout box = new FrameLayout(this);
        box.setBackground(ThemeRenderer.iconBackground(this, theme, px));
        ImageView iv = new ImageView(this);
        if (app.icon != null) iv.setImageBitmap(app.icon);
        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int pad = ThemeRenderer.dp(this, 8);
        iv.setPadding(pad, pad, pad, pad);
        ThemeRenderer.applyIconStyle(iv, theme);
        box.addView(iv, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        box.setLayoutParams(new LinearLayout.LayoutParams(px, px));
        return box;
    }

    private TextView folderAppLabel(AppRepository.AppItem app, int color) {
        TextView lbl = new TextView(this);
        lbl.setText(app.label);
        lbl.setTextSize(12);
        lbl.setTextColor(color);
        lbl.setSingleLine(true);
        lbl.setEllipsize(android.text.TextUtils.TruncateAt.END);
        lbl.setGravity(Gravity.CENTER);
        lbl.setPadding(0, ThemeRenderer.dp(this, 4), 0, 0);
        return lbl;
    }

    private LinearLayout makeFolderRow(final AppRepository.AppItem app, int inkColor, int panelColor) {
        LinearLayout rowItem = new LinearLayout(this);
        rowItem.setOrientation(LinearLayout.HORIZONTAL);
        rowItem.setGravity(Gravity.CENTER_VERTICAL);
        rowItem.setPadding(ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 9),
                ThemeRenderer.dp(this, 8), ThemeRenderer.dp(this, 9));
        rowItem.addView(makeFolderAppIcon(app, 44));
        TextView lbl = new TextView(this);
        lbl.setText(app.label);
        lbl.setTextSize(16);
        lbl.setTextColor(inkColor);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(ThemeRenderer.dp(this, 14), 0, 0, 0);
        lbl.setLayoutParams(lp);
        rowItem.addView(lbl);
        return rowItem;
    }

    private void attachFolderAppHandlers(View v, final AppRepository.AppItem app, final ThemeStore.Folder folder) {
        v.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View view) {
                closeFolderOverlay();
                launchApp(app);
            }
        });
        v.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View view) {
                PopupMenu menu = new PopupMenu(LauncherActivity.this, view);
                menu.getMenu().add(0, 1, 0, "Открыть");
                menu.getMenu().add(0, 2, 0, "Убрать из папки");
                menu.getMenu().add(0, 3, 0, "На главный экран");
                menu.setOnMenuItemClickListener(new PopupMenu.OnMenuItemClickListener() {
                    @Override public boolean onMenuItemClick(MenuItem item) {
                        if (item.getItemId() == 1) {
                            closeFolderOverlay();
                            launchApp(app);
                        } else if (item.getItemId() == 2) {
                            folder.apps.remove(app.key);
                            cleanupEmptyFolders();
                            store.saveLayout(layout);
                            if (layout.folders.containsKey(folder.id)) {
                                openFolder(folder.id);
                            } else {
                                closeFolderOverlay();
                                rebuildAll();
                            }
                        } else if (item.getItemId() == 3) {
                            folder.apps.remove(app.key);
                            cleanupEmptyFolders();
                            if (!layout.home.contains(app.key)) layout.home.add(app.key);
                            store.saveLayout(layout);
                            closeFolderOverlay();
                            rebuildAll();
                        }
                        return true;
                    }
                });
                menu.show();
                return true;
            }
        });
    }

    private void renameFolder(final ThemeStore.Folder folder) {
        final EditText input = new EditText(this);
        input.setText(folder.name);
        input.setSelection(folder.name.length());
        new AlertDialog.Builder(this)
                .setTitle("Название папки")
                .setView(input)
                .setPositiveButton("Сохранить", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        String name = input.getText().toString().trim();
                        if (!name.isEmpty()) folder.name = name;
                        store.saveLayout(layout);
                        closeFolderOverlay();
                        rebuildAll();
                    }
                })
                .setNegativeButton("Отмена", null)
                .show();
    }

    private void closeFolderOverlay() {
        if (folderOverlay != null) folderOverlay.setVisibility(View.GONE);
        openFolderId = null;
    }

    private void closeOverlays() {
        closeFolderOverlay();
        if (drawerOverlay != null) drawerOverlay.setVisibility(View.GONE);
    }

    // ---------- ящик приложений ----------

    private void openDrawer() {
        drawerOverlay.removeAllViews();
        int inkColor = ThemeRenderer.parseColor(theme.ink, Color.BLACK);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(ThemeRenderer.dp(this, 14), statusBarHeightPx() + ThemeRenderer.dp(this, 10),
                ThemeRenderer.dp(this, 14), ThemeRenderer.dp(this, 10));

        final EditText search = new EditText(this);
        search.setHint("Поиск приложения…");
        search.setSingleLine(true);
        search.setTextColor(inkColor);
        search.setHintTextColor(Color.argb(140, Color.red(inkColor), Color.green(inkColor), Color.blue(inkColor)));
        GradientDrawable searchBg = new GradientDrawable();
        searchBg.setShape(GradientDrawable.RECTANGLE);
        searchBg.setCornerRadius(ThemeRenderer.dp(this, 22));
        int accent = ThemeRenderer.parseColor(theme.accent, Color.BLUE);
        searchBg.setColor(Color.argb(45, Color.red(accent), Color.green(accent), Color.blue(accent)));
        search.setBackground(searchBg);
        search.setPadding(ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 10),
                ThemeRenderer.dp(this, 16), ThemeRenderer.dp(this, 10));
        box.addView(search);

        final LinearLayout listHolder = new LinearLayout(this);
        listHolder.setOrientation(LinearLayout.VERTICAL);
        ScrollView sv = new ScrollView(this);
        sv.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        sv.addView(listHolder);
        box.addView(sv);

        final int panelColor = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
        final Runnable rebuildList = new Runnable() {
            @Override public void run() {
                buildDrawerList(listHolder, search.getText().toString(), inkColor, panelColor);
            }
        };
        rebuildList.run();
        search.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { rebuildList.run(); }
            @Override public void afterTextChanged(android.text.Editable e) { }
        });

        drawerOverlay.addView(box, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        drawerOverlay.setVisibility(View.VISIBLE);
        ThemeRenderer.animateOpen(drawerOverlay, theme.windowAnim);
    }

    private void buildDrawerList(LinearLayout holder, String query, int inkColor, int panelColor) {
        holder.removeAllViews();
        String q = query == null ? "" : query.trim().toLowerCase(Locale.getDefault());
        List<AppRepository.AppItem> filtered = new ArrayList<>();
        for (AppRepository.AppItem a : apps) {
            if (q.isEmpty() || a.label.toLowerCase(Locale.getDefault()).contains(q)) {
                filtered.add(a);
            }
        }
        boolean asList = "list".equals(theme.folderStyle) || "drawer".equals(theme.folderStyle);
        if (asList) {
            for (final AppRepository.AppItem app : filtered) {
                LinearLayout rowItem = makeFolderRow(app, inkColor, panelColor);
                rowItem.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        drawerOverlay.setVisibility(View.GONE);
                        launchApp(app);
                    }
                });
                rowItem.setOnLongClickListener(new View.OnLongClickListener() {
                    @Override public boolean onLongClick(View v) {
                        showDrawerAppMenu(v, app);
                        return true;
                    }
                });
                holder.addView(rowItem);
            }
        } else {
            int cols = 4;
            TableLayout table = new TableLayout(this);
            table.setStretchAllColumns(true);
            TableRow row = null;
            int idx = 0;
            for (final AppRepository.AppItem app : filtered) {
                if (idx % cols == 0) {
                    row = new TableRow(this);
                    table.addView(row);
                }
                LinearLayout cell = new LinearLayout(this);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.setGravity(Gravity.CENTER_HORIZONTAL);
                cell.setPadding(ThemeRenderer.dp(this, 4), ThemeRenderer.dp(this, 10),
                        ThemeRenderer.dp(this, 4), ThemeRenderer.dp(this, 10));
                cell.addView(makeFolderAppIcon(app, 54));
                TextView lbl = folderAppLabel(app, inkColor);
                cell.addView(lbl);
                cell.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        drawerOverlay.setVisibility(View.GONE);
                        launchApp(app);
                    }
                });
                cell.setOnLongClickListener(new View.OnLongClickListener() {
                    @Override public boolean onLongClick(View v) {
                        showDrawerAppMenu(v, app);
                        return true;
                    }
                });
                TableRow.LayoutParams lp = new TableRow.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                cell.setLayoutParams(lp);
                row.addView(cell);
                idx++;
            }
            holder.addView(table);
        }
        if (filtered.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText("Ничего не нашлось");
            empty.setTextColor(inkColor);
            empty.setPadding(0, ThemeRenderer.dp(this, 24), 0, 0);
            empty.setGravity(Gravity.CENTER_HORIZONTAL);
            holder.addView(empty);
        }
    }

    private void showDrawerAppMenu(View anchor, final AppRepository.AppItem app) {
        final PopupMenu menu = new PopupMenu(this, anchor);
        boolean onHome = layout.home.contains(app.key);
        boolean inDock = layout.dock.contains(app.key);
        boolean inFolder = false;
        for (ThemeStore.Folder f : layout.folders.values()) {
            if (f.apps.contains(app.key)) inFolder = true;
        }
        if (!onHome) menu.getMenu().add(0, 1, 0, "На главный экран");
        if (!inDock) menu.getMenu().add(0, 2, 0, "В док");
        if (!inFolder) {
            menu.getMenu().add(0, 3, 0, "В новую папку");
            android.view.SubMenu foldersSub = menu.getMenu().addSubMenu(0, 4, 0, "В существующую папку…");
            for (final ThemeStore.Folder f : layout.folders.values()) {
                foldersSub.add(0, 100, 0, f.name).setOnMenuItemClickListener(new MenuItem.OnMenuItemClickListener() {
                    @Override public boolean onMenuItemClick(MenuItem item) {
                        moveAppToFolder(app.key, f.id);
                        layout.hidden.remove(app.key);
                        store.saveLayout(layout);
                        drawerOverlay.setVisibility(View.GONE);
                        rebuildAll();
                        Toast.makeText(LauncherActivity.this, "«" + app.label + "» теперь в папке «" + f.name + "»", Toast.LENGTH_SHORT).show();
                        return true;
                    }
                });
            }
        }
        if (onHome || inDock || inFolder) menu.getMenu().add(0, 5, 0, "Убрать с экрана");
        menu.setOnMenuItemClickListener(new PopupMenu.OnMenuItemClickListener() {
            @Override public boolean onMenuItemClick(MenuItem item) {
                switch (item.getItemId()) {
                    case 1:
                        removeFromLists(app.key);
                        layout.hidden.remove(app.key);
                        layout.home.add(app.key);
                        break;
                    case 2:
                        if (layout.dock.size() >= 6) {
                            Toast.makeText(LauncherActivity.this, "Док полон (максимум 6)", Toast.LENGTH_SHORT).show();
                            return true;
                        }
                        removeFromLists(app.key);
                        layout.hidden.remove(app.key);
                        layout.dock.add(app.key);
                        break;
                    case 3: {
                        removeFromLists(app.key);
                        layout.hidden.remove(app.key);
                        String fid = "f" + System.currentTimeMillis();
                        ThemeStore.Folder f = new ThemeStore.Folder();
                        f.id = fid;
                        f.name = "Папка";
                        f.apps.add(app.key);
                        layout.folders.put(fid, f);
                        layout.home.add("folder:" + fid);
                        break;
                    }
                    case 5:
                        removeEverywhere(app.key);
                        break;
                    default:
                        return false;
                }
                store.saveLayout(layout);
                drawerOverlay.setVisibility(View.GONE);
                rebuildAll();
                return true;
            }
        });
        menu.show();
    }

    // ---------- меню по пустому месту и моды ----------

    private void showHomeMenu(View anchor) {
        PopupMenu menu = new PopupMenu(this, anchor);
        menu.getMenu().add(0, 1, 0, "🎨 Моды внешности");
        menu.getMenu().add(0, 2, 0, "Все приложения");
        menu.getMenu().add(0, 3, 0, "Родной лаунчер телефона");
        menu.getMenu().add(0, 4, 0, "🔔 Шторка оболочки");
        menu.getMenu().add(0, 5, 0, "🕘 Недавние оболочки");
        menu.setOnMenuItemClickListener(new PopupMenu.OnMenuItemClickListener() {
            @Override public boolean onMenuItemClick(MenuItem item) {
                if (item.getItemId() == 1) {
                    openMods();
                } else if (item.getItemId() == 2) {
                    openDrawer();
                } else if (item.getItemId() == 3) {
                    openSystemLauncherSettings();
                } else if (item.getItemId() == 4) {
                    try { startActivity(new Intent(LauncherActivity.this, NotificationsActivity.class)); } catch (Exception ignored) { }
                } else if (item.getItemId() == 5) {
                    try { startActivity(new Intent(LauncherActivity.this, RecentsActivity.class)); } catch (Exception ignored) { }
                }
                return true;
            }
        });
        menu.show();
    }

    private void openMods() {
        Intent i = new Intent(this, ModsActivity.class);
        startActivity(i);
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
}
