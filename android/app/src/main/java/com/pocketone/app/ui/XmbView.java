package com.pocketone.app.ui;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.util.AttributeSet;
import android.view.MotionEvent;
import android.view.View;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Главный экран: горизонтальная «крестовина» PlayStation (XMB) + плитки и зелёный акцент Xbox.
 * Всё рисуется на Canvas — ни WebView, ни HTML, ни картинок из сети.
 */
public class XmbView extends View {

    public interface Callback {
        void onItemActivated(Category category, Item item);

        default void onGuideRequested() {
        }

        default void onUpdateTapped() {
        }
    }

    public static final class Item {
        public final String title;
        public final String subtitle;
        public final int accent;
        /** Настоящая аватарка игры, если её удалось достать. */
        public android.graphics.Bitmap art;
        public final Object tag;
        public final boolean toggleOn;
        /** см. Icons.*: иконка карточки */
        public final int icon;
        /** 0 — просто запуск, 1 — «Открыть», 2 — «Скачать» */
        public final int action;

        public Item(String title, String subtitle, int accent, Object tag) {
            this(title, subtitle, accent, tag, false, 0, 1);
        }

        public Item(String title, String subtitle, int accent, Object tag, boolean toggleOn) {
            this(title, subtitle, accent, tag, toggleOn, 0, 1);
        }

        public Item(String title, String subtitle, int accent, Object tag, boolean toggleOn,
                    int icon, int action) {
            this.title = title;
            this.subtitle = subtitle;
            this.accent = accent;
            this.tag = tag;
            this.toggleOn = toggleOn;
            this.icon = icon;
            this.action = action;
        }
    }

    public static final class Category {
        public final String title;
        public final int icon;
        public final List<Item> items = new ArrayList<>();
        public String summary;

        public Category(String title) {
            this(title, 0);
        }

        public Category(String title, int icon) {
            this.title = title;
            this.icon = icon;
        }
    }

    private static final int PS_BLUE = Color.parseColor("#2B7FFF");
    private static final int PS_CYAN = Color.parseColor("#63D9FF");
    private static final int XB_GREEN = Color.parseColor("#10B981");
    private static final int XB_LIME = Color.parseColor("#7CFFB2");
    private static final int INK = Color.parseColor("#F2ECDF");
    private static final int INK_DIM = Color.parseColor("#A9A294");
    private static final int BG = Color.parseColor("#05070A");

    private final List<Category> categories = new ArrayList<>();
    private int categoryIndex = 0;
    private int itemIndex = 0;

    private float scrollOffset = 0f;
    private float density;
    private boolean animating = true;

    private Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Paint textBold = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Path wavePath = new Path();
    private Path badgePath = new Path();
    private RectF cardRect = new RectF();
    private RectF tmpRect = new RectF();
    private Shader background;
    private final SimpleDateFormat clock = new SimpleDateFormat("HH:mm", Locale.getDefault());
    private final List<RectF> itemHit = new ArrayList<>();
    private final List<RectF> categoryHit = new ArrayList<>();
    private RectF updateHit;

    private String message;
    private long messageUntil;
    private String updateText;
    private String downloadTitle;
    private String downloadStage;
    private int downloadPercent = -1;
    private String downloadDone;
    private Callback callback;

    public XmbView(Context context) {
        this(context, null);
    }

    public XmbView(Context context, AttributeSet attrs) {
        super(context, attrs);
        density = getResources().getDisplayMetrics().density;
        setFocusable(true);
        setFocusableInTouchMode(true);
        text.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        textBold.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
    }

    public void setCallback(Callback callback) {
        this.callback = callback;
    }

    /** Перестроить список, по возможности оставив курсор на том же пункте. */
    public void setCategoriesKeepingPosition(List<Category> data) {
        Object tag = null;
        String title = null;
        Item current = currentItem();
        if (current != null) {
            tag = current.tag;
            title = current.title;
        }
        int keepCategory = categoryIndex;
        setCategories(data);
        categoryIndex = Math.max(0, Math.min(categories.size() - 1, keepCategory));
        Category category = currentCategory();
        if (category == null) return;
        for (int i = 0; i < category.items.size(); i++) {
            Item candidate = category.items.get(i);
            boolean sameTag = tag != null && tag.equals(candidate.tag);
            boolean sameTitle = title != null && title.equals(candidate.title);
            if (sameTag || sameTitle) {
                itemIndex = i;
                break;
            }
        }
        itemIndex = Math.max(0, Math.min(itemIndex, Math.max(0, category.items.size() - 1)));
        invalidate();
    }

    public void setCategories(List<Category> data) {
        categories.clear();
        categories.addAll(data);
        categoryIndex = Math.min(categoryIndex, Math.max(0, categories.size() - 1));
        itemIndex = 0;
        scrollOffset = 0f;
        invalidate();
    }

    public Category currentCategory() {
        if (categories.isEmpty()) return null;
        return categories.get(Math.max(0, Math.min(categoryIndex, categories.size() - 1)));
    }

    public Item currentItem() {
        Category category = currentCategory();
        if (category == null || category.items.isEmpty()) return null;
        return category.items.get(Math.max(0, Math.min(itemIndex, category.items.size() - 1)));
    }

    public void setCategoryIndex(int index) {
        if (categories.isEmpty()) return;
        int clamped = Math.max(0, Math.min(categories.size() - 1, index));
        if (clamped == categoryIndex) return;
        categoryIndex = clamped;
        itemIndex = 0;
        scrollOffset = 0f;
        invalidate();
    }

    public void moveVertical(int dir) {
        if (categories.isEmpty()) return;
        categoryIndex = (categoryIndex + dir + categories.size()) % categories.size();
        itemIndex = 0;
        scrollOffset = 0f;
        invalidate();
    }

    public void moveHorizontal(int dir) {
        Category category = currentCategory();
        if (category == null || category.items.isEmpty()) return;
        itemIndex = Math.max(0, Math.min(category.items.size() - 1, itemIndex + dir));
        invalidate();
    }

    public void activate() {
        Category category = currentCategory();
        Item item = currentItem();
        if (category == null || item == null || callback == null) return;
        callback.onItemActivated(category, item);
    }

    /** Плашка загрузки: название, стадия и процент (–1 — полоска бежит сама). */
    public void setDownload(String title, String stage, int percent) {
        downloadTitle = title;
        downloadStage = stage;
        downloadPercent = percent;
        downloadDone = null;
        invalidate();
    }

    public void finishDownload(String title, String stage) {
        downloadTitle = title;
        downloadStage = stage;
        downloadPercent = 100;
        downloadDone = "готово";
        invalidate();
        postDelayed(this::clearDownload, 2600);
    }

    public void clearDownload() {
        downloadTitle = null;
        downloadStage = null;
        downloadDone = null;
        downloadPercent = -1;
        invalidate();
    }

    public boolean hasDownload() {
        return downloadTitle != null;
    }

    public void showMessage(String value) {
        message = value;
        messageUntil = SystemClock.uptimeMillis() + 2800;
        invalidate();
    }

    public void setUpdateBanner(String version) {
        updateText = version;
        invalidate();
    }

    public void clearUpdateBanner() {
        updateText = null;
        updateHit = null;
        invalidate();
    }

    public void refresh() {
        invalidate();
    }

    // ------------------------------------------------------------------ отрисовка

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        background = new LinearGradient(0, 0, w * 0.6f, h, BG, Color.parseColor("#0A1220"), Shader.TileMode.CLAMP);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        float t = SystemClock.uptimeMillis() / 1000f;

        drawBackground(canvas, w, h, t);
        drawTopBar(canvas, w, h);
        drawCategories(canvas, w, h);
        drawItems(canvas, w, h, t);
        drawHints(canvas, w, h);
        drawDownload(canvas, w, h);
        drawMessage(canvas, w, h);

        if (animating) postInvalidateOnAnimation();
    }

    private void drawBackground(Canvas canvas, float w, float h, float t) {
        fill.setShader(background);
        fill.setAlpha(255);
        canvas.drawRect(0, 0, w, h, fill);
        fill.setShader(null);

        int[] colors = {PS_BLUE, PS_CYAN, XB_GREEN, XB_LIME};
        for (int i = 0; i < 4; i++) {
            wavePath.reset();
            float baseY = h * (0.36f + i * 0.10f);
            float amp = h * (0.035f + i * 0.012f);
            float phase = t * (0.30f + i * 0.12f) + i * 1.9f;
            wavePath.moveTo(-w * 0.1f, h);
            int steps = 64;
            for (int s = 0; s <= steps; s++) {
                float x = -w * 0.1f + (w * 1.2f) * s / steps;
                float y = baseY + (float) Math.sin(x / (w * 0.42f) + phase) * amp
                        + (float) Math.sin(x / (w * 0.17f) - phase * 1.4f) * amp * 0.35f;
                wavePath.lineTo(x, y);
            }
            wavePath.lineTo(w * 1.1f, h);
            wavePath.close();

            int base = colors[i];
            int top = Color.argb(i == 2 ? 120 : 90, Color.red(base), Color.green(base), Color.blue(base));
            fill.setShader(new LinearGradient(0, baseY - amp, 0, h,
                    top, Color.argb(0, Color.red(base), Color.green(base), Color.blue(base)),
                    Shader.TileMode.CLAMP));
            canvas.drawPath(wavePath, fill);
            fill.setShader(null);
        }
    }

    private void drawTopBar(Canvas canvas, float w, float h) {
        float pad = 16 * density;
        float barH = 44 * density;
        tmpRect.set(pad, pad, w - pad, pad + barH);
        fill.setColor(Color.argb(140, 8, 12, 18));
        canvas.drawRoundRect(tmpRect, barH / 2f, barH / 2f, fill);
        line.setColor(Color.argb(60, 242, 236, 223));
        line.setStrokeWidth(1f * density);
        canvas.drawRoundRect(tmpRect, barH / 2f, barH / 2f, line);

        textBold.setColor(INK);
        textBold.setTextSize(15 * density);
        canvas.drawText("POCKET ONE", pad + 18 * density, pad + barH * 0.62f, textBold);

        text.setColor(INK_DIM);
        text.setTextSize(11 * density);
        canvas.drawText("XMB × GUIDE", pad + 18 * density + textBold.measureText("POCKET ONE") + 12 * density,
                pad + barH * 0.62f, text);

        String time = clock.format(new Date());
        text.setColor(INK_DIM);
        text.setTextSize(13 * density);
        float timeW = text.measureText(time);
        canvas.drawText(time, w - pad - 92 * density - timeW, pad + barH * 0.62f, text);

        // зелёная «плитка гайда» — стиль Xbox
        float gx = w - pad - 84 * density;
        tmpRect.set(gx, pad + 8 * density, w - pad - 12 * density, pad + barH - 8 * density);
        fill.setColor(Color.argb(48, 16, 185, 129));
        canvas.drawRoundRect(tmpRect, tmpRect.height() / 2f, tmpRect.height() / 2f, fill);
        textBold.setColor(XB_LIME);
        textBold.setTextSize(11.5f * density);
        canvas.drawText("☰  GUIDE", gx + 12 * density, pad + barH * 0.62f, textBold);

        if (updateText != null) {
            float bw = 250 * density;
            updateHit = new RectF(w - pad - bw, pad + barH + 10 * density, w - pad, pad + barH + 46 * density);
            fill.setColor(Color.argb(216, 16, 185, 129));
            canvas.drawRoundRect(updateHit, 18 * density, 18 * density, fill);
            textBold.setColor(Color.parseColor("#04231A"));
            textBold.setTextSize(12 * density);
            canvas.drawText("↓ Обновление " + updateText + " — установить",
                    updateHit.left + 14 * density, updateHit.centerY() + 4 * density, textBold);
        }
    }

    private void drawCategories(Canvas canvas, float w, float h) {
        categoryHit.clear();
        if (categories.isEmpty()) return;
        float colX = w * 0.05f;
        float colW = w * 0.21f;
        float rowH = h * 0.118f;
        float totalH = rowH * categories.size();
        float startY = (h - totalH) / 2f + rowH * 0.12f;

        for (int i = 0; i < categories.size(); i++) {
            Category category = categories.get(i);
            boolean selected = i == categoryIndex;
            float top = startY + i * rowH;
            RectF hit = new RectF(colX - 8 * density, top, colX + colW, top + rowH - 6 * density);
            categoryHit.add(hit);

            if (selected) {
                fill.setColor(Color.argb(120, 43, 127, 255));
                canvas.drawRoundRect(hit, 14 * density, 14 * density, fill);
                fill.setColor(Color.argb(200, 99, 217, 255));
                canvas.drawRect(hit.left, hit.top + 12 * density, hit.left + 3 * density,
                        hit.bottom - 12 * density, fill);
            }

            float iconR = 9 * density;
            float iconX = hit.left + 15 * density + iconR;
            Icons.draw(canvas, category.icon == 0 ? Icons.CAT_GAMES : category.icon,
                    iconX, hit.centerY(), iconR,
                    selected ? PS_CYAN : Color.argb(160, 169, 162, 148), fill, line);

            textBold.setColor(selected ? INK : INK_DIM);
            textBold.setTextSize((selected ? 16.5f : 13.5f) * density);
            canvas.drawText(category.title, iconX + iconR + 10 * density,
                    hit.centerY() + 5 * density, textBold);

            text.setColor(selected ? PS_CYAN : Color.argb(90, 169, 162, 148));
            text.setTextSize(11 * density);
            String count = category.items.isEmpty() ? "" : String.valueOf(category.items.size());
            float cw = text.measureText(count);
            canvas.drawText(count, hit.right - 14 * density - cw, hit.centerY() + 4 * density, text);
        }
    }

    private void drawItems(Canvas canvas, float w, float h, float t) {
        itemHit.clear();
        Category category = currentCategory();
        if (category == null) return;

        if (category.items.isEmpty()) {
            text.setColor(INK_DIM);
            text.setTextSize(15 * density);
            canvas.drawText("Пусто — добавьте игры или папку в настройках", w * 0.34f, h * 0.55f, text);
            return;
        }

        float focusX = w * 0.40f;
        float itemW = Math.min(w * 0.21f, h * 0.30f);
        float itemH = itemW * 1.22f;
        float gap = itemW * 0.10f;
        float step = itemW + gap;

        float target = itemIndex * step;
        scrollOffset += (target - scrollOffset) * 0.18f;
        if (Math.abs(target - scrollOffset) < 0.5f) scrollOffset = target;

        float centerY = h * 0.54f;
        for (int i = 0; i < category.items.size(); i++) {
            Item item = category.items.get(i);
            float left = focusX - scrollOffset + i * step;
            if (left + itemW < -itemW || left > w + itemW) continue;

            float scale = i == itemIndex ? 1f : 0.87f;
            float cw = itemW * scale;
            float ch = itemH * scale;
            float cx = left + (itemW - cw) / 2f;
            float cy = centerY - ch / 2f + (i == itemIndex ? -(4 * density) : 0);

            cardRect.set(cx, cy, cx + cw, cy + ch);
            itemHit.add(new RectF(cardRect));

            fill.setColor(Color.argb(i == itemIndex ? 240 : 190, 14, 19, 26));
            canvas.drawRoundRect(cardRect, 16 * density, 16 * density, fill);

            int accent = item.accent == 0 ? (i % 2 == 0 ? PS_BLUE : XB_GREEN) : item.accent;
            line.setStrokeWidth((i == itemIndex ? 2.2f : 1f) * density);
            line.setColor(i == itemIndex ? withAlpha(accent, 235) : withAlpha(accent, 70));
            canvas.drawRoundRect(cardRect, 16 * density, 16 * density, line);

            // «иконка»: круг с первой буквой
            float iconR = cw * 0.17f;
            float iconX = cardRect.centerX();
            float iconY = cardRect.top + ch * 0.34f;
            fill.setColor(withAlpha(accent, i == itemIndex ? 80 : 40));
            canvas.drawCircle(iconX, iconY, iconR, fill);
            line.setColor(withAlpha(accent, 190));
            line.setStrokeWidth(1.4f * density);
            canvas.drawCircle(iconX, iconY, iconR, line);

            if (item.art != null) {
                int artSave = canvas.save();
                badgePath.reset();
                badgePath.addCircle(iconX, iconY, iconR, Path.Direction.CW);
                canvas.clipPath(badgePath);
                tmpRect.set(iconX - iconR, iconY - iconR, iconX + iconR, iconY + iconR);
                fill.setAlpha(i == itemIndex ? 255 : 210);
                canvas.drawBitmap(item.art, null, tmpRect, fill);
                fill.setAlpha(255);
                canvas.restoreToCount(artSave);
            } else {
                Icons.draw(canvas, item.icon == 0 ? Icons.GAME : item.icon,
                        iconX, iconY, iconR * 0.62f,
                        withAlpha(accent, i == itemIndex ? 235 : 155), fill, line);
            }

            int saveCount = canvas.save();
            canvas.clipRect(cardRect.left + 2 * density, cardRect.top + ch * 0.55f,
                    cardRect.right - 2 * density, cardRect.bottom - 2 * density);

            textBold.setColor(INK);
            textBold.setTextSize(cw * 0.105f);
            drawWrapped(canvas, item.title, cardRect.left + cw * 0.1f, cardRect.top + ch * 0.66f,
                    cw * 0.8f, cw * 0.105f * 1.15f, 2, textBold);

            text.setColor(INK_DIM);
            text.setTextSize(cw * 0.082f);
            drawWrapped(canvas, item.subtitle, cardRect.left + cw * 0.1f, cardRect.top + ch * 0.88f,
                    cw * 0.8f, cw * 0.082f * 1.2f, 1, text);
            canvas.restoreToCount(saveCount);

            if (item.action != 0) {
                float br = cw * 0.075f;
                float bx = cardRect.right - br * 1.8f;
                float by = cardRect.bottom - br * 1.8f;
                fill.setColor(withAlpha(item.action == 2 ? XB_GREEN : PS_CYAN,
                        i == itemIndex ? 240 : 170));
                canvas.drawCircle(bx, by, br, fill);
                if (item.action == 2) {
                    line.setStyle(Paint.Style.STROKE);
                    line.setColor(Color.argb(240, 5, 7, 10));
                    line.setStrokeWidth(br * 0.24f);
                    canvas.drawLine(bx, by - br * 0.45f, bx, by + br * 0.2f, line);
                    canvas.drawLine(bx - br * 0.32f, by - br * 0.08f, bx, by + br * 0.32f, line);
                    canvas.drawLine(bx + br * 0.32f, by - br * 0.08f, bx, by + br * 0.32f, line);
                } else {
                    badgePath.reset();
                    badgePath.moveTo(bx - br * 0.25f, by - br * 0.38f);
                    badgePath.lineTo(bx + br * 0.45f, by);
                    badgePath.lineTo(bx - br * 0.25f, by + br * 0.38f);
                    badgePath.close();
                    fill.setColor(Color.argb(240, 5, 7, 10));
                    canvas.drawPath(badgePath, fill);
                }
            }

            if (item.toggleOn) {
                tmpRect.set(cardRect.right - cw * 0.16f, cardRect.top + ch * 0.06f,
                        cardRect.right - cw * 0.06f, cardRect.top + ch * 0.12f);
                fill.setColor(withAlpha(XB_GREEN, 220));
                canvas.drawRoundRect(tmpRect, tmpRect.height() / 2f, tmpRect.height() / 2f, fill);
            }
        }

        // подпись категории и позиция — как в XMB
        text.setColor(Color.argb(120, 242, 236, 223));
        text.setTextSize(11 * density);
        canvas.drawText(category.title.toUpperCase(Locale.getDefault()) + "  ·  " +
                        (itemIndex + 1) + " / " + category.items.size(),
                w * 0.05f, h - 58 * density, text);

        if (category.summary != null) {
            text.setColor(Color.argb(170, 124, 255, 178));
            text.setTextSize(11 * density);
            text.setTextAlign(Paint.Align.RIGHT);
            canvas.drawText(cutToWidth(category.summary, text, w * 0.52f),
                    w - 40 * density, h - 58 * density, text);
            text.setTextAlign(Paint.Align.LEFT);
        }
    }

    private void drawHints(Canvas canvas, float w, float h) {
        text.setColor(Color.argb(120, 169, 162, 148));
        text.setTextSize(11 * density);
        text.setTextAlign(Paint.Align.CENTER);
        canvas.drawText("◀ ▶ предмет   ▲ ▼ категория   ENTER запуск   ☰ гайд   BACK выход",
                w / 2f, h - 22 * density, text);
        text.setTextAlign(Paint.Align.LEFT);
    }

    private void drawDownload(Canvas canvas, float w, float h) {
        if (downloadTitle == null) return;
        float barW = Math.min(w * 0.62f, 420 * density);
        float barH = 62 * density;
        float left = (w - barW) / 2f;
        float top = h - 150 * density;
        tmpRect.set(left, top, left + barW, top + barH);

        fill.setColor(Color.argb(238, 9, 15, 21));
        canvas.drawRoundRect(tmpRect, 16 * density, 16 * density, fill);
        line.setStrokeWidth(1.2f * density);
        line.setColor(Color.argb(downloadDone != null ? 200 : 120,
                downloadDone != null ? 16 : 99,
                downloadDone != null ? 185 : 217,
                downloadDone != null ? 129 : 255));
        canvas.drawRoundRect(tmpRect, 16 * density, 16 * density, line);

        textBold.setColor(INK);
        textBold.setTextSize(12.5f * density);
        textBold.setTextAlign(Paint.Align.LEFT);
        canvas.drawText(cutToWidth(downloadTitle, textBold, barW - 120 * density),
                tmpRect.left + 16 * density, tmpRect.top + 24 * density, textBold);

        text.setColor(downloadDone != null ? Color.parseColor("#7CFFB2")
                : Color.parseColor("#63D9FF"));
        text.setTextSize(11 * density);
        text.setTextAlign(Paint.Align.RIGHT);
        String stage = downloadStage == null ? "" : downloadStage;
        if (downloadPercent >= 0) stage = stage + "  " + downloadPercent + "%";
        canvas.drawText(cutToWidth(stage, text, barW * 0.5f),
                tmpRect.right - 16 * density, tmpRect.top + 23 * density, text);
        text.setTextAlign(Paint.Align.LEFT);

        float trackLeft = tmpRect.left + 16 * density;
        float trackRight = tmpRect.right - 16 * density;
        float trackTop = tmpRect.bottom - 22 * density;
        float trackHeight = 7 * density;
        tmpRect.set(trackLeft, trackTop, trackRight, trackTop + trackHeight);
        fill.setColor(Color.argb(60, 242, 236, 223));
        canvas.drawRoundRect(tmpRect, trackHeight / 2f, trackHeight / 2f, fill);

        if (downloadPercent >= 0) {
            float fillRight = trackLeft + (trackRight - trackLeft) * Math.min(100, downloadPercent) / 100f;
            tmpRect.set(trackLeft, trackTop, Math.max(trackLeft + trackHeight, fillRight),
                    trackTop + trackHeight);
        } else {
            // «бегущая» полоска, пока прогресс неизвестен
            float t = (SystemClock.uptimeMillis() % 1400) / 1400f;
            float segment = (trackRight - trackLeft) * 0.28f;
            float start = trackLeft + (trackRight - trackLeft + segment) * t - segment;
            tmpRect.set(Math.max(trackLeft, start), trackTop,
                    Math.min(trackRight, start + segment), trackTop + trackHeight);
        }
        fill.setColor(Color.parseColor(downloadDone != null ? "#10B981" : "#63D9FF"));
        canvas.drawRoundRect(tmpRect, trackHeight / 2f, trackHeight / 2f, fill);

        postInvalidateOnAnimation();
    }

    private void drawMessage(Canvas canvas, float w, float h) {
        if (message == null || SystemClock.uptimeMillis() > messageUntil) return;
        // меряем тем же шрифтом, которым рисуем, и переносим длинный текст
        textBold.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        textBold.setTextSize(12.5f * density);
        float maxWidth = w * 0.84f - 40 * density;
        java.util.List<String> lines2 = new java.util.ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (String word : message.split(" ")) {
            String candidate = current.length() == 0 ? word : current + " " + word;
            if (current.length() > 0 && textBold.measureText(candidate) > maxWidth) {
                lines2.add(current.toString());
                current = new StringBuilder(word);
            } else {
                current = new StringBuilder(candidate);
            }
        }
        if (current.length() > 0) lines2.add(current.toString());
        if (lines2.size() > 3) {
            lines2 = new java.util.ArrayList<>(lines2.subList(0, 3));
            lines2.set(2, cutToWidth(lines2.get(2) + "…", textBold, maxWidth));
        }

        float widest = 0f;
        for (String line2 : lines2) widest = Math.max(widest, textBold.measureText(line2));
        float bw = Math.min(w * 0.86f, widest + 40 * density);
        float lineHeight = 12.5f * density * 1.35f;
        float bh = lines2.size() * lineHeight + 18 * density;
        float lift = downloadTitle == null ? 0f : 82 * density;   // плашка загрузки снизу
        tmpRect.set((w - bw) / 2f, h - 68 * density - lift - bh,
                (w + bw) / 2f, h - 68 * density - lift);

        fill.setColor(Color.argb(225, 10, 16, 22));
        canvas.drawRoundRect(tmpRect, 20 * density, 20 * density, fill);
        line.setColor(Color.argb(90, 99, 217, 255));
        line.setStrokeWidth(1f * density);
        canvas.drawRoundRect(tmpRect, 20 * density, 20 * density, line);

        textBold.setColor(INK);
        textBold.setTextAlign(Paint.Align.CENTER);
        float y = tmpRect.top + 14 * density;
        for (String line2 : lines2) {
            canvas.drawText(line2, w / 2f, y + 4 * density, textBold);
            y += lineHeight;
        }
        textBold.setTextAlign(Paint.Align.LEFT);
    }

    private void drawWrapped(Canvas canvas, String value, float x, float y, float maxW,
                             float lineH, int maxLines, Paint paint) {
        if (value == null) return;
        String[] words = value.split(" ");
        int index = 0;
        int drawn = 0;
        float cursor = y;
        while (index < words.length && drawn < maxLines) {
            StringBuilder line = new StringBuilder();
            while (index < words.length) {
                String candidate = line.length() == 0 ? words[index] : line + " " + words[index];
                if (line.length() > 0 && paint.measureText(candidate) > maxW) break;
                line = new StringBuilder(candidate);
                index++;
            }
            boolean more = index < words.length;
            String text = cutToWidth(line.toString(), paint, maxW);
            if (more && drawn == maxLines - 1) text = cutToWidth(line + "…", paint, maxW);
            canvas.drawText(text, x, cursor, paint);
            drawn++;
            cursor += lineH;
        }
    }

    /** Обрезает строку по ширине и ставит многоточие, чтобы текст не вылезал из рамки. */
    private static String cutToWidth(String value, Paint paint, float maxW) {
        if (value == null) return "";
        if (maxW <= 0 || paint.measureText(value) <= maxW) return value;
        String ellipsis = "…";
        int length = value.length();
        while (length > 1 && paint.measureText(value.substring(0, length) + ellipsis) > maxW) {
            length--;
        }
        return value.substring(0, length) + ellipsis;
    }


    private static int withAlpha(int color, int alpha) {
        return Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color));
    }

    // ------------------------------------------------------------------ ввод

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_DOWN) {
            startX = event.getX();
            startY = event.getY();
            return true;
        }
        if (event.getAction() == MotionEvent.ACTION_UP) {
            float dx = event.getX() - startX;
            float dy = event.getY() - startY;
            float slop = 36 * density;

            if (updateHit != null && updateHit.contains(event.getX(), event.getY()) && callback != null) {
                callback.onUpdateTapped();
                return true;
            }

            if (Math.abs(dx) > slop && Math.abs(dx) > Math.abs(dy)) {
                moveHorizontal(dx < 0 ? 1 : -1);
                return true;
            }
            if (Math.abs(dy) > slop && Math.abs(dy) > Math.abs(dx)) {
                moveVertical(dy < 0 ? 1 : -1);
                return true;
            }

            for (int i = 0; i < itemHit.size(); i++) {
                if (itemHit.get(i).contains(event.getX(), event.getY())) {
                    // одно касание = выбор И запуск, как в обычном телефоне
                    itemIndex = i;
                    invalidate();
                    activate();
                    return true;
                }
            }
            for (int i = 0; i < categoryHit.size(); i++) {
                if (categoryHit.get(i).contains(event.getX(), event.getY())) {
                    categoryIndex = i;
                    itemIndex = 0;
                    scrollOffset = 0f;
                    invalidate();
                    return true;
                }
            }
            return true;
        }
        return super.onTouchEvent(event);
    }

    private float startX;
    private float startY;
}
