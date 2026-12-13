package com.games.phoneskins;

import android.animation.Animator;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.view.View;
import android.view.animation.OvershootInterpolator;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Отрисовка внешности: обои, формы иконок, анимации окон/папок/запуска. */
final class ThemeRenderer {

    private ThemeRenderer() {
    }

    static int parseColor(String hex, int fallback) {
        try {
            return android.graphics.Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    static Drawable wallpaperDrawable(Context ctx, Theme theme) {
        if ("image".equals(theme.wallpaperType) && theme.wallpaperFile != null && !theme.wallpaperFile.isEmpty()) {
            File f = new File(ThemeStore.skinRoot(ctx), "wallpapers/" + theme.wallpaperFile);
            if (!f.exists()) {
                f = new File(ctx.getFilesDir(), theme.wallpaperFile);
            }
            if (f.exists()) {
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inJustDecodeBounds = true;
                BitmapFactory.decodeFile(f.getAbsolutePath(), opts);
                int sample = 1;
                while (opts.outWidth / sample > 1080 || opts.outHeight / sample > 1920) sample *= 2;
                opts.inSampleSize = sample;
                opts.inJustDecodeBounds = false;
                Bitmap bmp = BitmapFactory.decodeFile(f.getAbsolutePath(), opts);
                if (bmp != null) {
                    return new BitmapDrawable(ctx.getResources(), bmp);
                }
            }
        }
        if ("solid".equals(theme.wallpaperType)) {
            return new ColorDrawable(parseColor(theme.wallpaperColor, 0xFF2F6FD6));
        }
        GradientDrawable.Orientation orientation = orientationForAngle(theme.wallpaperAngle);
        GradientDrawable g = new GradientDrawable(orientation, new int[]{
                parseColor(theme.wallpaperColor, 0xFF2F6FD6),
                parseColor(theme.wallpaperColor2, 0xFF37D5C4)
        });
        g.setGradientType(GradientDrawable.LINEAR_GRADIENT);
        return g;
    }

    private static GradientDrawable.Orientation orientationForAngle(int angle) {
        GradientDrawable.Orientation[] all = GradientDrawable.Orientation.values();
        int idx = Math.round(((angle % 360) + 360) % 360 / 45f) % 8;
        // Orientation.values() идут парами по часовой; угол CSS 135deg ≈ TL_BR-ish — точности достаточно.
        return all[idx];
    }

    /** Фон иконки по форме и стилю (для outline — обводка акцентом). */
    static Drawable iconBackground(Context ctx, Theme theme, int sizePx) {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.RECTANGLE);
        float corner = cornerRadiusPx(theme, sizePx);
        g.setCornerRadius(corner);
        int panel = parseColor(theme.panel, 0xFFFFFFFF);
        if ("outline".equals(theme.iconStyle)) {
            g.setColor(0x22000000);
            g.setStroke(dp(ctx, 2), parseColor(theme.accent, 0xFF2F7BFF));
        } else if ("mono".equals(theme.iconStyle)) {
            g.setColor(panel);
        } else {
            g.setColor(0x00000000);
        }
        return g;
    }

    static float cornerRadiusPx(Theme theme, int sizePx) {
        switch (theme.iconShape == null ? "" : theme.iconShape) {
            case "circle":
                return sizePx / 2f;
            case "square":
                return sizePx * 0.12f;
            case "blob":
                return sizePx * 0.42f;
            case "squircle":
            default:
                return sizePx * 0.28f;
        }
    }

    static void applyIconStyle(android.widget.ImageView iv, Theme theme) {
        if ("mono".equals(theme.iconStyle)) {
            ColorMatrix m = new ColorMatrix();
            m.setSaturation(0f);
            iv.setColorFilter(new ColorMatrixColorFilter(m));
        } else if ("outline".equals(theme.iconStyle)) {
            ColorMatrix m = new ColorMatrix();
            m.setSaturation(0f);
            iv.setColorFilter(new ColorMatrixColorFilter(m));
        } else {
            iv.setColorFilter(null);
        }
    }

    static int dp(Context ctx, int value) {
        return Math.round(value * ctx.getResources().getDisplayMetrics().density);
    }

    /** Анимация открытия окон/папок/ящика по моде. */
    static void animateOpen(View v, String anim) {
        if (v == null) return;
        List<Animator> list = new ArrayList<>();
        String a = anim == null ? "pop" : anim;
        switch (a) {
            case "slide":
                v.setTranslationY(dp(v.getContext(), 90));
                list.add(ObjectAnimator.ofFloat(v, View.TRANSLATION_Y, 0f));
                list.add(ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f));
                break;
            case "fade":
                ObjectAnimator fa = ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f);
                fa.setDuration(380);
                list.add(fa);
                break;
            case "bounce":
                v.setScaleX(0.6f); v.setScaleY(0.6f);
                ObjectAnimator bs = ObjectAnimator.ofFloat(v, View.SCALE_X, 1f);
                ObjectAnimator bs2 = ObjectAnimator.ofFloat(v, View.SCALE_Y, 1f);
                AnimatorSet inner = new AnimatorSet();
                inner.setInterpolator(new OvershootInterpolator(2.2f));
                inner.setDuration(480);
                inner.playTogether(bs, bs2);
                list.add(inner);
                list.add(ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f));
                break;
            case "flip":
                v.setCameraDistance(dp(v.getContext(), 12000));
                v.setPivotX(v.getWidth() / 2f);
                v.setPivotY(0f);
                v.setRotationX(-65f);
                list.add(ObjectAnimator.ofFloat(v, View.ROTATION_X, 0f));
                list.add(ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f));
                break;
            case "pop":
            default:
                v.setScaleX(0.8f); v.setScaleY(0.8f);
                AnimatorSet pop = new AnimatorSet();
                pop.setInterpolator(new OvershootInterpolator(1.6f));
                pop.setDuration(320);
                pop.playTogether(
                        ObjectAnimator.ofFloat(v, View.SCALE_X, 1f),
                        ObjectAnimator.ofFloat(v, View.SCALE_Y, 1f));
                list.add(pop);
                list.add(ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f));
                break;
        }
        AnimatorSet set = new AnimatorSet();
        set.playTogether(list);
        set.start();
    }

    /** Опции запуска Activity с анимацией мода (res/anim/ps_*). */
    static android.os.Bundle launchOptions(Context ctx, Theme theme) {
        int enter = R.anim.ps_fade_in;
        int exit = R.anim.ps_fade_out;
        String a = theme.windowAnim == null ? "pop" : theme.windowAnim;
        switch (a) {
            case "pop": enter = R.anim.ps_pop_in; exit = R.anim.ps_pop_out; break;
            case "slide": enter = R.anim.ps_slide_in; exit = R.anim.ps_slide_out; break;
            case "bounce": enter = R.anim.ps_bounce_in; exit = R.anim.ps_bounce_out; break;
            case "flip": enter = R.anim.ps_fade_in; exit = R.anim.ps_fade_out; break;
            case "fade":
            default: break;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN) {
            return android.app.ActivityOptions.makeCustomAnimation(ctx, enter, exit).toBundle();
        }
        return null;
    }
}
