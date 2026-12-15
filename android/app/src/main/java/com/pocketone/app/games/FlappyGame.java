package com.pocketone.app.games;

import android.graphics.Canvas;

import java.util.ArrayList;
import java.util.List;

/** Птичка: тап — взмах, летим между трубами. */
public class FlappyGame extends Game {

    private static final class Pipe {
        float x;
        float gapY;
        boolean scored;
    }

    private final List<Pipe> pipes = new ArrayList<>();
    private float birdY;
    private float velocity;
    private float spawnTimer;
    private int score;
    private int passed;

    public FlappyGame() {
        super("flappy", "Птичка", "аркада", "1", "solo");
    }

    @Override
    protected void onReset() {
        birdY = h * 0.4f;
        velocity = 0;
        spawnTimer = 0;
        score = 0;
        passed = 0;
        pipes.clear();
        spawnPipe(w * 0.9f);
    }

    private void spawnPipe(float x) {
        Pipe pipe = new Pipe();
        pipe.x = x;
        float gap = dp(190);
        float margin = dp(60);
        pipe.gapY = margin + random.nextFloat() * Math.max(dp(40), h - topPad() - margin * 2 - gap);
        pipe.scored = false;
        pipes.add(pipe);
    }

    @Override
    public void update(float dt) {
        velocity += h * 1.35f * dt;
        birdY += velocity * dt;
        if (birdY < topPad() || birdY > h - bottomPad()) {
            over = true;
            return;
        }

        spawnTimer += dt;
        if (spawnTimer > 1.7f) {
            spawnTimer = 0;
            spawnPipe(w + dp(50));
        }

        float pipeWidth = dp(58);
        float gap = dp(190);
        float birdX = w * 0.26f;
        for (int i = pipes.size() - 1; i >= 0; i--) {
            Pipe pipe = pipes.get(i);
            pipe.x -= (w * 0.42f) * dt;
            if (pipe.x + pipeWidth < 0) pipes.remove(i);
        }

        for (Pipe pipe : pipes) {
            boolean insideX = birdX + dp(14) > pipe.x && birdX - dp(14) < pipe.x + pipeWidth;
            if (!insideX) continue;
            if (birdY - dp(12) < pipe.gapY - gap / 2f || birdY + dp(12) > pipe.gapY + gap / 2f) {
                over = true;
            }
            if (!pipe.scored && pipe.x + pipeWidth < birdX) {
                pipe.scored = true;
                score++;
                passed++;
            }
        }
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float pipeWidth = dp(58);
        float gap = dp(190);
        for (Pipe pipe : pipes) {
            box(canvas, pipe.x, topPad(), pipe.x + pipeWidth, pipe.gapY - gap / 2f, dp(6),
                    color("#2E6F52"));
            box(canvas, pipe.x, pipe.gapY + gap / 2f, pipe.x + pipeWidth, h - bottomPad(), dp(6),
                    color("#2E6F52"));
        }

        float birdX = w * 0.26f;
        paint.setColor(android.graphics.Color.argb(70, 255, 200, 87));
        canvas.drawCircle(birdX, birdY, dp(18), paint);
        paint.setColor(color("#FFC857"));
        canvas.drawCircle(birdX, birdY, dp(12), paint);
        paint.setColor(color("#05070A"));
        canvas.drawCircle(birdX + dp(4), birdY - dp(3), dp(2.4f), paint);

        paint.setColor(android.graphics.Color.argb(60, 242, 236, 223));
        canvas.drawRect(0, h - bottomPad(), w, h - bottomPad() + dp(2), paint);

        if (over) {
            centered(canvas, "труба · пролётов " + passed, h / 2f, dp(18), color("#E2604F"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase == DOWN) velocity = -h * 0.62f;
        return true;
    }

    @Override
    public String scoreLine() {
        return passed + " труб";
    }

    @Override
    public String hint() {
        return "тап — взмах · не задевайте трубы";
    }
}
