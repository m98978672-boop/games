package com.pocorat.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;

/**
 * Автономность после перезагрузки телефона: если крыска была запущена
 * (pref running=true) и пользователь не выключал автозапуск, сама
 * поднимает службу снова — крыска опять на рабочем столе без открывания приложения.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        SharedPreferences p = ctx.getSharedPreferences("rat", Context.MODE_PRIVATE);
        if (!p.getBoolean("running", false)) return;
        if (!p.getBoolean("autostart", true)) return;
        if (!Settings.canDrawOverlays(ctx)) return;
        try {
            Intent start = new Intent(ctx, RatService.class).setAction(RatService.ACTION_START);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(start);
            else ctx.startService(start);
        } catch (Exception ignored) {
            // Android 12+ может запретить FGS из фона — тогда крыску поднимет плитка/уведомление.
        }
    }
}
