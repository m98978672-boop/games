package com.pocketone.app.games;

import android.graphics.Canvas;

/**
 * Пинг-понг 2 на 2: по две ракетки на каждую сторону, четыре игрока на одном экране.
 * Левый верх — левая половина сверху, левый низ — левая половина снизу, и так же справа.
 */
public class PongDuoGame extends Game {

    private final float[] paddleY = new float[4]; // 0 лев-верх, 1 лев-низ, 2 прав-верх, 3 прав-низ
    private final int[] zoneStart = new int[4];
    private float ballX;
    private float ballY;
    private float vx;
    private float vy;
    private int scoreLeft;
    private int scoreRight;

    public PongDuoGame() {
        super("pong-duo", "Пинг-понг 2 на 2", "спорт", "4", "duo");
    }

    @Override
    protected void onReset() {
        paddleY[0] = 0.32f;
        paddleY[1] = 0.68f;
        paddleY[2] = 0.32f;
        paddleY[3] = 0.68f;
        scoreLeft = 0;
        scoreRight = 0;
        serve();
    }

    private void serve() {
        ballX = 0.5f;
        ballY = 0.5f;
        float speed = 0.34f + 0.05f * Math.min(4, scoreLeft + scoreRight);
        vx = random.nextBoolean() ? speed : -speed;
        vy = (float) (speed * (random.nextDouble() * 0.7 + 0.2)) * (random.nextBoolean() ? 1 : -1);
    }

    @Override
    public void update(float dt) {
        ballX += vx * dt;
        ballY += vy * dt;

        if (ballY < 0.04f) {
            ballY = 0.04f;
            vy = Math.abs(vy);
        }
        if (ballY > 0.96f) {
            ballY = 0.96f;
            vy = -Math.abs(vy);
        }

        float half = 0.09f;
        if (ballX < 0.07f && vx < 0) {
            float top = paddleY[0];
            float bottom = paddleY[1];
            if (Math.abs(ballY - top) < half || Math.abs(ballY - bottom) < half) {
                vx = Math.abs(vx) * 1.04f;
                vy += (ballY - (ballY < (top + bottom) / 2f ? top : bottom)) * 0.6f;
                ballX = 0.07f;
            }
        }
        if (ballX > 0.93f && vx > 0) {
            float top = paddleY[2];
            float bottom = paddleY[3];
            if (Math.abs(ballY - top) < half || Math.abs(ballY - bottom) < half) {
                vx = -Math.abs(vx) * 1.04f;
                vy += (ballY - (ballY < (top + bottom) / 2f ? top : bottom)) * 0.6f;
                ballX = 0.93f;
            }
        }

        if (ballX < -0.05f) {
            scoreRight++;
            serve();
        } else if (ballX > 1.05f) {
            scoreLeft++;
            serve();
        }
        vy = Math.max(-1.2f, Math.min(1.2f, vy));
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float top = topPad();
        float fieldBottom = h - bottomPad();
        float mid = (top + fieldBottom) / 2f;

        // сетки
        paint.setColor(android.graphics.Color.argb(45, 242, 236, 223));
        for (float y = top; y < fieldBottom; y += dp(24)) {
            canvas.drawRect(w / 2f - dp(1), y, w / 2f + dp(1), Math.min(y + dp(12), fieldBottom), paint);
        }
        paint.setColor(android.graphics.Color.argb(40, 242, 236, 223));
        canvas.drawRect(0, mid - dp(1), w, mid + dp(1), paint);

        float paddleH = dp(70);
        for (int i = 0; i < 4; i++) {
            float cy = top + paddleY[i] * (fieldBottom - top);
            float x = (i < 2) ? dp(16) : w - dp(16) - dp(9);
            box(canvas, x, cy - paddleH / 2f, x + dp(9), cy + paddleH / 2f, dp(5),
                    (i % 2 == 0) ? color("#63D9FF") : color("#7CFFB2"));
        }

        float bx = ballX * w;
        float by = top + ballY * (fieldBottom - top);
        paint.setColor(android.graphics.Color.argb(70, 124, 255, 178));
        canvas.drawCircle(bx, by, dp(13), paint);
        paint.setColor(color("#F2ECDF"));
        canvas.drawCircle(bx, by, dp(6), paint);

        label(canvas, String.valueOf(scoreLeft), w * 0.30f, top + dp(52), dp(40),
                android.graphics.Color.argb(210, 99, 217, 255), android.graphics.Paint.Align.CENTER);
        label(canvas, String.valueOf(scoreRight), w * 0.70f, top + dp(52), dp(40),
                android.graphics.Color.argb(210, 124, 255, 178), android.graphics.Paint.Align.CENTER);

        if (scoreLeft >= 7 || scoreRight >= 7) {
            over = true;
            centered(canvas, scoreLeft > scoreRight ? "слева победа" : "справа победа",
                    h / 2f, dp(22), color("#F2ECDF"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase != MOVE && phase != DOWN) return true;
        float top = topPad();
        float fieldBottom = h - bottomPad();
        float mid = (top + fieldBottom) / 2f;
        float value = Math.max(0.08f, Math.min(0.92f, (y - top) / (fieldBottom - top)));
        boolean leftSide = x < w / 2f;
        boolean upper = y < mid;
        int index = (leftSide ? 0 : 2) + (upper ? 0 : 1);
        paddleY[index] = value;
        return true;
    }

    @Override
    public String scoreLine() {
        return scoreLeft + " : " + scoreRight;
    }

    @Override
    public String hint() {
        return "2 на 2 · каждый держит свою половину стороны · до 7";
    }
}
