package com.pocketone.app.data;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.widget.Toast;

import java.util.Locale;

/** Поиск установленного приложения по пакету или названию и его запуск. */
public final class Apps {

    /** Кэш списка установленных приложений: без него каждый поиск перебирал всё заново. */
    private static java.util.Map<String, String> cache;
    private static long cacheAt;

    private Apps() {
    }

    /** Сбросить кэш: после установки, удаления и при возврате в приложение. */
    public static synchronized void invalidateCache() {
        cache = null;
        cacheAt = 0L;
    }

    public static boolean isInstalled(Context context, String pkg) {
        try {
            context.getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Иногда пакет в ночных сборках отличается — ищем по названию. */
    public static String findPackage(Context context, String pkg, String title) {
        if (pkg != null && !pkg.isEmpty() && isInstalled(context, pkg)) return pkg;
        String needle = normalize(title);
        if (needle.isEmpty()) return null;
        java.util.Map<String, String> index = index(context);
        String direct = index.get(needle);
        if (direct != null) return direct;
        for (java.util.Map.Entry<String, String> entry : index.entrySet()) {
            String key = entry.getKey();
            if (key.length() < 5) continue;
            if (key.contains(needle) || (needle.length() >= 5 && needle.contains(key))) {
                return entry.getValue();
            }
        }
        return null;
    }

    /** Системный запрос на удаление приложения. */
    public static boolean uninstall(Context context, String pkg) {
        if (pkg == null || pkg.isEmpty()) return false;
        try {
            Intent intent = new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + pkg));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Все приложения с иконкой в меню: нормализованное название → пакет. */
    public static synchronized java.util.Map<String, String> index(Context context) {
        long now = android.os.SystemClock.uptimeMillis();
        if (cache != null && now - cacheAt < 5000L) return cache;
        java.util.Map<String, String> result = new java.util.HashMap<>();
        PackageManager manager = context.getPackageManager();
        try {
            for (ApplicationInfo info : manager.getInstalledApplications(0)) {
                CharSequence label = manager.getApplicationLabel(info);
                if (label == null) continue;
                String key = normalize(label.toString());
                if (!key.isEmpty()) result.put(key, info.packageName);
            }
        } catch (Exception ignored) {
            // без списка пакетов живём на проверке по имени пакета
        }
        cache = result;
        cacheAt = now;
        return result;
    }

    public static boolean launch(Context context, String pkg, String title) {
        String found = findPackage(context, pkg, title);
        if (found == null) return false;
        PackageManager manager = context.getPackageManager();
        Intent intent = manager.getLaunchIntentForPackage(found);
        if (intent == null) intent = firstLauncherIntent(context, found);
        if (intent == null) return false;
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            context.startActivity(intent);
            return true;
        } catch (Exception e) {
            Toast.makeText(context, "Не удалось открыть " + title, Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    /** У некоторых эмуляторов и портов нет «обычного» launch-intent — ищем активность вручную. */
    private static Intent firstLauncherIntent(Context context, String pkg) {
        try {
            Intent query = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            query.setPackage(pkg);
            java.util.List<android.content.pm.ResolveInfo> list =
                    context.getPackageManager().queryIntentActivities(query, 0);
            if (list == null || list.isEmpty()) {
                query = new Intent(Intent.ACTION_MAIN).addCategory("android.intent.category.LEANBACK_LAUNCHER");
                query.setPackage(pkg);
                list = context.getPackageManager().queryIntentActivities(query, 0);
            }
            if (list == null || list.isEmpty()) {
                Intent info = new Intent("android.intent.action.MAIN");
                info.setPackage(pkg);
                list = context.getPackageManager().queryIntentActivities(info, 0);
            }
            if (list == null || list.isEmpty()) return null;
            android.content.pm.ResolveInfo info = list.get(0);
            if (info.activityInfo == null) return null;
            Intent intent = new Intent(Intent.ACTION_MAIN);
            intent.setComponent(new android.content.ComponentName(info.activityInfo.packageName,
                    info.activityInfo.name));
            return intent;
        } catch (Exception e) {
            return null;
        }
    }

    private static String normalize(String value) {
        if (value == null) return "";
        String lower = value.toLowerCase(Locale.getDefault());
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < lower.length(); i++) {
            char c = lower.charAt(i);
            if (Character.isLetterOrDigit(c)) builder.append(c);
        }
        return builder.toString();
    }
}
