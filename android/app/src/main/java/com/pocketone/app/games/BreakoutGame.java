package com.pocketone.app.games;

import android.graphics.Canvas;

/** Арканоид: платформа ходит за пальцем, сбиваем кирпичи. */
public class BreakoutGame extends Game {

    private static final int COLS = 8;
    private static final int ROWS = 5;

    private final boolean[][] bricks = new boolean[COLS][ROWS];
    private float paddleX;
    private float ballX;
    private float ballY;
    private float vx;
    private float vy;
    private float brickTop;
    private float brickSize;
    private int lives = 3;
    private int score;

    public BreakoutGame() {
        super("breakout", "Арканоид", "аркада", "1", "solo");
    }

    @Override
    protected void onViewport() {
        brickSize = (w - dp(24)) / COLS;
        brickTop = topPad() + dp(16);
    }

    @Override
    protected void onReset() {
        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) bricks[x][y] = true;
        }
        lives = 3;
        score = 0;
        paddleX = w / 2f;
        serve();
    }

    private void serve() {
        ballX = w / 2f;
        ballY = h * 0.62f;
        vx = (random.nextBoolean() ? 1 : -1) * w * 0.55f;
        vy = -h * 0.5f;
    }

    @Override
    public void update(float dt) {
        ballX += vx * dt;
        ballY += vy * dt;

        float radius = dp(7);
        if (ballX < radius) {
            ballX = radius;
            vx = Math.abs(vx);
        }
        if (ballX > w - radius) {
            ballX = w - radius;
            vx = -Math.abs(vx);
        }
        if (ballY < topPad() + radius) {
            ballY = topPad() + radius;
            vy = Math.abs(vy);
        }

        float paddleY = h - bottomPad() - dp(24);
        float halfPaddle = dp(52);
        if (ballY > paddleY - radius && ballY < paddleY + dp(20) && Math.abs(ballX - paddleX) < halfPaddle) {
            ballY = paddleY - radius;
            vy = -Math.abs(vy);
            vx += (ballX - paddleX) * 1.4f;
        }

        hitBricks();

        if (ballY > h) {
            lives--;
            if (lives <= 0) over = true;
            else serve();
        }

        boolean all = true;
        for (int x = 0; x < COLS && all; x++) {
            for (int y = 0; y < ROWS; y++) {
                if (bricks[x][y]) {
                    all = false;
                    break;
                }
            }
        }
        if (all) over = true;
    }

    private void hitBricks() {
        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) {
                if (!bricks[x][y]) continue;
                float left = dp(12) + x * brickSize;
                float top = brickTop + y * brickSize * 0.42f;
                float right = left + brickSize - dp(4);
                float bottom = top + brickSize * 0.34f;
                if (ballX > left && ballX < right && ballY > top && ballY < bottom) {
                    bricks[x][y] = false;
                    score += 10;
                    vy = -vy;
                    return;
                }
            }
        }
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        int[] palette = {0xFF63D9FF, 0xFF7CFFB2, 0xFFF2ECDF, 0xFFFFC857, 0xFFE2604F};
        for (int y = 0; y < ROWS; y++) {
            for (int x = 0; x < COLS; x++) {
                if (!bricks[x][y]) continue;
                float left = dp(12) + x * brickSize;
                float top = brickTop + y * brickSize * 0.42f;
                box(canvas, left, top, left + brickSize - dp(4), top + brickSize * 0.34f,
                        dp(4), palette[y % palette.length]);
            }
        }

        float paddleY = h - bottomPad() - dp(24);
        box(canvas, paddleX - dp(52), paddleY, paddleX + dp(52), paddleY + dp(12), dp(6),
                color("#F2ECDF"));

        paint.setColor(color("#05070A"));
        paint.setStyle(android.graphics.Paint.Style.FILL);
        paint.setColor(android.graphics.Color.argb(60, 124, 255, 178));
        canvas.drawCircle(ballX, ballY, dp(11), paint);
        paint.setColor(color("#7CFFB2"));
        canvas.drawCircle(ballX, ballY, dp(6), paint);

        if (over) {
            centered(canvas, score > 0 ? "кирпичи кончились · " + score + " очков"
                    : "мяч упал · " + score + " очков", h / 2f, dp(18), color("#F2ECDF"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        paddleX = Math.max(dp(52), Math.min(w - dp(52), x));
        return true;
    }

    @Override
    public String scoreLine() {
        return score + " · жизней " + Math.max(0, lives);
    }

    @Override
    public String hint() {
        return "водите пальцем — платформа следует за ним";
    }
}
