package com.games.phoneskins;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Настоящие приложения телефона: список, иконки, запуск. */
final class AppRepository {

    private AppRepository() {
    }

    static class AppItem {
        String key;          // "pkg/class"
        String label;
        String pkg;
        String cls;
        Bitmap icon;         // уменьшенная иконка

        Intent launchIntent() {
            Intent i = new Intent(Intent.ACTION_MAIN);
            i.addCategory(Intent.CATEGORY_LAUNCHER);
            i.setComponent(new ComponentName(pkg, cls));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            return i;
        }
    }

    static List<AppItem> loadLaunchable(Context ctx) {
        PackageManager pm = ctx.getPackageManager();
        Intent intent = new Intent(Intent.ACTION_MAIN);
        intent.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> resolved = pm.queryIntentActivities(intent, 0);
        Map<String, AppItem> byKey = new LinkedHashMap<>();
        for (ResolveInfo ri : resolved) {
            if (ri.activityInfo == null) continue;
            String pkg = ri.activityInfo.packageName;
            String cls = ri.activityInfo.name;
            String key = pkg + "/" + cls;
            if (byKey.containsKey(key)) continue;
            // Свой лаунчер не показываем на собственном рабочем экране.
            if (pkg.equals(ctx.getPackageName()) && cls.endsWith("LauncherActivity")) continue;
            AppItem item = new AppItem();
            item.key = key;
            item.pkg = pkg;
            item.cls = cls;
            item.label = ri.loadLabel(pm).toString();
            Drawable d = ri.loadIcon(pm);
            item.icon = drawableToBitmap(ctx, d, 144);
            byKey.put(key, item);
        }
        List<AppItem> out = new ArrayList<>(byKey.values());
        Collections.sort(out, new Comparator<AppItem>() {
            @Override
            public int compare(AppItem a, AppItem b) {
                return a.label.toLowerCase().compareTo(b.label.toLowerCase());
            }
        });
        return out;
    }

    static Bitmap drawableToBitmap(Context ctx, Drawable d, int sizePx) {
        if (d == null) return null;
        try {
            Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);
            d.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
            d.draw(canvas);
            return bmp;
        } catch (Exception e) {
            return null;
        }
    }
}
