package com.antiblock.app.ui;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.View;

import com.antiblock.app.util.Qr;

/**
 * QR-код на экране: белый лист с полями в 4 модуля, тёмные модули без
 * сглаживания (чтобы сканер видел чёткие границы).
 */
public final class QrView extends View {

    private static final int QUIET = 4;

    private final Paint paint = new Paint();
    private Qr.Matrix matrix;

    public QrView(Context context) {
        super(context);
        paint.setStyle(Paint.Style.FILL);
        paint.setAntiAlias(false);
    }

    public void setMatrix(Qr.Matrix value) {
        matrix = value;
        requestLayout();
        invalidate();
    }

    private int modules() {
        return matrix == null ? 1 : matrix.size + QUIET * 2;
    }

    @Override
    protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
        int width = MeasureSpec.getSize(widthMeasureSpec);
        int n = modules();
        int cell = Math.max(1, width / n);
        int size = cell * n;
        setMeasuredDimension(size, size);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        canvas.drawColor(Color.WHITE);
        if (matrix == null) return;
        int n = modules();
        float cell = getWidth() / (float) n;
        paint.setColor(Color.BLACK);
        for (int r = 0; r < matrix.size; r++) {
            for (int c = 0; c < matrix.size; c++) {
                if (!matrix.get(r, c)) continue;
                float left = (c + QUIET) * cell;
                float top = (r + QUIET) * cell;
                canvas.drawRect(left, top, left + cell, top + cell, paint);
            }
        }
    }
}
