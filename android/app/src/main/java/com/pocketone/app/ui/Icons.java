package com.pocketone.app.ui;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/**
 * Все иконки рисуются кодом: ни PNG из сети, ни шрифтовых картинок.
 * Один вызов Icons.draw(...) на вкладку и на каждый эмулятор.
 */
public final class Icons {

    public static final int NONE = 0;
    // вкладки
    public static final int CAT_GAMES = 1;
    public static final int CAT_EMULATORS = 2;
    public static final int CAT_UPDATES = 3;
    public static final int CAT_SETTINGS = 4;
    public static final int CAT_CATALOG = 5;
    public static final int CAT_LOBBY = 6;
    // консоли
    public static final int PS1 = 10;
    public static final int PS2 = 11;
    public static final int PSP = 12;
    public static final int PS4 = 13;
    public static final int GC = 14;
    public static final int NDS = 15;
    public static final int GBA = 16;
    public static final int N64 = 17;
    public static final int RETRO = 18;
    public static final int GAME = 20;

    private Icons() {
    }

    private static final RectF RECT = new RectF();
    private static final Path PATH = new Path();

    public static void draw(Canvas canvas, int id, float cx, float cy, float r,
                            int color, Paint fill, Paint line) {
        int alpha = (color >>> 24) & 0xFF;
        if (alpha == 0) alpha = 190;
        int solid = (alpha << 24) | (color & 0x00FFFFFF);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(solid);
        line.setColor(solid);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeWidth(Math.max(1.2f, r * 0.10f));
        line.setStrokeCap(Paint.Cap.ROUND);

        switch (id) {
            case CAT_GAMES:
                RECT.set(cx - r * 0.9f, cy - r * 0.62f, cx + r * 0.9f, cy + r * 0.62f);
                canvas.drawRoundRect(RECT, r * 0.4f, r * 0.4f, line);
                canvas.drawCircle(cx - r * 0.45f, cy, r * 0.16f, fill);
                canvas.drawCircle(cx + r * 0.45f, cy - r * 0.2f, r * 0.12f, fill);
                canvas.drawCircle(cx + r * 0.45f, cy + r * 0.2f, r * 0.12f, fill);
                break;
            case CAT_EMULATORS:
                RECT.set(cx - r * 0.55f, cy - r * 0.55f, cx + r * 0.55f, cy + r * 0.55f);
                canvas.drawRoundRect(RECT, r * 0.18f, r * 0.18f, line);
                for (int i = -1; i <= 1; i++) {
                    canvas.drawLine(cx + i * r * 0.3f, cy - r * 0.55f, cx + i * r * 0.3f, cy - r * 0.82f, line);
                    canvas.drawLine(cx + i * r * 0.3f, cy + r * 0.55f, cx + i * r * 0.3f, cy + r * 0.82f, line);
                    canvas.drawLine(cx - r * 0.55f, cy + i * r * 0.3f, cx - r * 0.82f, cy + i * r * 0.3f, line);
                    canvas.drawLine(cx + r * 0.55f, cy + i * r * 0.3f, cx + r * 0.82f, cy + i * r * 0.3f, line);
                }
                canvas.drawCircle(cx, cy, r * 0.18f, fill);
                break;
            case CAT_CATALOG:
                for (int row = 0; row < 2; row++) {
                    for (int col = 0; col < 2; col++) {
                        RECT.set(cx - r * 0.78f + col * r * 0.86f, cy - r * 0.78f + row * r * 0.86f,
                                cx - r * 0.12f + col * r * 0.86f, cy - r * 0.12f + row * r * 0.86f);
                        if (row == 0 && col == 1) canvas.drawRoundRect(RECT, r * 0.14f, r * 0.14f, fill);
                        else canvas.drawRoundRect(RECT, r * 0.14f, r * 0.14f, line);
                    }
                }
                break;
            case CAT_LOBBY:
                canvas.drawCircle(cx, cy - r * 0.55f, r * 0.2f, fill);
                canvas.drawCircle(cx - r * 0.55f, cy + r * 0.5f, r * 0.2f, fill);
                canvas.drawCircle(cx + r * 0.55f, cy + r * 0.5f, r * 0.2f, fill);
                canvas.drawLine(cx, cy - r * 0.35f, cx - r * 0.42f, cy + r * 0.32f, line);
                canvas.drawLine(cx, cy - r * 0.35f, cx + r * 0.42f, cy + r * 0.32f, line);
                canvas.drawLine(cx - r * 0.36f, cy + r * 0.5f, cx + r * 0.36f, cy + r * 0.5f, line);
                break;
            case CAT_UPDATES:
                canvas.drawLine(cx, cy - r * 0.75f, cx, cy + r * 0.35f, line);
                PATH.reset();
                PATH.moveTo(cx - r * 0.42f, cy - r * 0.05f);
                PATH.lineTo(cx, cy + r * 0.55f);
                PATH.lineTo(cx + r * 0.42f, cy - r * 0.05f);
                PATH.close();
                canvas.drawPath(PATH, fill);
                canvas.drawLine(cx - r * 0.6f, cy + r * 0.8f, cx + r * 0.6f, cy + r * 0.8f, line);
                break;
            case CAT_SETTINGS:
                canvas.drawCircle(cx, cy, r * 0.42f, line);
                canvas.drawCircle(cx, cy, r * 0.14f, fill);
                for (int i = 0; i < 6; i++) {
                    double a = Math.PI * 2 * i / 6;
                    float x1 = cx + (float) Math.cos(a) * r * 0.52f;
                    float y1 = cy + (float) Math.sin(a) * r * 0.52f;
                    float x2 = cx + (float) Math.cos(a) * r * 0.85f;
                    float y2 = cy + (float) Math.sin(a) * r * 0.85f;
                    canvas.drawLine(x1, y1, x2, y2, line);
                }
                break;
            case PS1:
                canvas.drawCircle(cx, cy, r * 0.78f, line);
                canvas.drawCircle(cx, cy, r * 0.22f, fill);
                canvas.drawArc(new RectF(cx - r * 0.5f, cy - r * 0.5f, cx + r * 0.5f, cy + r * 0.5f),
                        200f, 120f, false, line);
                break;
            case PS2:
                RECT.set(cx - r * 0.8f, cy - r * 0.7f, cx + r * 0.2f, cy + r * 0.3f);
                canvas.drawRoundRect(RECT, r * 0.12f, r * 0.12f, line);
                RECT.set(cx - r * 0.2f, cy - r * 0.3f, cx + r * 0.8f, cy + r * 0.7f);
                canvas.drawRoundRect(RECT, r * 0.12f, r * 0.12f, fill);
                break;
            case PSP:
                RECT.set(cx - r * 0.85f, cy - r * 0.55f, cx + r * 0.85f, cy + r * 0.55f);
                canvas.drawRoundRect(RECT, r * 0.3f, r * 0.3f, line);
                RECT.set(cx - r * 0.55f, cy - r * 0.3f, cx + r * 0.35f, cy + r * 0.3f);
                canvas.drawRect(RECT, fill);
                canvas.drawCircle(cx + r * 0.55f, cy, r * 0.14f, fill);
                break;
            case PS4:
                canvas.drawLine(cx - r * 0.6f, cy - r * 0.6f, cx + r * 0.6f, cy + r * 0.6f, line);
                canvas.drawLine(cx + r * 0.6f, cy - r * 0.6f, cx - r * 0.6f, cy + r * 0.6f, line);
                canvas.drawCircle(cx, cy, r * 0.82f, line);
                break;
            case GC:
                RECT.set(cx - r * 0.6f, cy - r * 0.6f, cx + r * 0.6f, cy + r * 0.6f);
                canvas.drawRect(RECT, line);
                canvas.drawLine(cx - r * 0.6f, cy - r * 0.6f, cx - r * 0.2f, cy - r * 0.9f, line);
                canvas.drawLine(cx + r * 0.6f, cy - r * 0.6f, cx + r * 0.9f, cy - r * 0.2f, line);
                canvas.drawLine(cx - r * 0.6f, cy + r * 0.6f, cx - r * 0.2f, cy + r * 0.9f, line);
                canvas.drawLine(cx + r * 0.6f, cy + r * 0.6f, cx + r * 0.9f, cy - r * 0.2f + r * 1.2f, line);
                break;
            case NDS:
                RECT.set(cx - r * 0.62f, cy - r * 0.85f, cx + r * 0.62f, cy - r * 0.05f);
                canvas.drawRoundRect(RECT, r * 0.1f, r * 0.1f, line);
                RECT.set(cx - r * 0.62f, cy + r * 0.05f, cx + r * 0.62f, cy + r * 0.85f);
                canvas.drawRoundRect(RECT, r * 0.1f, r * 0.1f, fill);
                break;
            case GBA:
                RECT.set(cx - r * 0.85f, cy - r * 0.5f, cx + r * 0.85f, cy + r * 0.5f);
                canvas.drawRoundRect(RECT, r * 0.35f, r * 0.35f, line);
                canvas.drawLine(cx - r * 0.45f, cy, cx - r * 0.15f, cy, line);
                canvas.drawLine(cx - r * 0.3f, cy - r * 0.15f, cx - r * 0.3f, cy + r * 0.15f, line);
                canvas.drawCircle(cx + r * 0.35f, cy - r * 0.12f, r * 0.1f, fill);
                canvas.drawCircle(cx + r * 0.52f, cy + r * 0.12f, r * 0.1f, fill);
                break;
            case N64:
                RECT.set(cx - r * 0.6f, cy - r * 0.75f, cx + r * 0.6f, cy + r * 0.75f);
                canvas.drawRoundRect(RECT, r * 0.16f, r * 0.16f, line);
                canvas.drawRect(cx - r * 0.35f, cy - r * 0.45f, cx + r * 0.35f, cy - r * 0.1f, fill);
                canvas.drawLine(cx - r * 0.25f, cy + r * 0.35f, cx + r * 0.25f, cy + r * 0.35f, line);
                break;
            case RETRO:
                canvas.drawCircle(cx, cy, r * 0.82f, line);
                canvas.drawCircle(cx, cy, r * 0.42f, fill);
                for (int i = 0; i < 3; i++) {
                    double a = -Math.PI / 2 + i * Math.PI * 2 / 3;
                    canvas.drawCircle(cx + (float) Math.cos(a) * r * 1.05f,
                            cy + (float) Math.sin(a) * r * 1.05f, r * 0.13f, fill);
                }
                break;
            case GAME:
            default:
                RECT.set(cx - r * 0.7f, cy - r * 0.7f, cx + r * 0.7f, cy + r * 0.7f);
                canvas.drawRoundRect(RECT, r * 0.2f, r * 0.2f, line);
                canvas.drawCircle(cx - r * 0.25f, cy, r * 0.12f, fill);
                canvas.drawCircle(cx + r * 0.25f, cy, r * 0.12f, fill);
                break;
        }
    }

    /** Иконка по расширению образа. */
    public static int forExtension(String ext) {
        if (ext == null) return GAME;
        switch (ext.toLowerCase(java.util.Locale.US)) {
            case "iso":
                return PS2;
            case "chd":
                return PS1;
            case "cso":
            case "pbp":
                return PSP;
            case "rvz":
            case "wbfs":
            case "gcm":
                return GC;
            case "nds":
                return NDS;
            case "gba":
            case "gbc":
            case "gb":
                return GBA;
            case "n64":
            case "z64":
            case "v64":
                return N64;
            case "cue":
            case "bin":
                return PS1;
            default:
                return RETRO;
        }
    }

    /** Иконка по пакету эмулятора. */
    public static int forEmulator(String pkg) {
        if (pkg == null) return RETRO;
        switch (pkg) {
            case "xyz.aethersx2.android":
                return PS2;
            case "com.github.stenzek.duckstation":
                return PS1;
            case "org.ppsspp.ppsspp":
            case "org.ppsspp.ppssppgold":
                return PSP;
            case "org.dolphinemu.dolphinemu":
                return GC;
            case "me.magnum.melonds":
                return NDS;
            case "io.mgba.mgba":
                return GBA;
            case "org.mupen64plusae.v3.alpha":
                return N64;
            default:
                return RETRO;
        }
    }
}
