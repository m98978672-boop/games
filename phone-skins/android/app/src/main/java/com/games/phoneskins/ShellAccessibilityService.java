package com.games.phoneskins;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

/**
 * Ядро оболочки: системная служба, которая остаётся связанной, пока пользователь
 * включил её в спец. возможностях. Перехватывает кнопку недавних (APP_SWITCH) —
 * открывается наш экран недавних; на включение экрана показывает наш экран
 * блокировки, если мод его включает. Содержимое окон не читает.
 */
public class ShellAccessibilityService extends AccessibilityService {

    static volatile String lastForegroundPackage = "";

    private BroadcastReceiver screenReceiver;
    private boolean receiverRegistered = false;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        if (!receiverRegistered) {
            screenReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (Intent.ACTION_SCREEN_ON.equals(intent.getAction())) {
                        Shells.maybeShowLock(ShellAccessibilityService.this);
                    }
                }
            };
            registerReceiver(screenReceiver, new IntentFilter(Intent.ACTION_SCREEN_ON));
            receiverRegistered = true;
        }
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event != null && event.getPackageName() != null) {
            lastForegroundPackage = String.valueOf(event.getPackageName());
        }
    }

    @Override
    public void onInterrupt() {
        // Глубокая оболочка не прерывает пользователя.
    }

    @Override
    protected boolean onKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            if (event.getKeyCode() == KeyEvent.KEYCODE_APP_SWITCH) {
                launch(RecentsActivity.class);
                return true;
            }
            if (event.getKeyCode() == KeyEvent.KEYCODE_ASSIST) {
                launch(NotificationsActivity.class);
                return true;
            }
        }
        return super.onKeyEvent(event);
    }

    private void launch(Class<?> cls) {
        try {
            Intent i = new Intent(this, cls);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(i);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        if (receiverRegistered && screenReceiver != null) {
            try {
                unregisterReceiver(screenReceiver);
            } catch (Exception ignored) {
            }
            receiverRegistered = false;
        }
        super.onDestroy();
    }
}
