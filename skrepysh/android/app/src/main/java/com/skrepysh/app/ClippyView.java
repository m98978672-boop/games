package com.skrepysh.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.os.SystemClock;
import android.util.AttributeSet;
import android.view.View;

import java.util.ArrayList;

/**
 * Скрепыш (в духе Clippy/Clippit из Microsoft Office): проволочная скрепка
 * с большими глазами, которые следят за экраном и пользователем, машет рукой, когда есть совет,
 * и показывает подсказку мозгом AssistantBrain в облачке.
 * Рисуется сплошными штрихами, окно вокруг — прозрачное, чтобы не мешать экрану.
 */
public class ClippyView extends View {
    private final Paint darkPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint midPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint lightPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint whitePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint blackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint bubblePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint bubbleEdgePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint shadowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF rect = new RectF();

    private String text = "";
    private float bubbleT;
    private boolean paused;
    private int mood = AssistantBrain.MOOD_IDLE;
    private float lookX, lookY;
    private float waveT = -1;
    private float blinkT, nextBlink = 3f;
    private boolean attached;
    private long startMs;

    public ClippyView(Context c) { super(c); init(); }
    public ClippyView(Context c, AttributeSet a) { super(c, a); init(); }

    private void init() {
        darkPaint.setStyle(Paint.Style.STROKE); darkPaint.setStrokeCap(Paint.Cap.ROUND);
        darkPaint.setColor(0xFF5A5F68);
        midPaint.setStyle(Paint.Style.STROKE); midPaint.setStrokeCap(Paint.Cap.ROUND);
        midPaint.setColor(0xFFB9BFC9);
        lightPaint.setStyle(Paint.Style.STROKE); lightPaint.setStrokeCap(Paint.Cap.ROUND);
        lightPaint.setColor(0xFFF4F6F9);
        whitePaint.setStyle(Paint.Style.FILL); whitePaint.setColor(0xFFFFFFFF);
        blackPaint.setStyle(Paint.Style.FILL); blackPaint.setColor(0xFF14161A);
        bubblePaint.setStyle(Paint.Style.FILL); bubblePaint.setColor(0xFFFFFFFF);
        bubbleEdgePaint.setStyle(Paint.Style.STROKE); bubbleEdgePaint.setColor(0xFF8A8F99);
        textPaint.setColor(0xFF23252B); textPaint.setTextAlign(Paint.Align.LEFT);
        textPaint.setTypeface(android.graphics.Typeface.DEFAULT);
        shadowPaint.setStyle(Paint.Style.FILL); shadowPaint.setColor(0x55000000);
        startMs = SystemClock.elapsedRealtime();
    }

    public void setPaused(boolean v) {
        paused = v;
        if (v) { mood = AssistantBrain.MOOD_SLEEPY; bubbleT = 0; }
        invalidate();
    }

    public boolean isPaused() { return paused; }

    public void say(String newText, int newMood) {
        if (paused) return;
        if (newText == null || newText.length() == 0) return;
        text = newText;
        mood = newMood;
        bubbleT = 7f;
        waveT = 0;
        invalidate();
    }

    /** Зрачки смотрят в сторону (dx,dy — вектор в пикселях экрана, отрежем по радиусу). */
    public void setLookAt(float dx, float dy) {
        float len = (float) Math.hypot(dx, dy);
        if (len < 1) { lookX = 0; lookY = 0; return; }
        float max = dp(4.5f);
        lookX = dx / len * Math.min(max, len * 0.02f + max * 0.4f);
        lookY = dy / len * Math.min(max, len * 0.02f + max * 0.4f);
    }

    private float dp(float v) { return v * getResources().getDisplayMetrics().density; }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        attached = true;
        postInvalidateOnAnimation();
    }

    @Override protected void onDetachedFromWindow() {
        attached = false;
        super.onDetachedFromWindow();
    }

    private ArrayList<String> wrap(String s, float maxWidth) {
        ArrayList<String> lines = new ArrayList<String>();
        String[] words = s.split(" ");
        StringBuilder cur = new StringBuilder();
        for (String w : words) {
            String trial = cur.length() == 0 ? w : cur.toString() + " " + w;
            if (textPaint.measureText(trial) <= maxWidth || cur.length() == 0) {
                cur = new StringBuilder(trial);
            } else {
                lines.add(cur.toString());
                cur = new StringBuilder(w);
            }
            if (lines.size() >= 4) break;
        }
        if (cur.length() > 0 && lines.size() < 4) lines.add(cur.toString());
        if (lines.size() == 4 && cur.length() > 0 && !lines.get(3).endsWith("…")) {
            lines.set(3, lines.get(3) + "…");
        }
        return lines;
    }

    @Override protected void onDraw(Canvas c) {
        super.onDraw(c);
        long now = SystemClock.elapsedRealtime();
        float t = (now - startMs) / 1000f;
        if (bubbleT > 0) bubbleT -= 1f / 60f;
        if (waveT >= 0) {
            waveT += 1f / 60f;
            if (waveT > 1.6f) waveT = -1;
        }
        blinkT += 1f / 60f;
        if (blinkT > nextBlink + 0.13f) { blinkT = 0; nextBlink = 2.4f + (t % 1.7f); }
        boolean blink = blinkT <= 0.13f;

        drawClippy(c, t, blink);
        if (bubbleT > 0 && text.length() > 0) drawBubble(c);

        if (attached) postInvalidateOnAnimation();
    }

    private void drawBubble(Canvas c) {
        float w = getWidth(), pad = dp(8);
        textPaint.setTextSize(dp(12.5f));
        ArrayList<String> lines = wrap(text, w - pad * 4);
        float lineH = dp(16);
        float bh = lines.size() * lineH + pad * 1.6f;
        float bw = w - pad * 2;
        float bx = pad, by = pad;
        float cx = w * 0.5f;
        rect.set(bx, by, bx + bw, by + bh);
        c.drawRoundRect(rect, dp(12), dp(12), bubblePaint);
        bubbleEdgePaint.setStrokeWidth(dp(1.2f));
        c.drawRoundRect(rect, dp(12), dp(12), bubbleEdgePaint);
        // хвостик облачка к глазам скрепыша
        path.reset();
        path.moveTo(cx - dp(8), by + bh - 1);
        path.lineTo(cx + dp(6), by + bh - 1);
        path.lineTo(cx, by + bh + dp(10));
        path.close();
        c.drawPath(path, bubblePaint);
        textPaint.setColor(0xFF23252B);
        for (int i = 0; i < lines.size(); i++) {
            c.drawText(lines.get(i), bx + pad, by + pad + lineH * (i + 0.85f), textPaint);
        }
    }

    private void strokeOval(Canvas c, Paint p, float cx, float cy, float rx, float ry) {
        rect.set(cx - rx, cy - ry, cx + rx, cy + ry);
        c.drawOval(rect, p);
    }

    private void drawClippy(Canvas c, float t, boolean blink) {
        float w = getWidth(), h = getHeight();
        float cx = w * 0.5f;
        float bob = (float) Math.sin(t * 2.2) * h * 0.008f;
        float baseY = h * 0.94f + bob;
        float topY = h * 0.42f + bob;
        float bodyRx = w * 0.21f;
        float bodyH = baseY - topY;

        // тень
        rect.set(cx - bodyRx * 1.1f, baseY - dp(3), cx + bodyRx * 1.1f, baseY + dp(5));
        c.drawOval(rect, shadowPaint);

        float lw = Math.max(dp(4.5f), w * 0.055f);
        // тёмная подложка, потом серебро и блик — скрепка металлическая и непрозрачная
        drawBody(c, darkPaint, lw * 1.25f, cx, topY, bodyRx, bodyH, baseY);
        drawBody(c, midPaint, lw, cx, topY, bodyRx, bodyH, baseY);
        c.save();
        c.translate(-lw * 0.22f, -lw * 0.22f);
        drawBody(c, lightPaint, lw * 0.4f, cx, topY, bodyRx, bodyH, baseY);
        c.restore();

        // ручки: левая опущена, правая машет при совете
        float shoulderY = topY + bodyH * 0.42f;
        c.save();
        c.translate(cx - bodyRx, shoulderY);
        c.rotate(-28 + (float) Math.sin(t * 1.8) * 5);
        drawArm(c, lw, w * 0.16f, false);
        c.restore();
        c.save();
        c.translate(cx + bodyRx, shoulderY);
        float wave = waveT >= 0 ? (float) Math.sin(waveT * 10) * 22 : (float) Math.sin(t * 1.8) * 5;
        c.rotate(150 + wave);
        drawArm(c, lw, w * 0.17f, true);
        c.restore();

        // глаза на проволочных ножках над телом
        float eyeY = topY - h * 0.045f + bob;
        float eyeDx = w * 0.105f;
        float eyeR = w * 0.085f;
        drawEye(c, cx - eyeDx, eyeY, eyeR, blink, t);
        drawEye(c, cx + eyeDx, eyeY, eyeR, blink, t);
        // ножки глаз
        darkPaint.setStrokeWidth(lw * 0.7f);
        c.drawLine(cx - eyeDx * 0.4f, topY + h * 0.02f, cx - eyeDx, eyeY + eyeR * 0.7f, darkPaint);
        c.drawLine(cx + eyeDx * 0.4f, topY + h * 0.02f, cx + eyeDx, eyeY + eyeR * 0.7f, darkPaint);
    }

    private void drawBody(Canvas c, Paint p, float width, float cx, float topY, float rx, float bodyH, float baseY) {
        p.setStrokeWidth(width);
        // внешняя петля скрепки
        rect.set(cx - rx, topY, cx + rx, baseY);
        c.drawArc(rect, 90, 180, false, p);
        c.drawArc(rect, 270, 180, false, p);
        // внутренняя петля (классический изгиб скрепки)
        float irx = rx * 0.62f;
        rect.set(cx - irx, topY + bodyH * 0.18f, cx + irx, baseY - bodyH * 0.22f);
        c.drawArc(rect, 90, 180, false, p);
        c.drawArc(rect, 270, 180, false, p);
        c.drawLine(cx + irx, topY + bodyH * 0.18f, cx + irx, baseY - bodyH * 0.22f, p);
    }

    private void drawArm(Canvas c, float width, float len, boolean hand) {
        darkPaint.setStrokeWidth(width * 1.15f);
        path.reset();
        path.moveTo(0, 0);
        path.quadTo(len * 0.5f, -len * 0.18f, len, 0);
        c.drawPath(path, darkPaint);
        midPaint.setStrokeWidth(width);
        c.drawPath(path, midPaint);
        if (hand) {
            // кисть-«привет» тремя пальчиками
            path.reset();
            path.moveTo(len, 0);
            path.lineTo(len + dp(6), -dp(7));
            path.moveTo(len, 0);
            path.lineTo(len + dp(9), -dp(2));
            path.moveTo(len, 0);
            path.lineTo(len + dp(7), dp(5));
            c.drawPath(path, midPaint);
        }
    }

    private void drawEye(Canvas c, float cx, float cy, float r, boolean blink, float t) {
        boolean sleepy = mood == AssistantBrain.MOOD_SLEEPY;
        // ободок
        strokeOval(c, darkPaint, cx, cy, r * 1.12f, r * 1.12f);
        if (blink || sleepy) {
            darkPaint.setStrokeWidth(dp(2.4f));
            c.drawLine(cx - r * 0.7f, cy, cx + r * 0.7f, cy, darkPaint);
            return;
        }
        c.save();
        float sy = mood == AssistantBrain.MOOD_THINK ? 1.12f : 1f;
        c.scale(1, sy, cx, cy);
        strokeOval(c, whitePaint, cx, cy, r, r);
        float px = cx + lookX + (mood == AssistantBrain.MOOD_THINK ? 0 : (float) Math.sin(t * 0.7) * dp(0.8f));
        float py = cy + lookY;
        rect.set(px - r * 0.42f, py - r * 0.42f, px + r * 0.42f, py + r * 0.42f);
        c.drawOval(rect, blackPaint);
        rect.set(px - r * 0.12f, py - r * 0.28f, px + r * 0.18f, py + r * 0.02f);
        c.drawOval(rect, whitePaint);
        c.restore();
        // бровь у «думающего» скрепыша
        if (mood == AssistantBrain.MOOD_THINK) {
            darkPaint.setStrokeWidth(dp(2.2f));
            c.drawLine(cx - r * 0.8f, cy - r * 1.35f, cx + r * 0.8f, cy - r * 1.15f, darkPaint);
        }
    }
}
