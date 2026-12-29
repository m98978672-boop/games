package com.pocorat.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import android.widget.Toast;

/**
 * Быстрая плитка «Крыска на рабочем столе» в шторке HyperOS:
 * одно касание — пустить крыску на главный экран, ещё одно — убрать.
 * Добавить: шторка вниз → карандаш → перетащить плитку «Крыска».
 */
public class RatTileService extends TileService {

    private SharedPreferences prefs() {
        return getSharedPreferences("rat", Context.MODE_PRIVATE);
    }

    private void refreshTile() {
        Tile t = getQsTile();
        if (t == null) return;
        boolean running = prefs().getBoolean("running", false);
        boolean paused = prefs().getBoolean("paused", false);
        t.setState(running && !paused ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel("Крыска на рабочем столе");
        if (Build.VERSION.SDK_INT >= 29) {
            t.setSubtitle(running ? (paused ? "спит (пауза)" : "бегает по экрану") : "выключена");
        }
        t.updateTile();
    }

    @Override public void onTileAdded() { refreshTile(); }

    @Override public void onStartListening() { refreshTile(); }

    @Override public void onClick() {
        super.onClick();
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Сначала разреши Пискле показ поверх рабочего стола в приложении",
                    Toast.LENGTH_LONG).show();
            Intent open = new Intent(this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (Build.VERSION.SDK_INT >= 34) {
                PendingIntent pi = PendingIntent.getActivity(this, 7, open,
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                startActivityAndCollapse(pi);
            } else {
                startActivityAndCollapse(open);
            }
            return;
        }
        boolean running = prefs().getBoolean("running", false);
        if (running) {
            Intent stop = new Intent(this, RatService.class).setAction(RatService.ACTION_STOP);
            startService(stop);
            Toast.makeText(this, "Крыска убрана с рабочего стола 🐀💤", Toast.LENGTH_SHORT).show();
        } else {
            prefs().edit().putBoolean("paused", false).apply();
            Intent start = new Intent(this, RatService.class).setAction(RatService.ACTION_START);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(start);
            else startService(start);
            Toast.makeText(this, "Крыска на рабочем столе! 🐀", Toast.LENGTH_SHORT).show();
        }
        refreshTile();
    }
}
