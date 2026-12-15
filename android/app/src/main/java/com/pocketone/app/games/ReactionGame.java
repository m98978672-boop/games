package com.pocketone.app.games;

import android.graphics.Canvas;

/**
 * Дуэль реакции 1 на 1: экран загорается через случайную паузу, кто первым нажал —
 * тот взял раунд. Касания считаются по половинам экрана.
 */
public class ReactionGame extends Game {

    private static final int WAIT = 0;
    private static final int GO = 1;
    private static final int ROUND_OVER = 2;

    private int phase = WAIT;
    private float timer;
    private float waitTime;
    private int scoreLeft;
    private int scoreRight;
    private String roundText = "";
    private float goAt;

    public ReactionGame() {
        super("reaction", "Дуэль реакции 1 на 1", "спорт", "2", "duel");
    }

    @Override
    protected void onReset() {
        phase = WAIT;
        timer = 0;
        waitTime = 1.4f + random.nextFloat() * 2.2f;
        scoreLeft = 0;
        scoreRight = 0;
        roundText = "";
    }

    @Override
    public void update(float dt) {
        timer += dt;
        if (phase == WAIT && timer >= waitTime) {
            phase = GO;
            timer = 0;
            goAt = 0;
        } else if (phase == GO) {
            goAt = timer;
        } else if (phase == ROUND_OVER && timer > 1.1f) {
            if (scoreLeft >= 5 || scoreRight >= 5) {
                over = true;
            } else {
                phase = WAIT;
                timer = 0;
                waitTime = 1.4f + random.nextFloat() * 2.2f;
                roundText = "";
            }
        }
    }

    @Override
    public void draw(Canvas canvas) {
        float top = topPad();
        float bottom = h - bottomPad();
        int leftColor = phase == GO ? 0xFF1F7A4D : 0xFF101817;
        int rightColor = phase == GO ? 0xFF1F7A4D : 0xFF101817;
        if (phase == ROUND_OVER) {
            leftColor = roundText.startsWith("лево") ? 0xFF1F4A3C : 0xFF241B1B;
            rightColor = roundText.startsWith("право") ? 0xFF1F4A3C : 0xFF241B1B;
        }

        paint.setStyle(android.graphics.Paint.Style.FILL);
        paint.setColor(leftColor);
        canvas.drawRect(0, top, w / 2f - dp(1), bottom, paint);
        paint.setColor(rightColor);
        canvas.drawRect(w / 2f + dp(1), top, w, bottom, paint);

        paint.setColor(android.graphics.Color.argb(80, 242, 236, 223));
        canvas.drawRect(w / 2f - dp(1), top, w / 2f + dp(1), bottom, paint);

        String centerText;
        if (phase == WAIT) centerText = "ждите…";
        else if (phase == GO) centerText = "ЖМИ!";
        else centerText = roundText;
        centered(canvas, centerText, (top + bottom) / 2f, dp(30),
                phase == GO ? color("#7CFFB2") : color("#F2ECDF"));

        label(canvas, "левый игрок", w * 0.25f, top + dp(30), dp(13),
                android.graphics.Color.argb(170, 242, 236, 223), android.graphics.Paint.Align.CENTER);
        label(canvas, "правый игрок", w * 0.75f, top + dp(30), dp(13),
                android.graphics.Color.argb(170, 242, 236, 223), android.graphics.Paint.Align.CENTER);
        label(canvas, String.valueOf(scoreLeft), w * 0.25f, bottom - dp(28), dp(34),
                color("#63D9FF"), android.graphics.Paint.Align.CENTER);
        label(canvas, String.valueOf(scoreRight), w * 0.75f, bottom - dp(28), dp(34),
                color("#7CFFB2"), android.graphics.Paint.Align.CENTER);
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase != DOWN) return true;
        boolean leftSide = x < w / 2f;
        if (this.phase == WAIT) {
            roundText = "рано нажали — " + (leftSide ? "лево" : "право");
            this.phase = ROUND_OVER;
            timer = 0;
            if (leftSide) scoreRight += 1;
            else scoreLeft += 1;
            return true;
        }
        if (this.phase == GO) {
            this.phase = ROUND_OVER;
            timer = 0;
            if (leftSide) {
                scoreLeft++;
                roundText = "лево · " + Math.round(goAt * 1000) + " мс";
            } else {
                scoreRight++;
                roundText = "право · " + Math.round(goAt * 1000) + " мс";
            }
        }
        return true;
    }

    @Override
    public String scoreLine() {
        return scoreLeft + " : " + scoreRight + " · до 5";
    }

    @Override
    public String hint() {
        return "ждите зелёного: раннее нажатие отдаёт раунд сопернику";
    }
}
