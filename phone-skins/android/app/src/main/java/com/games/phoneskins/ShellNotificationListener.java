package com.games.phoneskins;

import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

/**
 * Слушатель настоящих уведомлений телефона: наша шторка читает через него
 * живой список уведомлений (заголовок, текст, приложение, время) и может
 * открывать их и смахивать — как системная шторка, но в оформлении мода.
 */
public class ShellNotificationListener extends NotificationListenerService {

    private static volatile ShellNotificationListener instance;

    static ShellNotificationListener instance() {
        return instance;
    }

    static boolean isConnected() {
        return instance != null;
    }

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        instance = this;
    }

    @Override
    public void onListenerDisconnected() {
        if (instance == this) instance = null;
        super.onListenerDisconnected();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        // Живой список запрашиваем при открытии шторки — всегда актуальный.
    }

    @Override
    public void onNotificationRemoved(StatusBarNotification sbn) {
        // То же самое: актуальность решает запрос при открытии.
    }

    /** Активные уведомления по убыванию времени, без служебных самого приложения. */
    List<StatusBarNotification> activeList() {
        List<StatusBarNotification> out = new ArrayList<>();
        try {
            StatusBarNotification[] all = getActiveNotifications();
            if (all != null) {
                for (StatusBarNotification sbn : all) {
                    if (sbn == null) continue;
                    if (getPackageName().equals(sbn.getPackageName()) && sbn.getId() == 0) continue;
                    out.add(sbn);
                }
            }
        } catch (Exception ignored) {
        }
        out.sort(new Comparator<StatusBarNotification>() {
            @Override
            public int compare(StatusBarNotification a, StatusBarNotification b) {
                return Long.compare(b.getPostTime(), a.getPostTime());
            }
        });
        return out;
    }

    void cancelOne(String key) {
        try {
            cancelNotification(key);
        } catch (Exception ignored) {
        }
    }

    void cancelEverything() {
        try {
            cancelAllNotifications();
        } catch (Exception ignored) {
        }
    }
}
