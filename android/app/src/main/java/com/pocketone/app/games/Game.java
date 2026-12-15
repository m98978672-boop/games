package com.pocketone.app.games;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;

import java.util.Random;

/**
 * База для всех встроенных игр. Всё рисуется на Canvas, без браузера и без интернета:
 * игра живёт внутри APK.
 */
public abstract class Game {

    public static final int DOWN = 0;
    public static final int MOVE = 1;
    public static final int UP = 2;

    public final String id;
    public final String title;
    public final String genre;
    public final String players;
    /** solo · duel · duo · ffa */
    public final String mode;

    protected final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    protected final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    protected final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    protected final Random random = new Random();

    protected float w;
    protected float h;
    protected float density = 1f;
    protected boolean over;

    protected Game(String id, String title, String genre, String players, String mode) {
        this.id = id;
        this.title = title;
        this.genre = genre;
        this.players = players;
        this.mode = mode;
        stroke.setStyle(Paint.Style.STROKE);
        text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
    }

    public void setViewport(int width, int height, float density) {
        this.w = width;
        this.h = height;
        this.density = density;
        onViewport();
    }

    protected void onViewport() {
    }

    public void reset() {
        over = false;
        random.setSeed(System.nanoTime());
        onReset();
    }

    protected abstract void onReset();

    public abstract void update(float dt);

    public abstract void draw(Canvas canvas);

    public boolean onPointer(int phase, float x, float y) {
        return false;
    }

    public boolean isOver() {
        return over;
    }

    public String scoreLine() {
        return "";
    }

    public String hint() {
        return "";
    }

    // ------------------------------------------------------------------ помощники

    protected float dp(float value) {
        return value * density;
    }

    /** Верхняя плашка хоста: игры начинают рисовать ниже неё. */
    protected float topPad() {
        return 50 * density;
    }

    protected float bottomPad() {
        return 38 * density;
    }

    protected static int color(String hex) {
        return Color.parseColor(hex);
    }

    protected void background(Canvas canvas) {
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(color("#05070A"));
        canvas.drawRect(0, 0, w, h, paint);
        for (int i = 0; i < 3; i++) {
            paint.setColor(Color.argb(22, 43, 127, 255));
            float y = h * (0.18f + i * 0.24f);
            canvas.drawRect(0, y, w, y + h * 0.08f, paint);
        }
    }

    protected void label(Canvas canvas, String value, float x, float y, float size, int argb,
                         Paint.Align align) {
        text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        text.setStyle(Paint.Style.FILL);
        text.setColor(argb);
        text.setTextSize(size);
        text.setTextAlign(align);
        canvas.drawText(value, x, y, text);
    }

    protected void centered(Canvas canvas, String value, float y, float size, int argb) {
        label(canvas, value, w / 2f, y, size, argb, Paint.Align.CENTER);
    }

    protected void box(Canvas canvas, float left, float top, float right, float bottom,
                       float radius, int fill) {
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(fill);
        canvas.drawRoundRect(left, top, right, bottom, radius, radius, paint);
    }

    protected void outline(Canvas canvas, float left, float top, float right, float bottom,
                           float radius, int argb, float widthDp) {
        stroke.setColor(argb);
        stroke.setStrokeWidth(dp(widthDp));
        canvas.drawRoundRect(left, top, right, bottom, radius, radius, stroke);
    }
}
