package com.pocketone.app.ui;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.view.MotionEvent;
import android.view.View;
import android.view.animation.DecelerateInterpolator;

import java.util.ArrayList;
import java.util.List;

/**
 * «Гайд» в стиле Xbox: зелёная панель, выезжающая справа, плитки 2×N.
 * Открывается клавишей MENU, кнопкой ☰ или свайпом от правого края.
 */
public class GuideView extends View {

    public static final class Entry {
        public final String label;
        public final String glyph;
        public final Runnable action;

        public Entry(String label, String glyph, Runnable action) {
            this.label = label;
            this.glyph = glyph;
            this.action = action;
        }
    }

    private static final int GREEN = Color.parseColor("#10B981");
    private static final int LIME = Color.parseColor("#7CFFB2");
    private static final int INK = Color.parseColor("#F2ECDF");
    private static final int INK_DIM = Color.parseColor("#A9A294");

    private final List<Entry> entries = new ArrayList<>();
    private final List<RectF> hits = new ArrayList<>();
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint title = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint label = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF panel = new RectF();
    private final RectF tile = new RectF();
    private final float density;
    private float progress = 0f;
    private ValueAnimator animator;
    private boolean open = false;

    public GuideView(Context context) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        setVisibility(GONE);
        title.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        label.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        line.setStyle(Paint.Style.STROKE);
    }

    public void setEntries(List<Entry> data) {
        entries.clear();
        entries.addAll(data);
        invalidate();
    }

    public boolean isOpen() {
        return open;
    }

    public void open() {
        if (open) return;
        open = true;
        setVisibility(VISIBLE);
        animateTo(1f, null);
    }

    public void close() {
        if (!open) return;
        open = false;
        animateTo(0f, () -> setVisibility(GONE));
    }

    private void animateTo(float target, Runnable done) {
        if (animator != null) animator.cancel();
        animator = ValueAnimator.ofFloat(progress, target);
        animator.setDuration(260);
        animator.setInterpolator(new DecelerateInterpolator());
        animator.addUpdateListener(a -> {
            progress = (float) a.getAnimatedValue();
            invalidate();
        });
        animator.addListener(new android.animation.AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(android.animation.Animator animation) {
                if (done != null) done.run();
            }
        });
        animator.start();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        if (progress <= 0.01f) return;

        fill.setColor(Color.argb((int) (150 * progress), 0, 0, 0));
        fill.setShader(null);
        canvas.drawRect(0, 0, w, h, fill);

        float panelW = Math.min(w * 0.62f, 620 * density);
        float offset = (1f - progress) * panelW;
        panel.set(w - panelW + offset, 0, w + offset, h);

        fill.setShader(new LinearGradient(panel.left, 0, panel.right, h,
                Color.argb(246, 6, 24, 18), Color.argb(238, 4, 12, 20), Shader.TileMode.CLAMP));
        canvas.drawRect(panel, fill);
        fill.setShader(null);

        line.setColor(Color.argb(90, 16, 185, 129));
        line.setStrokeWidth(1.2f * density);
        canvas.drawLine(panel.left, 0, panel.left, h, line);

        title.setColor(LIME);
        title.setTextSize(17 * density);
        canvas.drawText("GUIDE", panel.left + 28 * density, 52 * density, title);

        title.setColor(INK_DIM);
        title.setTextSize(11.5f * density);
        canvas.drawText("POCKET ONE · гибрид XMB и Xbox", panel.left + 28 * density, 74 * density, title);

        int cols = panelW > 420 * density ? 2 : 1;
        float padding = 24 * density;
        float gap = 14 * density;
        float tileW = (panelW - padding * 2 - gap * (cols - 1)) / cols;
        float tileH = 76 * density;
        float startY = 100 * density;

        hits.clear();
        for (int i = 0; i < entries.size(); i++) {
            Entry entry = entries.get(i);
            int col = i % cols;
            int row = i / cols;
            float left = panel.left + padding + col * (tileW + gap);
            float top = startY + row * (tileH + gap);
            tile.set(left, top, left + tileW, top + tileH);
            hits.add(new RectF(tile));

            fill.setColor(Color.argb(60, 16, 185, 129));
            canvas.drawRoundRect(tile, 14 * density, 14 * density, fill);
            line.setColor(Color.argb(120, 124, 255, 178));
            line.setStrokeWidth(1f * density);
            canvas.drawRoundRect(tile, 14 * density, 14 * density, line);

            title.setColor(LIME);
            title.setTextSize(18 * density);
            canvas.drawText(entry.glyph, tile.left + 18 * density, tile.centerY() + 6 * density, title);

            label.setColor(INK);
            label.setTextSize(13.5f * density);
            canvas.drawText(entry.label, tile.left + 52 * density, tile.centerY() + 5 * density, label);
        }

        label.setColor(INK_DIM);
        label.setTextSize(11 * density);
        canvas.drawText("MENU / BACK — закрыть", panel.left + padding, h - 26 * density, label);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_UP) {
            float x = event.getX();
            float y = event.getY();
            if (!panel.contains(x, y)) {
                close();
                return true;
            }
            for (int i = 0; i < hits.size(); i++) {
                if (hits.get(i).contains(x, y)) {
                    Runnable action = entries.get(i).action;
                    close();
                    if (action != null) postDelayed(action, 120);
                    return true;
                }
            }
        }
        return true;
    }
}
