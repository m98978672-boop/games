package com.games.phoneskins;

import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Плитка быстрой шторки в системной шторке телефона: добавил плитку
 * «Шторка Phone Skins» — одно нажатие открывает нашу шторку уведомлений
 * прямо поверх любого приложения.
 */
public class ShellTileService extends TileService {

    @Override
    public void onTileAdded() {
        super.onTileAdded();
        refreshTile();
    }

    @Override
    public void onStartListening() {
        super.onStartListening();
        refreshTile();
    }

    private void refreshTile() {
        try {
            Tile tile = getQsTile();
            if (tile == null) return;
            tile.setLabel("Шторка Phone Skins");
            tile.setIcon(Icon.createWithResource(this, R.drawable.ps_tile));
            tile.setState(Tile.STATE_ACTIVE);
            tile.updateTile();
        } catch (Exception ignored) {
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onClick() {
        super.onClick();
        Intent i = new Intent(this, NotificationsActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                PendingIntent pi = PendingIntent.getActivity(this, 7, i,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                startActivityAndCollapse(pi);
            } else {
                startActivityAndCollapse(i);
            }
        } catch (Exception ignored) {
            try {
                startActivity(i);
            } catch (Exception ignored2) {
            }
        }
    }
}
