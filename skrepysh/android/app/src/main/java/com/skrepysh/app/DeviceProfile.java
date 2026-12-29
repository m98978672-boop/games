package com.skrepysh.app;

import android.app.ActivityManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Point;
import android.hardware.display.DisplayManager;
import android.os.Build;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.Surface;

import java.util.Locale;

/**
 * Автовыбор устройства: профиль определяется один раз на конкретном телефоне/планшете
 * и сохраняется в настройки. Дальше Скрепыш подстраивается под него сами:
 * размер помощника, сетка рабочего стола (сколько иконок в ряд), плавность анимации
 * (сколько кадров в секунду реально рисовать) и скорость бега.
 *
 * Поддерживается всё семейство: маленькие и большие телефоны, Poco/Xiaomi на HyperOS,
 * планшеты и складные (открытые) — профиль выбирается по smallestScreenWidthDp,
 * диагонали, памяти и герцовке экрана, а не по названию модели.
 */
public class DeviceProfile {
    public static final String KIND_PHONE_SMALL = "телефон компактный";
    public static final String KIND_PHONE = "телефон";
    public static final String KIND_PHONE_LARGE = "телефон большой";
    public static final String KIND_FOLDABLE = "складной (открытый)";
    public static final String KIND_TABLET = "планшет";

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("skrepysh", Context.MODE_PRIVATE);
    }

    /** Определить профиль, если ещё не определён; возвращает человекочитаемую сводку. */
    public static String ensureDetected(Context c) {
        SharedPreferences p = prefs(c);
        String existing = p.getString("device_summary", "");
        if (existing != null && existing.length() > 0) return existing;
        return detectAndSave(c);
    }

    public static String summary(Context c) {
        String s = prefs(c).getString("device_summary", "");
        return (s == null || s.length() == 0) ? ensureDetected(c) : s;
    }

    public static String detectAndSave(Context c) {
        DisplayMetrics dm = c.getResources().getDisplayMetrics();
        Configuration cfg = c.getResources().getConfiguration();
        int swDp = cfg.smallestScreenWidthDp > 0 ? cfg.smallestScreenWidthDp : Math.round(dm.widthPixels / dm.density);
        int wDp = cfg.screenWidthDp > 0 ? cfg.screenWidthDp : Math.round(dm.widthPixels / dm.density);
        int hDp = cfg.screenHeightDp > 0 ? cfg.screenHeightDp : Math.round(dm.heightPixels / dm.density);
        boolean landscape = cfg.orientation == Configuration.ORIENTATION_LANDSCAPE;

        float xdpi = dm.xdpi > 0 ? dm.xdpi : dm.density * 160f;
        float ydpi = dm.ydpi > 0 ? dm.ydpi : dm.density * 160f;
        double diag = Math.sqrt(Math.pow(dm.widthPixels / xdpi, 2) + Math.pow(dm.heightPixels / ydpi, 2));

        double ramGb = 0;
        try {
            ActivityManager am = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                ramGb = mi.totalMem / 1000000000.0;
            }
        } catch (Exception ignored) { }

        float refresh = 60f;
        try {
            DisplayManager dmgr = (DisplayManager) c.getSystemService(Context.DISPLAY_SERVICE);
            if (dmgr != null) {
                Display d = dmgr.getDisplay(Display.DEFAULT_DISPLAY);
                if (d != null) {
                    if (Build.VERSION.SDK_INT >= 23 && d.getMode() != null) {
                        refresh = Math.max(refresh, d.getMode().getRefreshRate());
                    }
                    if (Build.VERSION.SDK_INT >= 23 && d.getSupportedModes() != null) {
                        for (Display.Mode m : d.getSupportedModes()) {
                            refresh = Math.max(refresh, m.getRefreshRate());
                        }
                    }
                }
            }
        } catch (Exception ignored) { }

        String maker = String.valueOf(Build.MANUFACTURER);
        String model = String.valueOf(Build.MODEL);
        String lower = (maker + " " + model + " " + Build.FINGERPRINT).toLowerCase(Locale.ROOT);
        boolean xiaomi = lower.contains("xiaomi") || lower.contains("redmi") || lower.contains("poco")
                || lower.contains("miui") || lower.contains("hyperos");

        String kind;
        float aspect = hDp > 0 ? (float) wDp / (float) hDp : 0.5f;
        if (swDp >= 600) {
            kind = (aspect > 0.75f && aspect < 1.3f && !landscape) ? KIND_FOLDABLE : KIND_TABLET;
        } else if (diag >= 6.7) {
            kind = KIND_PHONE_LARGE;
        } else if (diag > 0 && diag <= 5.3) {
            kind = KIND_PHONE_SMALL;
        } else {
            kind = KIND_PHONE;
        }

        int cols, rows;
        if (KIND_TABLET.equals(kind))            { cols = landscape ? 8 : 6; rows = landscape ? 6 : 8; }
        else if (KIND_FOLDABLE.equals(kind))     { cols = 5; rows = 5; }
        else if (KIND_PHONE_LARGE.equals(kind))  { cols = landscape ? 6 : 5; rows = landscape ? 5 : 6; }
        else if (KIND_PHONE_SMALL.equals(kind))  { cols = landscape ? 5 : 4; rows = landscape ? 4 : 5; }
        else                                     { cols = landscape ? 5 : 4; rows = landscape ? 5 : 6; }

        // Плавность: слабому железу — меньше кадров (батарея), крепкому — во всю герцовку.
        int frameMs;
        float speedScale;
        String perf;
        if (ramGb > 0 && ramGb < 3.0) {
            perf = "эконом"; frameMs = 33; speedScale = 0.85f;
        } else if (refresh >= 90 && ramGb >= 5.0) {
            perf = "турбо"; frameMs = refresh >= 110 ? 8 : 11; speedScale = 1.12f;
        } else {
            perf = "баланс"; frameMs = 16; speedScale = 1.0f;
        }

        float assistantScale;
        if (swDp >= 600) assistantScale = clamp(swDp / 600f, 1.25f, 1.7f);
        else assistantScale = clamp(swDp / 380f, 0.85f, 1.35f);

        String summary = "📱 " + model + " · " + kind + " · экран "
                + wDp + "×" + hDp + "dp, " + Math.round(refresh) + " Гц"
                + (ramGb > 0 ? ", ОЗУ " + String.format(Locale.ROOT, "%.0f", ramGb) + " ГБ" : "")
                + (xiaomi ? " · Xiaomi/HyperOS" : "")
                + " → сетка " + cols + "×" + rows + ", помощник ×" + String.format(Locale.ROOT, "%.2f", assistantScale)
                + ", режим " + perf;

        prefs(c).edit()
                .putString("device_summary", summary)
                .putString("device_kind", kind)
                .putString("device_model", model)
                .putInt("device_grid_cols", cols)
                .putInt("device_grid_rows", rows)
                .putFloat("device_assistant_scale", assistantScale)
                .putInt("device_frame_ms", frameMs)
                .putFloat("device_speed_scale", speedScale)
                .putFloat("device_refresh", refresh)
                .putBoolean("device_xiaomi", xiaomi)
                .putLong("device_detected_ms", System.currentTimeMillis())
                .apply();
        return summary;
    }

    private static float clamp(float v, float a, float b) {
        return Math.max(a, Math.min(b, v));
    }

    /** Удобный доступ к масштабу для окон (Скрепыш и пр.) */
    public static float assistantScale(Context c) {
        ensureDetected(c);
        return prefs(c).getFloat("device_assistant_scale", 1f);
    }
}
