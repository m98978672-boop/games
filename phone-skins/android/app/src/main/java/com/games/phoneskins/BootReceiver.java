package com.games.phoneskins;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * После перезагрузки телефона заново ставит системные обои активного мода
 * (дом + экран блокировки) и поднимает сервис-фолбэк оболочки.
 * Связанные системой службы (спец. возможности, уведомления, клавиатура,
 * живые обои) переживают перезагрузку сами.
 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(final Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Theme t = new ThemeStore(context).loadCurrent();
                    Shells.applySystemWallpaper(context, t);
                } catch (Exception ignored) {
                }
            }
        }).start();
        Shells.startShellService(context);
    }
}
