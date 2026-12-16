package com.pocketone.app.data;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.os.Looper;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Настоящие аватарки игр. Порядок такой:
 *   1. если игра уже установлена — берём её собственную иконку из системы;
 *   2. иначе качаем картинку проекта с GitHub (аватар владельца репозитория);
 *   3. если сети нет и картинки нигде нет — рисуем подходящую текстуру и доводим её
 *      до аватарки (градиент, штриховка и первая буква).
 * Кэш — файлы в кэш-папке приложения, чтобы не качать одно и то же.
 */
public final class GameArt {

    public interface Listener {
        void onReady(Bitmap bitmap);
    }

    private GameArt() {
    }

    /** Иконка установленной игры (самая настоящая, из системы). */
    public static Bitmap installedIcon(Context context, String pkg, String title) {
        String real = Apps.findPackage(context, pkg, title);
        if (real == null) return null;
        try {
            Drawable drawable = context.getPackageManager().getApplicationIcon(real);
            return toBitmap(drawable, 192);
        } catch (Exception e) {
            return null;
        }
    }

    public static Bitmap toBitmap(Drawable drawable, int size) {
        if (drawable == null) return null;
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        drawable.setBounds(0, 0, size, size);
        drawable.draw(canvas);
        return bitmap;
    }

    private static final java.util.HashMap<String, Bitmap> MEMORY = new java.util.HashMap<>();

    public static Bitmap cached(Context context, String key) {
        Bitmap fromMemory = MEMORY.get(key);
        if (fromMemory != null && !fromMemory.isRecycled()) return fromMemory;
        File file = cacheFile(context, key);
        if (file == null || !file.exists()) return null;
        Bitmap bitmap = BitmapFactory.decodeFile(file.getAbsolutePath());
        if (bitmap != null) MEMORY.put(key, bitmap);
        return bitmap;
    }

    /** Загружает картинку: кэш → сеть → текстура-заглушка. */
    public static void load(final Context context, final String key, final String url,
                            final int size, final Listener listener) {
        final Handler main = new Handler(Looper.getMainLooper());
        final Bitmap fromCache = cached(context, key);
        if (fromCache != null) {
            listener.onReady(fromCache);
            return;
        }
        new Thread(() -> {
            Bitmap bitmap = url == null ? null : download(url);
            if (bitmap == null) {
                bitmap = fallback(key, size);
            } else {
                save(context, key, bitmap);
            }
            synchronized (MEMORY) {
                MEMORY.put(key, bitmap);
            }
            final Bitmap result = bitmap;
            main.post(() -> listener.onReady(result));
        }, "pocket-one-art").start();
    }

    /** Аватарка-текстура: без картинки из сети, но всё равно живая. */
    public static Bitmap fallback(String title, int size) {
        int[] palette = {0xFF63D9FF, 0xFF7CFFB2, 0xFFFFC857, 0xFFFF7A66, 0xFF9B7BFF, 0xFF4FD1C5};
        int seed = Math.abs((title == null ? "game" : title).hashCode());
        int colorA = palette[seed % palette.length];
        int colorB = palette[(seed / 7 + 3) % palette.length];

        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        paint.setShader(new LinearGradient(0, 0, size, size, colorA, colorB, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, size, size, paint);
        paint.setShader(null);

        // лёгкая штриховка, чтобы аватарка выглядела как обработанная текстура
        paint.setColor(Color.argb(40, 5, 7, 10));
        float step = size / 9f;
        for (float x = -size; x < size * 2; x += step * 2) {
            canvas.save();
            canvas.rotate(28, size / 2f, size / 2f);
            canvas.drawRect(x, 0, x + step, size, paint);
            canvas.restore();
        }

        String letter = "?";
        if (title != null && !title.trim().isEmpty()) {
            letter = title.trim().substring(0, 1).toUpperCase(Locale.getDefault());
        }
        paint.setColor(Color.argb(235, 5, 7, 10));
        paint.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTextSize(size * 0.58f);
        canvas.drawText(letter, size / 2f, size / 2f + size * 0.21f, paint);

        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(size * 0.03f);
        paint.setColor(Color.argb(150, 242, 236, 223));
        canvas.drawRoundRect(new RectF(size * 0.04f, size * 0.04f, size * 0.96f, size * 0.96f),
                size * 0.22f, size * 0.22f, paint);

        return bitmap;
    }

    /** Адрес картинки проекта на GitHub (аватар владельца репозитория). */
    public static String avatarUrl(String repo) {
        if (repo == null || !repo.contains("/")) return null;
        String owner = repo.substring(0, repo.indexOf('/'));
        return "https://github.com/" + owner + ".png?size=256";
    }

    // ------------------------------------------------------------------ служебное

    private static Bitmap download(String url) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setRequestProperty("User-Agent", "PocketOne");
            connection.setInstanceFollowRedirects(true);
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(10000);
            if (connection.getResponseCode() != 200) return null;
            try (InputStream input = connection.getInputStream()) {
                return BitmapFactory.decodeStream(input);
            }
        } catch (Exception e) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static File cacheFile(Context context, String key) {
        File dir = new File(context.getCacheDir(), "art");
        if (!dir.exists() && !dir.mkdirs()) return null;
        return new File(dir, safe(key) + ".png");
    }

    private static String safe(String key) {
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < key.length() && builder.length() < 48; i++) {
            char c = key.charAt(i);
            builder.append(Character.isLetterOrDigit(c) ? c : '-');
        }
        return builder.toString();
    }

    private static void save(Context context, String key, Bitmap bitmap) {
        File file = cacheFile(context, key);
        if (file == null) return;
        try (FileOutputStream out = new FileOutputStream(file)) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        } catch (Exception ignored) {
            // кэш не обязателен
        }
    }
}
