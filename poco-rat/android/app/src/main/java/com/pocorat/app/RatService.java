package com.pocorat.app;

import android.app.AppOpsManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Process;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;

import androidx.core.app.NotificationCompat;

/**
 * Служба крыски на Poco X6 5G (HyperOS).
 *
 * Крыска живёт в отдельном окне поверх всех приложений
 * (TYPE_APPLICATION_OVERLAY) и непрерывно висит в шторке уведомлений
 * как foreground-service. В уведомлении ТРИ кнопки:
 *   ⏸ Пауза/Играть · 🧀 Бросить сыр · ⏻ ВЫКЛЮЧИТЬ КРЫСКУ (красная)
 * Красная кнопка мгновенно снимает окно, гасит уведомление и останавливает
 * службу — крыска исчезает полностью, без «повисших» остатков.
 *
 * По умолчанию касания проходят СКВОЗЬ крыску (FLAG_NOT_TOUCHABLE):
 * она бегает по экрану, но нажимать на приложения под ней можно как обычно.
 * Это переключается на главном экране приложения.
 */
public class RatService extends Service {
    public static final String ACTION_START = "com.pocorat.app.START";
    public static final String ACTION_STOP = "com.pocorat.app.STOP";
    public static final String ACTION_PAUSE = "com.pocorat.app.PAUSE";
    public static final String ACTION_TOY = "com.pocorat.app.TOY";
    public static final String EXTRA_TOY = "toy";
    public static final String EXTRA_PAUSE = "paused";

    private static final String CHANNEL_ID = "rat_running";
    private static final int NOTIF_ID = 4201;

    private WindowManager wm;
    private RatView ratView;
    private final Handler handler = new Handler(Looper.getMainLooper());

    /** Раз в ~1.2 c: понимаем, где мы (рабочий стол?), и тихо проверяем автообновление. */
    private final Runnable homePoll = new Runnable() {
        @Override public void run() {
            try { pollHomeAndUpdates(); } catch (Exception ignored) { }
            handler.postDelayed(this, 1200);
        }
    };

    private SharedPreferences prefs() {
        return getSharedPreferences("rat", Context.MODE_PRIVATE);
    }

    public static boolean hasUsageAccess(Context c) {
        try {
            AppOpsManager ops = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
            if (ops == null) return false;
            int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(), c.getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    private static String foregroundPackage(Context c) {
        if (!hasUsageAccess(c)) return null;
        try {
            UsageStatsManager usm = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) return null;
            long now = System.currentTimeMillis();
            UsageEvents events = usm.queryEvents(now - 20000, now);
            if (events == null) return null;
            UsageEvents.Event e = new UsageEvents.Event();
            String fg = null;
            while (events.hasNextEvent()) {
                events.getNextEvent(e);
                if (e.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) {
                    fg = e.getPackageName();
                }
            }
            return fg;
        } catch (Exception ex) {
            return null;
        }
    }

    private static String defaultLauncherPackage(Context c) {
        try {
            Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
            ResolveInfo ri = c.getPackageManager().resolveActivity(home, 0);
            if (ri != null && ri.activityInfo != null) return ri.activityInfo.packageName;
        } catch (Exception ignored) { }
        return null;
    }

    private void pollHomeAndUpdates() {
        if (ratView != null) {
            boolean homeOnly = prefs().getBoolean("home_only", true);
            String fg = foregroundPackage(this);
            String launcher = defaultLauncherPackage(this);
            boolean onHome = fg == null || launcher == null
                    || launcher.equals(fg) || getPackageName().equals(fg);
            ratView.setOnHomeScreen(onHome);
            // Режим «только на рабочем столе»: в чужих приложениях крыски просто нет.
            boolean show = !homeOnly || !hasUsageAccess(this) || onHome;
            ratView.setVisibility(show ? View.VISIBLE : View.INVISIBLE);
        }
        // Автономное автообновление: внутри троттлинг раз в 6 часов, сеть — только GitHub.
        Updater.checkAsync(this, false, null);
    }

    private PendingIntent pi(String action, int code, Intent extra) {
        Intent i = new Intent(this, RatService.class).setAction(action);
        if (extra != null) i.putExtras(extra);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getService(this, code, i, flags);
    }

    private Notification buildNotification(boolean paused) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "Крыска бегает", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Крыска Пискля бегает поверх приложений. "
                    + "Здесь её можно выключить одной кнопкой.");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent content = PendingIntent.getActivity(this, 99, open, flags);

        Intent pauseExtra = new Intent().putExtra(EXTRA_PAUSE, paused);
        Intent cheeseExtra = new Intent().putExtra(EXTRA_TOY, RatView.TOY_CHEESE);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_rat_notification)
                .setContentTitle(paused ? "🐀 Крыска спит" : "🐀 Крыска бегает по телефону")
                .setContentText(paused
                        ? "Нажми ▶ Играть — и она побежит снова. Или ⏻ — и её нет."
                        : "Играет с сыром, клубком и иконками. Надоелa — жми красную кнопку.")
                .setStyle(new NotificationCompat.BigTextStyle().bigText(
                        "Крыска бегает поверх любого приложения и не мешает нажимать кнопки "
                                + "(касания проходят сквозь неё).\n"
                                + "⏻ «Выключить крыску» — мгновенно убрать её с экрана и из шторки."))
                .setContentIntent(content)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(false)
                .addAction(android.R.drawable.ic_media_pause,
                        paused ? "▶ Играть" : "⏸ Пауза", pi(ACTION_PAUSE, 1, pauseExtra))
                .addAction(android.R.drawable.ic_menu_call, "🧀 Сыр", pi(ACTION_TOY, 2, cheeseExtra))
                .addAction(android.R.drawable.ic_lock_power_off, "⏻ Выключить крыску", pi(ACTION_STOP, 3, null))
                .build();
    }

    private void showNotification(boolean paused) {
        Notification n = buildNotification(paused);
        if (Build.VERSION.SDK_INT >= 34) {
            // Android 14+ требует явный тип foreground-сервиса
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private void addRatWindow() {
        if (ratView != null) return;
        wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        ratView = new RatView(this);
        ratView.reloadPrefs();
        boolean passTouch = prefs().getBoolean("pass_touch", true);
        int type;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            type = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
        } else {
            type = WindowManager.LayoutParams.TYPE_PHONE;
        }
        int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        if (passTouch) flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                type, flags, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        try {
            wm.addView(ratView, lp);
        } catch (Exception e) {
            ratView = null;
        }
    }

    private void removeRatWindow() {
        if (ratView != null && wm != null) {
            try { wm.removeView(ratView); } catch (Exception ignored) { }
        }
        ratView = null;
    }

    /** полное выключение: окно долой, уведомление долой, служба стоп */
    private void shutdown() {
        removeRatWindow();
        prefs().edit().putBoolean("running", false).putBoolean("paused", false).apply();
        try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (Exception ignored) { }
        stopSelf();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            shutdown();
            return START_NOT_STICKY;
        }
        addRatWindow();
        if (ratView != null) ratView.reloadPrefs();
        boolean paused = prefs().getBoolean("paused", false);
        if (ACTION_PAUSE.equals(action)) {
            // Кнопка в уведомлении присылает состояние ДО нажатия → инвертируем.
            // Кнопка на главном экране extra не шлёт → инвертируем текущее из prefs.
            if (intent != null && intent.hasExtra(EXTRA_PAUSE)) {
                paused = !intent.getBooleanExtra(EXTRA_PAUSE, false);
            } else {
                paused = !paused;
            }
            prefs().edit().putBoolean("paused", paused).apply();
            if (ratView != null) ratView.setPaused(paused);
        }
        if (ACTION_TOY.equals(action) && ratView != null) {
            int toy = intent.getIntExtra(EXTRA_TOY, RatView.TOY_CHEESE);
            if (paused) {
                paused = false;
                prefs().edit().putBoolean("paused", false).apply();
                ratView.setPaused(false);
            }
            ratView.throwToy(toy);
        }
        if (ratView != null && ACTION_START.equals(action)) ratView.setPaused(paused);
        prefs().edit().putBoolean("running", true).apply();
        showNotification(paused);
        return START_STICKY;
    }

    @Override public void onCreate() {
        super.onCreate();
        addRatWindow();
        showNotification(prefs().getBoolean("paused", false));
        handler.removeCallbacks(homePoll);
        handler.post(homePoll);
        Updater.checkAsync(this, false, null);
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(homePoll);
        removeRatWindow();
        prefs().edit().putBoolean("running", false).apply();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
