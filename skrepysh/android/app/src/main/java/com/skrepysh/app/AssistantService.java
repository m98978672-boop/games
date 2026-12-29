package com.skrepysh.app;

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
import android.content.pm.ApplicationInfo;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.view.Gravity;
import android.view.WindowManager;

import androidx.core.app.NotificationCompat;

/**
 * Служба Скрепыша: маленькое окно-помощник в правом нижнем углу поверх всего
 * (TYPE_APPLICATION_OVERLAY, касания пропускает всегда) + foreground-уведомление:
 *   💡 Совет · ⏸ Пауза/▶ Дальше · ⏻ Выключить Скрепыша (красная, мгновенно)
 * Раз в ~1,2 секунды служба смотрит, что открыто (UsageStats), и мозг
 * AssistantBrain сам решает, дать подсказку или помолчать. Там же автономно
 * проверяется автообновление с GitHub (раз в 6 часов внутри Updater).
 */
public class AssistantService extends Service {
    public static final String ACTION_START = "com.skrepysh.app.START";
    public static final String ACTION_STOP = "com.skrepysh.app.STOP";
    public static final String ACTION_PAUSE = "com.skrepysh.app.PAUSE";
    public static final String ACTION_TIP = "com.skrepysh.app.TIP";
    public static final String EXTRA_PAUSE = "paused";

    private static final String CHANNEL_ID = "skrepysh_running";
    private static final int NOTIF_ID = 4301;

    private WindowManager wm;
    private ClippyView clippyView;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private final Runnable poll = new Runnable() {
        @Override public void run() {
            try { pollOnce(); } catch (Exception ignored) { }
            handler.postDelayed(this, 1200);
        }
    };

    private SharedPreferences prefs() {
        return getSharedPreferences("skrepysh", Context.MODE_PRIVATE);
    }

    private PendingIntent pi(String action, int code, Intent extra) {
        Intent i = new Intent(this, AssistantService.class).setAction(action);
        if (extra != null) i.putExtras(extra);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getService(this, code, i, flags);
    }

    private Notification buildNotification(boolean paused) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "Скрепыш помогает", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Скрепыш помогает поверх экрана. Здесь его можно выключить одной кнопкой.");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent content = PendingIntent.getActivity(this, 99, open, flags);
        Intent pauseExtra = new Intent().putExtra(EXTRA_PAUSE, paused);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_clippy_notification)
                .setContentTitle(paused ? "📎 Скрепыш спит" : "📎 Скрепыш помогает поверх экрана")
                .setContentText(paused
                        ? "Нажми ▶ Дальше — и я снова буду подсказывать. Или ⏻ — и меня нет."
                        : "Сижу в углу и подсказываю по делу. Надоел — красная кнопка ниже.")
                .setStyle(new NotificationCompat.BigTextStyle().bigText(
                        "Скрепыш видит, какое приложение открыто, и сам подсказывает помощь "
                                + "по документам, браузеру, играм и рабочему столу.\n"
                                + "⏻ «Выключить Скрепыша» — мгновенно убрать его с экрана и из шторки."))
                .setContentIntent(content)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(false)
                .addAction(android.R.drawable.ic_dialog_info, "💡 Совет", pi(ACTION_TIP, 1, null))
                .addAction(android.R.drawable.ic_media_pause,
                        paused ? "▶ Дальше" : "⏸ Пауза", pi(ACTION_PAUSE, 2, pauseExtra))
                .addAction(android.R.drawable.ic_lock_power_off, "⏻ Выключить Скрепыша", pi(ACTION_STOP, 3, null))
                .build();
    }

    private void showNotification(boolean paused) {
        Notification n = buildNotification(paused);
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private void syncClippyWindow() {
        if (!prefs().getBoolean("clippy_enabled", true)) {
            removeClippyWindow();
            return;
        }
        if (clippyView != null) return;
        if (wm == null) wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        clippyView = new ClippyView(this);
        clippyView.setPaused(prefs().getBoolean("paused", false));
        float scale = DeviceProfile.assistantScale(this);
        float density = getResources().getDisplayMetrics().density;
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                (int) (150 * density * scale), (int) (205 * density * scale),
                type, flags, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.BOTTOM | Gravity.RIGHT;
        lp.x = (int) (8 * density);
        lp.y = (int) (30 * density);
        try {
            wm.addView(clippyView, lp);
        } catch (Exception e) {
            clippyView = null;
        }
    }

    private void removeClippyWindow() {
        if (clippyView != null && wm != null) {
            try { wm.removeView(clippyView); } catch (Exception ignored) { }
        }
        clippyView = null;
    }

    private void shutdown() {
        removeClippyWindow();
        prefs().edit().putBoolean("running", false).putBoolean("paused", false).apply();
        try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (Exception ignored) { }
        stopSelf();
    }

    private static String foregroundPackage(Context c) {
        if (!AssistantBrain.hasUsageAccess(c)) return null;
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
                if (e.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) fg = e.getPackageName();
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

    private void pollOnce() {
        boolean paused = prefs().getBoolean("paused", false);
        String fg = foregroundPackage(this);
        String launcher = defaultLauncherPackage(this);
        boolean onHome = fg == null || launcher == null
                || launcher.equals(fg) || getPackageName().equals(fg);
        if (clippyView != null && !paused) {
            // Скрепыш смотрит в сторону открытого приложения / центра экрана
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            float cx = dm.widthPixels - 90 * dm.density;
            float cy = dm.heightPixels - 120 * dm.density;
            clippyView.setLookAt(dm.widthPixels * 0.5f - cx, dm.heightPixels * 0.4f - cy);
            AssistantBrain.Ctx bx = AssistantBrain.buildContext(this);
            bx.fgPackage = fg == null ? "" : fg;
            bx.isHome = onHome;
            bx.assistantRunning = true;
            bx.assistantPaused = paused;
            if (fg != null && fg.length() > 0) {
                try {
                    ApplicationInfo ai = getPackageManager().getApplicationInfo(fg, 0);
                    bx.fgLabel = String.valueOf(getPackageManager().getApplicationLabel(ai));
                    if (Build.VERSION.SDK_INT >= 26
                            && ai.category == ApplicationInfo.CATEGORY_GAME) bx.fgCategory = "game";
                } catch (Exception ignored) { }
            }
            AssistantBrain.Tip tip = AssistantBrain.ask(this, bx, false);
            if (tip != null) clippyView.say(tip.text, tip.mood);
        }
        Updater.checkAsync(this, false, null);
    }

    private void askTipNow() {
        if (clippyView == null) return;
        AssistantBrain.Ctx bx = AssistantBrain.buildContext(this);
        String fg = foregroundPackage(this);
        String launcher = defaultLauncherPackage(this);
        bx.fgPackage = fg == null ? "" : fg;
        bx.isHome = fg == null || launcher == null || launcher.equals(fg) || getPackageName().equals(fg);
        bx.assistantRunning = true;
        if (fg != null && fg.length() > 0) {
            try {
                ApplicationInfo ai = getPackageManager().getApplicationInfo(fg, 0);
                bx.fgLabel = String.valueOf(getPackageManager().getApplicationLabel(ai));
                if (Build.VERSION.SDK_INT >= 26 && ai.category == ApplicationInfo.CATEGORY_GAME) bx.fgCategory = "game";
            } catch (Exception ignored) { }
        }
        AssistantBrain.Tip tip = AssistantBrain.ask(this, bx, true);
        if (tip != null) clippyView.say(tip.text, tip.mood);
        else clippyView.say("📎 Пока всё тихо. Я слежу за обстановкой и подскажу, когда будет повод.", AssistantBrain.MOOD_IDLE);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            shutdown();
            return START_NOT_STICKY;
        }
        DeviceProfile.ensureDetected(this);
        syncClippyWindow();
        boolean paused = prefs().getBoolean("paused", false);
        if (ACTION_PAUSE.equals(action)) {
            if (intent != null && intent.hasExtra(EXTRA_PAUSE)) {
                paused = !intent.getBooleanExtra(EXTRA_PAUSE, false);
            } else {
                paused = !paused;
            }
            prefs().edit().putBoolean("paused", paused).apply();
            if (clippyView != null) clippyView.setPaused(paused);
            AssistantBrain.observe(this, paused ? "pause" : "resume");
        }
        if (ACTION_TIP.equals(action)) {
            if (paused) {
                paused = false;
                prefs().edit().putBoolean("paused", false).apply();
                if (clippyView != null) clippyView.setPaused(false);
            }
            askTipNow();
        }
        if (ACTION_START.equals(action) && clippyView != null) clippyView.setPaused(paused);
        prefs().edit().putBoolean("running", true).apply();
        showNotification(paused);
        return START_STICKY;
    }

    @Override public void onCreate() {
        super.onCreate();
        DeviceProfile.ensureDetected(this);
        syncClippyWindow();
        showNotification(prefs().getBoolean("paused", false));
        handler.removeCallbacks(poll);
        handler.post(poll);
        Updater.checkAsync(this, false, null);
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(poll);
        removeClippyWindow();
        prefs().edit().putBoolean("running", false).apply();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
