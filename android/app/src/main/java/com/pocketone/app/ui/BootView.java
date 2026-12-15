package com.pocketone.app.ui;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;

import java.util.Random;

/**
 * Загрузочная анимация: сначала волны PlayStation, затем зелёная вспышка Xbox,
 * затем общий знак и название. Рисуется целиком на Canvas, длится ~2,8 с, тап пропускает.
 */
public class BootView extends View {

    public interface Callback {
        void onFinished();
    }

    private static final int PS_BLUE = Color.parseColor("#2B7FFF");
    private static final int PS_CYAN = Color.parseColor("#63D9FF");
    private static final int XB_GREEN = Color.parseColor("#10B981");
    private static final int XB_LIME = Color.parseColor("#7CFFB2");
    private static final int INK = Color.parseColor("#F2ECDF");

    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF oval = new RectF();
    private final float[] particles = new float[180];
    private final float density;
    private float progress;
    private long startedAt;
    private ValueAnimator animator;
    private Callback callback;
    private boolean finished;

    public BootView(Context context) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        text.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        Random random = new Random(7);
        for (int i = 0; i < particles.length; i += 2) {
            particles[i] = random.nextFloat();
            particles[i + 1] = random.nextFloat();
        }
    }

    public void start(Callback callback) {
        this.callback = callback;
        startedAt = SystemClock.uptimeMillis();
        if (animator != null) animator.cancel();
        animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(2800);
        animator.setInterpolator(new AccelerateDecelerateInterpolator());
        animator.addUpdateListener(a -> {
            progress = (float) a.getAnimatedValue();
            invalidate();
        });
        animator.addListener(new android.animation.AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(android.animation.Animator animation) {
                finish();
            }
        });
        animator.start();
    }

    private void finish() {
        if (finished) return;
        finished = true;
        if (animator != null) {
            animator.cancel();
            animator = null;
        }
        if (callback != null) callback.onFinished();
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_UP
                && SystemClock.uptimeMillis() - startedAt > 600) {
            finish();
            return true;
        }
        return true;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        fill.setShader(null);
        fill.setColor(Color.parseColor("#05070A"));
        canvas.drawRect(0, 0, w, h, fill);

        float p = progress;
        drawWaves(canvas, w, h, p);
        drawFlare(canvas, w, h, p);
        drawMark(canvas, w, h, p);
        drawTitle(canvas, w, h, p);
    }

    /** Фаза 1: волны PlayStation сходятся к центру. */
    private void drawWaves(Canvas canvas, float w, float h, float p) {
        float phase = Math.min(1f, p / 0.55f);
        if (phase <= 0f) return;
        float fade = phase < 0.75f ? 1f : 1f - (phase - 0.75f) / 0.25f;

        for (int i = 0; i < 3; i++) {
            path.reset();
            float amp = h * (0.10f + i * 0.03f) * (1f - phase * 0.35f);
            float baseY = h * 0.5f + (i - 1) * h * 0.11f;
            float span = w * (1.15f - phase * 0.45f);
            path.moveTo(w / 2f - span, baseY);
            int steps = 80;
            for (int s = 0; s <= steps; s++) {
                float x = w / 2f - span + (span * 2f) * s / steps;
                float y = baseY + (float) Math.sin(x / (w * 0.16f) + i * 1.4f + phase * 6f) * amp
                        * (float) Math.cos(phase * 1.2f);
                path.lineTo(x, y);
            }
            int color = i == 1 ? PS_CYAN : PS_BLUE;
            fill.setShader(new LinearGradient(0, baseY - amp, 0, baseY + amp,
                    Color.argb((int) (0 * fade), Color.red(color), Color.green(color), Color.blue(color)),
                    Color.argb((int) (200 * fade), Color.red(color), Color.green(color), Color.blue(color)),
                    Shader.TileMode.CLAMP));
            line.setShader(fill.getShader());
            line.setStrokeWidth((2.2f - i * 0.4f) * density);
            canvas.drawPath(path, line);
            line.setShader(null);
            fill.setShader(null);
        }
    }

    /** Фаза 2: зелёная вспышка Xbox — кольцо и частицы. */
    private void drawFlare(Canvas canvas, float w, float h, float p) {
        if (p < 0.30f) return;
        float local = Math.min(1f, (p - 0.30f) / 0.45f);
        float cx = w / 2f;
        float cy = h / 2f;

        float radius = h * (0.06f + local * 0.55f);
        fill.setShader(new RadialGradient(cx, cy, radius,
                Color.argb((int) (150 * (1f - local)), 16, 185, 129),
                Color.argb(0, 16, 185, 129), Shader.TileMode.CLAMP));
        canvas.drawCircle(cx, cy, radius, fill);
        fill.setShader(null);

        line.setColor(Color.argb((int) (220 * (1f - local)), 124, 255, 178));
        line.setStrokeWidth(2.4f * density);
        canvas.drawCircle(cx, cy, radius * 0.85f, line);

        int count = particles.length / 2;
        for (int i = 0; i < count; i++) {
            float angle = particles[i * 2] * (float) (Math.PI * 2);
            float speed = 0.35f + particles[i * 2 + 1] * 0.9f;
            float dist = radius * speed * 1.25f;
            float px = cx + (float) Math.cos(angle) * dist;
            float py = cy + (float) Math.sin(angle) * dist * 0.62f;
            fill.setColor(Color.argb((int) (200 * (1f - local)), 124, 255, 178));
            canvas.drawCircle(px, py, (1.8f + particles[i * 2 + 1] * 2.4f) * density, fill);
        }
    }

    /** Фаза 3: знак гибрида — зелёный круг с X и синяя дуга. */
    private void drawMark(Canvas canvas, float w, float h, float p) {
        if (p < 0.55f) return;
        float local = Math.min(1f, (p - 0.55f) / 0.35f);
        float cx = w / 2f;
        float cy = h * 0.47f;
        float r = h * 0.15f * (0.7f + local * 0.3f);
        int alpha = (int) (255 * local);

        fill.setColor(Color.argb(alpha, 16, 185, 129));
        canvas.drawCircle(cx, cy, r, fill);
        fill.setColor(Color.argb(alpha, 5, 7, 10));
        canvas.drawCircle(cx, cy, r * 0.80f, fill);

        line.setColor(Color.argb(alpha, 124, 255, 178));
        line.setStrokeWidth(3.4f * density);
        float d = r * 0.46f;
        canvas.drawLine(cx - d, cy - d, cx + d, cy + d, line);
        canvas.drawLine(cx + d, cy - d, cx - d, cy + d, line);

        line.setColor(Color.argb(alpha, 99, 217, 255));
        line.setStrokeWidth(3f * density);
        oval.set(cx - r * 0.55f, cy + r * 0.55f, cx + r * 0.55f, cy + r * 0.95f);
        canvas.drawArc(oval, 200f, 140f, false, line);
    }

    /** Финальная строка с названием и прогресс-точками. */
    private void drawTitle(Canvas canvas, float w, float h, float p) {
        if (p < 0.68f) return;
        float local = Math.min(1f, (p - 0.68f) / 0.25f);
        int alpha = (int) (255 * local);

        text.setColor(Color.argb(alpha, 242, 236, 223));
        text.setTextSize(24 * density);
        text.setLetterSpacing(0.18f + (1f - local) * 0.25f);
        text.setTextAlign(Paint.Align.CENTER);
        canvas.drawText("POCKET ONE", w / 2f, h * 0.76f, text);

        text.setColor(Color.argb((int) (170 * local), 169, 162, 148));
        text.setTextSize(11 * density);
        text.setLetterSpacing(0.22f);
        canvas.drawText("XMB  ×  GUIDE", w / 2f, h * 0.81f, text);
        text.setTextAlign(Paint.Align.LEFT);
        text.setLetterSpacing(0f);

        for (int i = 0; i < 3; i++) {
            float base = (p * 6f + i * 0.33f) % 1f;
            int a = (int) (200 * (1f - Math.abs(base - 0.5f) * 2f) * local);
            fill.setColor(Color.argb(Math.max(0, a), 90, 169, 230));
            canvas.drawCircle(w / 2f + (i - 1) * 16 * density, h * 0.87f, 3.4f * density, fill);
        }
    }
}
