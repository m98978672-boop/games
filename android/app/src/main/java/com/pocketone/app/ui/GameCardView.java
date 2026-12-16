package com.pocketone.app.ui;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/**
 * Экран игры: аватарка, название, описание и кнопки «Открыть / Скачать», «Удалить», «Закрыть».
 * Всё рисуется на Canvas, текст переносится и обрезается, длинное описание прокручивается пальцем.
 */
public class GameCardView extends View {

    public interface Actions {
        void onPrimary();

        void onRemove();

        void onClose();
    }

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path clip = new Path();
    private final float density;
    private final RectF panel = new RectF();
    private final RectF primaryRect = new RectF();
    private final RectF removeRect = new RectF();
    private final RectF closeRect = new RectF();
    private final RectF cornerRect = new RectF();
    private final RectF descViewport = new RectF();
    private final RectF avatarRect = new RectF();
    private final List<String> lines = new ArrayList<>();

    private String title = "";
    private String meta = "";
    private String body = "";
    private String status = "";
    private Bitmap avatar;
    private boolean installed;
    private boolean busy;
    private float scroll;
    private float maxScroll;
    private float downY;
    private float startScroll;
    private int pressed = -1;
    private Actions actions;

    public GameCardView(Context context) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        stroke.setStyle(Paint.Style.STROKE);
        setFocusable(true);
    }

    public void setActions(Actions actions) {
        this.actions = actions;
    }

    public void setContent(String title, String body, String meta) {
        this.title = title == null ? "" : title;
        this.body = body == null ? "" : body;
        this.meta = meta == null ? "" : meta;
        scroll = 0;
        invalidate();
    }

    public void setAvatar(Bitmap bitmap) {
        avatar = bitmap;
        invalidate();
    }

    public void setState(boolean installed, boolean busy) {
        this.installed = installed;
        this.busy = busy;
        invalidate();
    }

    public void setStatus(String value) {
        status = value == null ? "" : value;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        float pad = 22 * density;

        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.parseColor("#05070A"));
        canvas.drawRect(0, 0, w, h, paint);
        for (int i = 0; i < 3; i++) {
            paint.setColor(Color.argb(20, 43, 127, 255));
            float y = h * (0.2f + i * 0.25f);
            canvas.drawRect(0, y, w, y + h * 0.08f, paint);
        }

        panel.set(pad, pad, w - pad, h - pad);
        paint.setColor(Color.argb(230, 12, 17, 24));
        canvas.drawRoundRect(panel, 20 * density, 20 * density, paint);
        stroke.setColor(Color.argb(90, 99, 217, 255));
        stroke.setStrokeWidth(1.2f * density);
        canvas.drawRoundRect(panel, 20 * density, 20 * density, stroke);

        float avatarSize = Math.min(h * 0.42f, w * 0.26f);
        avatarRect.set(panel.left + 18 * density, panel.top + 18 * density,
                panel.left + 18 * density + avatarSize, panel.top + 18 * density + avatarSize);
        drawAvatar(canvas, avatarRect);

        float textLeft = avatarRect.right + 18 * density;
        float textRight = panel.right - 18 * density;

        cornerRect.set(panel.right - 34 * density, panel.top + 14 * density,
                panel.right - 12 * density, panel.top + 36 * density);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(pressed == 2 ? 0xFFE2574C : Color.argb(120, 226, 87, 76));
        canvas.drawRoundRect(cornerRect, 8 * density, 8 * density, paint);
        text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        text.setColor(Color.parseColor("#FFF6F2"));
        text.setTextSize(13 * density);
        text.setTextAlign(Paint.Align.CENTER);
        canvas.drawText("✕", cornerRect.centerX(), cornerRect.centerY() + 4.5f * density, text);
        text.setTextAlign(Paint.Align.LEFT);

        text.setColor(Color.parseColor("#F2ECDF"));
        text.setTextSize(21 * density);
        text.setTextAlign(Paint.Align.LEFT);
        canvas.drawText(cut(title, text, textRight - textLeft - 30 * density), textLeft,
                panel.top + 46 * density, text);

        text.setColor(Color.parseColor("#63D9FF"));
        text.setTextSize(11.5f * density);
        canvas.drawText(cut(meta, text, textRight - textLeft), textLeft,
                panel.top + 68 * density, text);

        if (!status.isEmpty()) {
            text.setColor(busy ? Color.parseColor("#FFC857") : Color.parseColor("#7CFFB2"));
            text.setTextSize(11.5f * density);
            canvas.drawText(cut(status, text, textRight - textLeft), textLeft,
                    panel.top + 88 * density, text);
        }

        // кнопки
        float buttonTop = panel.bottom - 66 * density;
        float buttonHeight = 46 * density;
        float gap = 12 * density;
        float playWidth = Math.max(w * 0.26f, 190 * density);
        primaryRect.set(panel.left + 18 * density, buttonTop,
                panel.left + 18 * density + playWidth, buttonTop + buttonHeight);
        closeRect.set(panel.right - 18 * density - 110 * density, buttonTop,
                panel.right - 18 * density, buttonTop + buttonHeight);
        if (installed) {
            removeRect.set(closeRect.left - gap - 140 * density, buttonTop,
                    closeRect.left - gap, buttonTop + buttonHeight);
        } else {
            removeRect.setEmpty();
        }

        drawButton(canvas, primaryRect, installed ? "▶ Открыть" : "⤓ Скачать APK",
                installed ? 0xFF10B981 : 0xFF2B7FFF, pressed == 0);
        if (installed) {
            drawButton(canvas, removeRect, "Удалить", 0xFF7A2E2E, pressed == 1);
        }
        drawButton(canvas, closeRect, "Закрыть", 0xFF1B2A2E, pressed == 2);

        // описание
        float descTop = avatarRect.bottom + 18 * density;
        descViewport.set(textLeft, descTop, textRight, buttonTop - 12 * density);
        if (descViewport.height() < 20 * density) {
            descViewport.set(panel.left + 18 * density, descTop,
                    panel.right - 18 * density, buttonTop - 12 * density);
        }

        text.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        text.setTextSize(12.5f * density);
        text.setColor(Color.argb(215, 232, 226, 212));
        float lineHeight = 12.5f * density * 1.35f;
        wrap(body, descViewport.width());
        float contentHeight = lines.size() * lineHeight;
        maxScroll = Math.max(0, contentHeight - descViewport.height() + 6 * density);
        scroll = Math.max(0, Math.min(maxScroll, scroll));

        int save = canvas.save();
        clip.reset();
        clip.addRect(descViewport, Path.Direction.CW);
        canvas.clipPath(clip);
        float y = descViewport.top + lineHeight * 0.8f - scroll;
        for (String line : lines) {
            canvas.drawText(line, descViewport.left, y, text);
            y += lineHeight;
        }
        canvas.restoreToCount(save);

        if (maxScroll > 0) {
            text.setColor(Color.argb(120, 169, 162, 148));
            text.setTextSize(10 * density);
            text.setTextAlign(Paint.Align.RIGHT);
            canvas.drawText("тяните описание ↑↓", descViewport.right, buttonTop - 16 * density, text);
            text.setTextAlign(Paint.Align.LEFT);
        }
    }

    private void drawAvatar(Canvas canvas, RectF rect) {
        float radius = rect.width() / 2f;
        paint.setStyle(Paint.Style.FILL);
        if (avatar != null) {
            int save = canvas.save();
            clip.reset();
            clip.addCircle(rect.centerX(), rect.centerY(), radius, Path.Direction.CW);
            canvas.clipPath(clip);
            RectF dst = new RectF(rect);
            canvas.drawBitmap(avatar, null, dst, paint);
            canvas.restoreToCount(save);
        } else {
            paint.setColor(Color.argb(40, 242, 236, 223));
            canvas.drawCircle(rect.centerX(), rect.centerY(), radius, paint);
            text.setColor(Color.argb(160, 169, 162, 148));
            text.setTextAlign(Paint.Align.CENTER);
            text.setTextSize(radius * 0.7f);
            text.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
            canvas.drawText("?", rect.centerX(), rect.centerY() + radius * 0.28f, text);
            text.setTextAlign(Paint.Align.LEFT);
        }
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setColor(Color.argb(120, 99, 217, 255));
        stroke.setStrokeWidth(1.6f * density);
        canvas.drawCircle(rect.centerX(), rect.centerY(), radius - 1.5f * density, stroke);
    }

    private void drawButton(Canvas canvas, RectF rect, String label, int color, boolean active) {
        if (rect.isEmpty()) return;
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(color);
        paint.setAlpha(active ? 255 : 210);
        canvas.drawRoundRect(rect, 14 * density, 14 * density, paint);
        paint.setAlpha(255);
        text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        text.setColor(Color.parseColor("#F7F3E8"));
        text.setTextSize(13 * density);
        text.setTextAlign(Paint.Align.CENTER);
        canvas.drawText(label, rect.centerX(), rect.centerY() + 4.5f * density, text);
        text.setTextAlign(Paint.Align.LEFT);
    }

    private void wrap(String value, float maxWidth) {
        lines.clear();
        if (value == null || value.isEmpty()) return;
        text.setTextSize(12.5f * density);
        String[] words = value.split(" ");
        StringBuilder line = new StringBuilder();
        for (String word : words) {
            // слово шире строки — режем по символам, иначе текст вылезет за рамку
            while (text.measureText(word) > maxWidth && word.length() > 1) {
                int cut = word.length();
                while (cut > 1 && text.measureText(word.substring(0, cut)) > maxWidth) cut--;
                lines.add(word.substring(0, cut));
                word = word.substring(cut);
            }
            String candidate = line.length() == 0 ? word : line + " " + word;
            if (line.length() > 0 && text.measureText(candidate) > maxWidth) {
                lines.add(line.toString());
                line = new StringBuilder(word);
            } else {
                line = new StringBuilder(candidate);
            }
        }
        if (line.length() > 0) lines.add(line.toString());
    }

    private String cut(String value, Paint paint, float maxWidth) {
        if (value == null) return "";
        if (paint.measureText(value) <= maxWidth) return value;
        String ellipsis = "…";
        int length = value.length();
        while (length > 1 && paint.measureText(value.substring(0, length) + ellipsis) > maxWidth) {
            length--;
        }
        return value.substring(0, length) + ellipsis;
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downY = event.getY();
                startScroll = scroll;
                pressed = hit(event.getX(), event.getY());
                invalidate();
                return true;
            case MotionEvent.ACTION_MOVE:
                if (pressed < 0) {
                    scroll = Math.max(0, Math.min(maxScroll, startScroll + (downY - event.getY())));
                    invalidate();
                }
                return true;
            case MotionEvent.ACTION_UP:
                final int was = pressed;
                pressed = -1;
                invalidate();
                if (was >= 0 && hit(event.getX(), event.getY()) == was && actions != null) {
                    // выносим наружу: удаление вида во время обработки касания ломает очередь событий
                    post(() -> {
                        if (was == 0) actions.onPrimary();
                        else if (was == 1) actions.onRemove();
                        else actions.onClose();
                    });
                }
                return true;
            case MotionEvent.ACTION_CANCEL:
                pressed = -1;
                invalidate();
                return true;
            default:
                return super.onTouchEvent(event);
        }
    }

    private int hit(float x, float y) {
        if (cornerRect.contains(x, y)) return 2;
        if (primaryRect.contains(x, y)) return 0;
        if (installed && removeRect.contains(x, y)) return 1;
        if (closeRect.contains(x, y)) return 2;
        return -1;
    }
}
