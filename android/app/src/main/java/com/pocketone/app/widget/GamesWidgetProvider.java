package com.pocketone.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.widget.RemoteViews;

import com.pocketone.app.MainActivity;
import com.pocketone.app.R;
import com.pocketone.app.data.AppHider;
import com.pocketone.app.data.Apps;
import com.pocketone.app.data.Installed;

import java.util.ArrayList;
import java.util.List;

/**
 * Виджет «Мои игры» — своя папка с играми прямо на рабочем столе.
 *
 * Android не даёт приложению самому создать папку в лаунчере, зато даёт виджет:
 * пользователь ставит его на стол (одним подтверждением), и внутри виджета —
 * только купленные/скачанные игры. Тап по строке запускает игру, тап по
 * заголовку открывает раздел «Скачанное».
 */
public class GamesWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_LAUNCH = "com.pocketone.app.WIDGET_LAUNCH";
    public static final String ACTION_OPEN_APP = "com.pocketone.app.WIDGET_OPEN";
    public static final String EXTRA_PKG = "pkg";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SCREEN = "screen";

    private static final int ROWS = 5;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        if (manager == null || ids == null) return;
        for (int id : ids) manager.updateAppWidget(id, build(context));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ACTION_LAUNCH.equals(action)) {
            String pkg = intent.getStringExtra(EXTRA_PKG);
            String title = intent.getStringExtra(EXTRA_TITLE);
            if (pkg != null && AppHider.launch(context, pkg, title)) return;
            if (pkg != null) Installed.forget(context, pkg);
            openApp(context);
            return;
        }
        if (ACTION_OPEN_APP.equals(action)) {
            openApp(context);
            return;
        }
        super.onReceive(context, intent);
    }

    /** Перерисовать все виджеты: после установки, удаления и синхронизации. */
    public static void refresh(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            if (manager == null) return;
            int[] ids = manager.getAppWidgetIds(
                    new ComponentName(context, GamesWidgetProvider.class));
            if (ids == null || ids.length == 0) return;
            RemoteViews views = build(context);
            for (int id : ids) manager.updateAppWidget(id, views);
        } catch (Exception ignored) {
            // виджетов нет — и не надо
        }
    }

    private static RemoteViews build(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_games);

        List<String> packages = new ArrayList<>();
        List<String> titles = new ArrayList<>();
        for (Installed.Item item : Installed.all(context)) {
            String real = Apps.findPackage(context, item.pkg, item.title);
            if (real == null) continue;
            boolean duplicate = false;
            for (String known : packages) {
                if (known.equals(real)) duplicate = true;
            }
            if (duplicate) continue;
            packages.add(real);
            titles.add(item.title);
            if (packages.size() >= ROWS) break;
        }

        views.setTextViewText(R.id.widget_title,
                packages.isEmpty() ? context.getString(R.string.widget_games_title)
                        : "МОИ ИГРЫ · " + packages.size());
        views.setOnClickPendingIntent(R.id.widget_title, openAppIntent(context));

        int[] rows = {R.id.row0, R.id.row1, R.id.row2, R.id.row3, R.id.row4};
        int[] icons = {R.id.icon0, R.id.icon1, R.id.icon2, R.id.icon3, R.id.icon4};
        int[] names = {R.id.name0, R.id.name1, R.id.name2, R.id.name3, R.id.name4};

        for (int i = 0; i < rows.length; i++) {
            if (i < packages.size()) {
                String pkg = packages.get(i);
                String title = titles.get(i);
                views.setViewVisibility(rows[i], View.VISIBLE);
                views.setTextViewText(names[i], cut(title));
                Bitmap bitmap = icon(context, pkg);
                if (bitmap != null) views.setImageViewBitmap(icons[i], bitmap);
                views.setOnClickPendingIntent(rows[i], launchIntent(context, pkg, title));
            } else {
                views.setViewVisibility(rows[i], View.GONE);
            }
        }

        if (packages.isEmpty()) {
            views.setViewVisibility(R.id.row0, View.VISIBLE);
            views.setTextViewText(R.id.name0, "Пока нет игр — откройте каталог");
            Bitmap bitmap = icon(context, context.getPackageName());
            if (bitmap != null) views.setImageViewBitmap(R.id.icon0, bitmap);
            views.setOnClickPendingIntent(R.id.row0, openAppIntent(context));
        }

        return views;
    }

    private static String cut(String value) {
        if (value == null) return "";
        return value.length() <= 22 ? value : value.substring(0, 21) + "…";
    }

    private static Bitmap icon(Context context, String pkg) {
        try {
            Drawable drawable = context.getPackageManager().getApplicationIcon(pkg);
            int size = Math.max(48, (int) (30 * context.getResources().getDisplayMetrics().density));
            Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            drawable.setBounds(0, 0, size, size);
            drawable.draw(canvas);
            return bitmap;
        } catch (Exception e) {
            return null;
        }
    }

    private static PendingIntent launchIntent(Context context, String pkg, String title) {
        Intent intent = new Intent(context, GamesWidgetProvider.class)
                .setAction(ACTION_LAUNCH)
                .putExtra(EXTRA_PKG, pkg)
                .putExtra(EXTRA_TITLE, title);
        return PendingIntent.getBroadcast(context, pkg.hashCode(), intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openAppIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class)
                .setAction(ACTION_OPEN_APP)
                .putExtra(EXTRA_SCREEN, "downloads")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, 4242, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void openApp(Context context) {
        try {
            context.startActivity(new Intent(context, MainActivity.class)
                    .setAction(ACTION_OPEN_APP)
                    .putExtra(EXTRA_SCREEN, "downloads")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
            // не смогли — ничего страшного
        }
    }
}
