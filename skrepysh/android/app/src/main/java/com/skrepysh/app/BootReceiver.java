package com.skrepysh.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;

/**
 * Автономность после перезагрузки телефона: если Скрепыш был запущен
 * (pref running=true) и пользователь не выключал автозапуск, сама
 * поднимает службу снова — Скрепыш опять в углу экрана без открывания приложения.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        SharedPreferences p = ctx.getSharedPreferences("skrepysh", Context.MODE_PRIVATE);
        if (!p.getBoolean("running", false)) return;
        if (!p.getBoolean("autostart", true)) return;
        if (!Settings.canDrawOverlays(ctx)) return;
        try {
            Intent start = new Intent(ctx, AssistantService.class).setAction(AssistantService.ACTION_START);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(start);
            else ctx.startService(start);
        } catch (Exception ignored) {
            // Android 12+ может запретить FGS из фона — тогда Скрепыша поднимет плитка/уведомление.
        }
    }
}
