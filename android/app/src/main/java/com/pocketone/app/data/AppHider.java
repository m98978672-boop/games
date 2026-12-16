package com.pocketone.app.data;

import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

/**
 * Спрятать иконки игр с рабочего стола.
 *
 * Обычное приложение не может убрать чужую иконку — это защита Android. Но если
 * Pocket One назначить владельцем устройства одной ADB-командой, система разрешает
 * скрывать приложения: иконка пропадает из лаунчера, а запуск делает наше приложение
 * (на время запуска иконка возвращается и снова прячется).
 */
public final class AppHider {

    private static final String PREFS = "pocket-one";
    private static final String KEY_HIDE = "hide_icons";

    private AppHider() {
    }

    private static DevicePolicyManager policy(Context context) {
        return (DevicePolicyManager) context.getSystemService(Context.DEVICE_POLICY_SERVICE);
    }

    private static ComponentName admin(Context context) {
        return new ComponentName(context, PocketAdmin.class);
    }

    /** Режим доступен только владельцу устройства. */
    public static boolean isDeviceOwner(Context context) {
        try {
            DevicePolicyManager manager = policy(context);
            return manager != null && manager.isDeviceOwnerApp(context.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean isEnabled(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_HIDE, false);
    }

    public static void setEnabled(Context context, boolean enabled) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_HIDE, enabled).apply();
    }

    public static boolean isHidden(Context context, String pkg) {
        if (pkg == null || !isDeviceOwner(context)) return false;
        try {
            return policy(context).isApplicationHidden(admin(context), pkg);
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean setHidden(Context context, String pkg, boolean hidden) {
        if (pkg == null || !isDeviceOwner(context)) return false;
        try {
            return policy(context).setApplicationHidden(admin(context), pkg, hidden);
        } catch (Exception e) {
            return false;
        }
    }

    /** Прячет все запомненные игры и эмуляторы. Возвращает, сколько удалось. */
    public static int hideAll(Context context) {
        if (!isDeviceOwner(context)) return 0;
        int count = 0;
        for (Installed.Item item : Installed.all(context)) {
            String real = Apps.findPackage(context, item.pkg, item.title);
            if (real != null && setHidden(context, real, true)) count++;
        }
        setEnabled(context, count > 0);
        return count;
    }

    /** Возвращает иконки на место. */
    public static int showAll(Context context) {
        int count = 0;
        for (Installed.Item item : Installed.all(context)) {
            String real = Apps.findPackage(context, item.pkg, item.title);
            if (real != null && setHidden(context, real, false)) count++;
        }
        setEnabled(context, false);
        return count;
    }

    /**
     * Запускает спрятанную игру: на время запуска показывает её системе,
     * через пару секунд снова прячет.
     */
    public static boolean launch(Context context, String pkg, String title) {
        boolean hidden = isHidden(context, pkg);
        if (hidden) setHidden(context, pkg, false);
        boolean opened = Apps.launch(context, pkg, title);
        if (hidden) {
            new Handler(Looper.getMainLooper()).postDelayed(
                    () -> setHidden(context, pkg, true), 2500);
        }
        return opened;
    }

    /** Удаление спрятанной игры: сначала возвращаем иконку, иначе система не даст диалог. */
    public static boolean uninstall(Context context, String pkg) {
        if (isHidden(context, pkg)) setHidden(context, pkg, false);
        return Apps.uninstall(context, pkg);
    }
}
