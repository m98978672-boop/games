package com.pocketone.app.games;

import android.graphics.Canvas;

import java.util.ArrayList;
import java.util.List;

/** Змейка: свайп или тап по четверти экрана меняет направление. */
public class SnakeGame extends Game {

    private static final int COLS = 15;

    private final List<int[]> body = new ArrayList<>();
    private int rows;
    private float cell;
    private float originX;
    private float originY;
    private int dx = 1;
    private int dy;
    private int foodX;
    private int foodY;
    private float stepTimer;
    private float stepInterval = 0.16f;
    private int best;
    private float downX;
    private float downY;
    private boolean dragged;

    public SnakeGame() {
        super("snake", "Змейка", "аркада", "1", "solo");
    }

    @Override
    protected void onViewport() {
        float fieldTop = topPad() + dp(6);
        float fieldBottom = h - bottomPad();
        float fieldHeight = Math.max(dp(120), fieldBottom - fieldTop);
        cell = (w - dp(20)) / COLS;
        rows = Math.max(8, (int) (fieldHeight / cell));
        originX = (w - cell * COLS) / 2f;
        originY = fieldTop + (fieldHeight - cell * rows) / 2f;
    }

    @Override
    protected void onReset() {
        body.clear();
        int startX = COLS / 2;
        int startY = rows / 2;
        body.add(new int[]{startX, startY});
        body.add(new int[]{startX - 1, startY});
        body.add(new int[]{startX - 2, startY});
        dx = 1;
        dy = 0;
        stepTimer = 0;
        stepInterval = 0.16f;
        placeFood();
    }

    private void placeFood() {
        for (int attempt = 0; attempt < 400; attempt++) {
            int x = random.nextInt(COLS);
            int y = random.nextInt(rows);
            boolean busy = false;
            for (int[] part : body) {
                if (part[0] == x && part[1] == y) {
                    busy = true;
                    break;
                }
            }
            if (!busy) {
                foodX = x;
                foodY = y;
                return;
            }
        }
        foodX = 0;
        foodY = 0;
    }

    @Override
    public void update(float dt) {
        stepTimer += dt;
        if (stepTimer < stepInterval) return;
        stepTimer = 0;

        int[] head = body.get(0);
        int nextX = head[0] + dx;
        int nextY = head[1] + dy;

        if (nextX < 0 || nextY < 0 || nextX >= COLS || nextY >= rows) {
            over = true;
            return;
        }
        for (int i = 0; i < body.size() - 1; i++) {
            int[] part = body.get(i);
            if (part[0] == nextX && part[1] == nextY) {
                over = true;
                return;
            }
        }

        body.add(0, new int[]{nextX, nextY});
        if (nextX == foodX && nextY == foodY) {
            best = Math.max(best, body.size());
            stepInterval = Math.max(0.07f, stepInterval - 0.004f);
            placeFood();
        } else {
            body.remove(body.size() - 1);
        }
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float gridRight = originX + cell * COLS;
        float gridBottom = originY + cell * rows;

        paint.setColor(android.graphics.Color.argb(18, 43, 127, 255));
        canvas.drawRect(originX, originY, gridRight, gridBottom, paint);
        outline(canvas, originX, originY, gridRight, gridBottom, dp(10),
                android.graphics.Color.argb(70, 99, 217, 255), 1f);

        paint.setColor(color("#E2604F"));
        canvas.drawCircle(originX + (foodX + 0.5f) * cell, originY + (foodY + 0.5f) * cell,
                cell * 0.32f, paint);

        for (int i = 0; i < body.size(); i++) {
            int[] part = body.get(i);
            int alpha = Math.max(90, 255 - i * 4);
            paint.setColor(android.graphics.Color.argb(alpha,
                    i == 0 ? 242 : 124, i == 0 ? 236 : 255, i == 0 ? 223 : 178));
            float inset = cell * 0.09f;
            canvas.drawRoundRect(originX + part[0] * cell + inset,
                    originY + part[1] * cell + inset,
                    originX + (part[0] + 1) * cell - inset,
                    originY + (part[1] + 1) * cell - inset,
                    cell * 0.22f, cell * 0.22f, paint);
        }

        if (over) {
            centered(canvas, "змейка разбилась · длина " + body.size(),
                    h / 2f, dp(18), color("#E2604F"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase == DOWN) {
            downX = x;
            downY = y;
            dragged = false;
            return true;
        }
        if (phase == MOVE) {
            float deltaX = x - downX;
            float deltaY = y - downY;
            if (Math.abs(deltaX) > cell * 1.4f || Math.abs(deltaY) > cell * 1.4f) {
                if (Math.abs(deltaX) > Math.abs(deltaY)) turn(deltaX > 0 ? 1 : -1, 0);
                else turn(0, deltaY > 0 ? 1 : -1);
                downX = x;
                downY = y;
                dragged = true;
            }
            return true;
        }
        if (phase == UP && !dragged) {
            float centerX = originX + cell * COLS / 2f;
            float centerY = originY + cell * rows / 2f;
            if (Math.abs(x - centerX) > Math.abs(y - centerY)) turn(x > centerX ? 1 : -1, 0);
            else turn(0, y > centerY ? 1 : -1);
        }
        return true;
    }

    private void turn(int nextX, int nextY) {
        if (nextX == -dx && nextY == -dy) return;
        if (nextX == dx && nextY == dy) return;
        dx = nextX;
        dy = nextY;
    }

    @Override
    public String scoreLine() {
        return "длина " + body.size();
    }

    @Override
    public String hint() {
        return "свайп или тап по стороне экрана · яблоко = +1";
    }
}
