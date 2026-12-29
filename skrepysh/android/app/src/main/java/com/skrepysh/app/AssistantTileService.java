package com.skrepysh.app;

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
 * Плитка «Скрепыш» в быстрой шторке: одно касание — включить помощника,
 * ещё одно — убрать. Добавить: шторка вниз → карандаш → перетащить плитку.
 */
public class AssistantTileService extends TileService {

    private SharedPreferences prefs() {
        return getSharedPreferences("skrepysh", Context.MODE_PRIVATE);
    }

    private void refreshTile() {
        Tile t = getQsTile();
        if (t == null) return;
        boolean running = prefs().getBoolean("running", false);
        boolean paused = prefs().getBoolean("paused", false);
        t.setState(running && !paused ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel("Скрепыш");
        if (Build.VERSION.SDK_INT >= 29) {
            t.setSubtitle(running ? (paused ? "спит (пауза)" : "помогает в углу") : "выключен");
        }
        t.updateTile();
    }

    @Override public void onTileAdded() { refreshTile(); }

    @Override public void onStartListening() { refreshTile(); }

    @Override public void onClick() {
        super.onClick();
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Сначала разреши Скрепышу всплывать поверх экрана в приложении",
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
            startService(new Intent(this, AssistantService.class).setAction(AssistantService.ACTION_STOP));
            Toast.makeText(this, "Скрепыш убран с экрана 📎💤", Toast.LENGTH_SHORT).show();
        } else {
            prefs().edit().putBoolean("paused", false).apply();
            Intent start = new Intent(this, AssistantService.class).setAction(AssistantService.ACTION_START);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(start);
            else startService(start);
            Toast.makeText(this, "Скрепыш включён и помогает 📎", Toast.LENGTH_SHORT).show();
        }
        refreshTile();
    }
}
