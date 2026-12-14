package com.games.phoneskins;

import android.app.ActivityManager;
import android.app.role.RoleManager;
import android.app.WallpaperManager;
import android.app.usage.UsageStatsManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.provider.Settings;

/**
 * Утилиты настоящей оболочки телефона поверх лаунчера:
 * системные обои (дом + экран блокировки), показ нашего экрана блокировки,
 * проверка выданных доступов и ADB-команда глубокой смены оболочки
 * системными средствами (shell-privilege через компьютер один раз).
 */
final class Shells {

    private Shells() {
    }

    // ---------- системные обои ----------

    /** Ставит обои темы как системные туда, куда мод велит (home/lock/both). */
    static boolean applySystemWallpaper(Context ctx, Theme theme) {
        try {
            Theme t = theme != null ? theme : new ThemeStore(ctx).loadCurrent();
            int w = ctx.getResources().getDisplayMetrics().widthPixels;
            int h = ctx.getResources().getDisplayMetrics().heightPixels;
            if (w <= 0) w = 1080;
            if (h <= 0) h = 1920;
            Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);
            Drawable d = ThemeRenderer.wallpaperDrawable(ctx, t);
            d.setBounds(0, 0, w, h);
            d.draw(canvas);
            int which;
            if ("home".equals(t.wallpaperTarget)) {
                which = WallpaperManager.FLAG_SYSTEM;
            } else if ("lock".equals(t.wallpaperTarget)) {
                which = WallpaperManager.FLAG_LOCK;
            } else {
                which = WallpaperManager.FLAG_SYSTEM | WallpaperManager.FLAG_LOCK;
            }
            WallpaperManager wm = WallpaperManager.getInstance(ctx.getApplicationContext());
            wm.setBitmap(bmp, null, true, which);
            bmp.recycle();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Открыть системный выбор живых обоев сразу на нашей живой оболочке. */
    static boolean openLiveWallpaper(Context ctx) {
        try {
            ComponentName cn = new ComponentName(ctx, ShellWallpaperService.class);
            Intent i = new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER);
            i.putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT, cn);
            ctx.startActivity(i);
            return true;
        } catch (Exception e) {
            try {
                ctx.startActivity(new Intent(Intent.ACTION_SET_WALLPAPER));
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    // ---------- наш экран блокировки ----------

    /** Сервис-фолбэк: слушает включение экрана, когда спец. возможности выключены. */
    static void startShellService(Context ctx) {
        try {
            Intent i = new Intent(ctx, ShellService.class);
            ctx.startService(i);
        } catch (Exception ignored) {
            // Фоновый старт запрещён — сервис поднимет спец. доступ или ручной вход.
        }
    }

    static void maybeShowLock(Context ctx) {
        try {
            Theme t = new ThemeStore(ctx).loadCurrent();
            if (!t.shellLock) return;
            Intent i = new Intent(ctx, LockActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            ctx.startActivity(i);
        } catch (Exception ignored) {
        }
    }

    // ---------- проверки доступов оболочки ----------

    static boolean isHomeDefault(Context ctx) {
        try {
            Intent i = new Intent(Intent.ACTION_MAIN);
            i.addCategory(Intent.CATEGORY_HOME);
            android.content.pm.ResolveInfo info = ctx.getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
            return info != null && info.activityInfo != null && ctx.getPackageName().equals(info.activityInfo.packageName);
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isCurrentIme(Context ctx) {
        try {
            String cur = Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
            return cur != null && cur.startsWith(ctx.getPackageName() + "/");
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isAccessibilityOn(Context ctx) {
        try {
            ComponentName cn = new ComponentName(ctx, ShellAccessibilityService.class);
            String flat = cn.flattenToString();
            String enabled = Settings.Secure.getString(
                    ctx.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            return enabled != null && enabled.contains(flat);
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isNotificationListenerOn(Context ctx) {
        try {
            ComponentName cn = new ComponentName(ctx, ShellNotificationListener.class);
            String flat = cn.flattenToString();
            String enabled = Settings.Secure.getString(
                    ctx.getContentResolver(), "enabled_notification_listeners");
            return enabled != null && enabled.contains(flat);
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isUsageAllowed(Context ctx) {
        try {
            android.app.AppOpsManager ops = (android.app.AppOpsManager)
                    ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (ops == null) return false;
            int mode = ops.checkOpNoThrow(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(), ctx.getPackageName());
            return mode == android.app.AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isAssistantHeld(Context ctx) {
        if (Build.VERSION.SDK_INT < 29) return false;
        try {
            RoleManager rm = ctx.getSystemService(RoleManager.class);
            return rm != null && rm.isRoleAvailable(RoleManager.ROLE_ASSISTANT)
                    && rm.isRoleHeld(RoleManager.ROLE_ASSISTANT);
        } catch (Exception e) {
            return false;
        }
    }

    /** Человекочитаемый статус частей оболочки для экрана модов. */
    static String status(Context ctx, Theme theme) {
        StringBuilder sb = new StringBuilder("Состояние оболочки на этом телефоне:\n");
        sb.append(isHomeDefault(ctx) ? "✅ " : "⬜ ").append("Домашний экран — Phone Skins");
        sb.append(theme.shellLock ? "" : " (в моде оболочка блокировки выключена)");
        sb.append("\n");
        sb.append(isAccessibilityOn(ctx) ? "✅ " : "⬜ ")
                .append("Ядро оболочки (спец. возможности): кнопка недавних и включение экрана");
        if (!theme.shellLock) sb.append(" — в моде блокировка выключена");
        sb.append("\n");
        sb.append(isNotificationListenerOn(ctx) ? "✅ " : "⬜ ")
                .append("Шторка с настоящими уведомлениями");
        if (!theme.shellShade) sb.append(" — в моде выключена");
        sb.append("\n");
        sb.append(isUsageAllowed(ctx) ? "✅ " : "⬜ ")
                .append("Недавние приложения нашей оболочки");
        if (!theme.shellRecents) sb.append(" — в моде выключены");
        sb.append("\n");
        sb.append(isCurrentIme(ctx) ? "✅ " : "⬜ ")
                .append("Клавиатура нашей оболочки включена сейчас");
        if (!theme.shellKeyboard) sb.append(" — в моде выключена");
        sb.append("\n");
        sb.append(isAssistantHeld(ctx) ? "✅ " : "⬜ ")
                .append("Наш ассистент по кнопке/жесту ассистента");
        if (!theme.shellAssistant) sb.append(" — в моде выключен");
        sb.append("\n");
        return sb.toString().trim();
    }

    // ---------- ADB: глубокая смена оболочки одним скриптом с компьютера ----------

    /** Масштаб системной анимации под windowAnim мода (settings global *_anim_scale). */
    static String animScaleFor(String windowAnim) {
        if (windowAnim == null) return "1.0";
        switch (windowAnim) {
            case "slide": return "1.5";
            case "fade": return "2.0";
            case "bounce": return "0.7";
            case "flip": return "1.5";
            case "pop":
            default: return "1.0";
        }
    }

    /**
     * Команды для компьютера (один раз по USB/ADB): ставят оболочку системными
     * средствами так, как приложению без привилегий нельзя: домашний экран,
     * масштабы системных анимаций окон, клавиатуру по умолчанию, роль ассистента,
     * слушатель уведомлений и ядро оболочки в спец. возможностях.
     * ВНИМАНИЕ: две последние команды перезаписывают списки — в диалоге это честно
     * подписано; старые значения видны в настройках до применения.
     */
    static String adbCommand(Context ctx, Theme theme) {
        Theme t = theme != null ? theme : new ThemeStore(ctx).loadCurrent();
        String scale = animScaleFor(t.windowAnim);
        StringBuilder sb = new StringBuilder();
        sb.append("# Phone Skins: глубокая смена оболочки — выполните с компьютера по ADB\n");
        sb.append("# Телефон подключён, отладка по USB включена. Одна команда на строку:\n\n");
        sb.append("adb shell cmd package set-home-activity com.games.phoneskins/.LauncherActivity\n");
        sb.append("adb shell settings put global window_animation_scale ").append(scale).append("\n");
        sb.append("adb shell settings put global transition_animation_scale ").append(scale).append("\n");
        sb.append("adb shell settings put global animator_duration_scale ").append(scale).append("\n");
        if (t.shellKeyboard) {
            sb.append("adb shell ime enable com.games.phoneskins/.ShellIme\n");
            sb.append("adb shell ime set com.games.phoneskins/.ShellIme\n");
        }
        if (t.shellAssistant && Build.VERSION.SDK_INT >= 29) {
            sb.append("adb shell cmd role add-role-holder android.app.role.ASSISTANT com.games.phoneskins 0\n");
        }
        if (t.shellShade) {
            sb.append("# ОСТОРОЖНО: перезапишет список слушателей уведомлений тем, что был в настройках:\n");
            sb.append("adb shell settings put secure enabled_notification_listeners com.games.phoneskins/com.games.phoneskins.ShellNotificationListener\n");
        }
        if (t.shellLock || t.shellRecents) {
            sb.append("# ОСТОРОЖНО: перезапишет список служб спец. возможностей:\n");
            sb.append("adb shell settings put secure enabled_accessibility_services com.games.phoneskins/.ShellAccessibilityService\n");
            sb.append("adb shell settings put secure accessibility_enabled 1\n");
        }
        sb.append("\n# Откат оболочки родного телефона (если передумаете):\n");
        sb.append("# adb shell cmd package set-home-activity <пакет вашего родного лаунчера>\n");
        sb.append("# adb shell settings put global window_animation_scale 1.0\n");
        sb.append("# adb shell settings put global transition_animation_scale 1.0\n");
        sb.append("# adb shell settings put global animator_duration_scale 1.0\n");
        return sb.toString();
    }
}
