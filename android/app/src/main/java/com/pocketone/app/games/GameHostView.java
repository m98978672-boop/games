package com.pocketone.app.games;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;

/**
 * Полноэкранный хост для любой встроенной игры: цикл кадров, касания, возврат назад.
 */
public class GameHostView extends View {

    public interface ExitListener {
        void onExit();
    }

    private final Game game;
    private final Paint haze = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float density;
    private long last;
    private ExitListener exitListener;

    public GameHostView(Context context, Game game) {
        super(context);
        this.game = game;
        density = getResources().getDisplayMetrics().density;
        text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        setFocusable(true);
        setFocusableInTouchMode(true);
    }

    public Game game() {
        return game;
    }

    public void setExitListener(ExitListener listener) {
        this.exitListener = listener;
    }

    public void requestExit() {
        if (exitListener != null) exitListener.onExit();
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        super.onSizeChanged(width, height, oldWidth, oldHeight);
        game.setViewport(width, height, density);
        game.reset();
        last = SystemClock.uptimeMillis();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        long now = SystemClock.uptimeMillis();
        float dt = Math.min(0.05f, (now - last) / 1000f);
        last = now;
        if (!game.isOver()) game.update(dt);

        game.draw(canvas);

        haze.setStyle(Paint.Style.FILL);
        haze.setColor(Color.argb(160, 5, 7, 10));
        canvas.drawRect(0, 0, getWidth(), 44 * density, haze);

        text.setTextAlign(Paint.Align.LEFT);
        text.setColor(Color.parseColor("#F2ECDF"));
        text.setTextSize(15 * density);
        canvas.drawText(game.title, 18 * density, 29 * density, text);

        String score = game.scoreLine();
        if (score != null && !score.isEmpty()) {
            text.setTextAlign(Paint.Align.RIGHT);
            text.setColor(Color.parseColor("#63D9FF"));
            text.setTextSize(13 * density);
            canvas.drawText(score, getWidth() - 18 * density, 28 * density, text);
        }

        String hint = game.isOver()
                ? "игра окончена · тап — заново · BACK — выход"
                : game.hint();
        if (hint != null && !hint.isEmpty()) {
            haze.setColor(Color.argb(150, 5, 7, 10));
            canvas.drawRect(0, getHeight() - 36 * density, getWidth(), getHeight(), haze);
            text.setTextAlign(Paint.Align.LEFT);
            text.setColor(game.isOver()
                    ? Color.parseColor("#E2604F")
                    : Color.parseColor("#A9A294"));
            text.setTextSize(11 * density);
            canvas.drawText(hint, 18 * density, getHeight() - 13 * density, text);
        }

        postInvalidateOnAnimation();
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        int mask = event.getActionMasked();
        int phase = mask == MotionEvent.ACTION_DOWN ? Game.DOWN
                : (mask == MotionEvent.ACTION_UP || mask == MotionEvent.ACTION_CANCEL)
                ? Game.UP : Game.MOVE;

        if (game.isOver()) {
            if (phase == Game.DOWN) game.reset();
            invalidate();
            return true;
        }
        game.onPointer(phase, event.getX(), event.getY());
        invalidate();
        return true;
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            requestExit();
            return true;
        }
        return true;
    }
}
