package com.pocketone.app.games;

import android.graphics.Canvas;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Арена: четыре точки собирают кристаллы 30 секунд. Вы — первая точка,
 * остальные трое — боты. В режиме 2 на 2 очки команды складываются.
 */
public class ArenaGame extends Game {

    private final boolean teams;
    private final float[] px = new float[4];
    private final float[] py = new float[4];
    private final int[] score = new int[4];
    private final List<float[]> gems = new ArrayList<>();
    private final Random rnd = new Random();
    private float timeLeft = 30f;
    private float targetX = 0.5f;
    private float targetY = 0.5f;

    public ArenaGame(boolean teams) {
        super(teams ? "arena-duo" : "arena-ffa",
                teams ? "Арена 2 на 2" : "Арена: все против всех",
                "арена", teams ? "4" : "4", teams ? "duo" : "ffa");
        this.teams = teams;
    }

    @Override
    protected void onReset() {
        float[][] start = {{0.2f, 0.5f}, {0.8f, 0.5f}, {0.2f, 0.8f}, {0.8f, 0.8f}};
        for (int i = 0; i < 4; i++) {
            px[i] = start[i][0];
            py[i] = start[i][1];
            score[i] = 0;
        }
        timeLeft = 30f;
        targetX = px[0];
        targetY = py[0];
        gems.clear();
        for (int i = 0; i < 4; i++) spawnGem();
    }

    private void spawnGem() {
        gems.add(new float[]{0.12f + rnd.nextFloat() * 0.76f, 0.12f + rnd.nextFloat() * 0.76f});
    }

    @Override
    public void update(float dt) {
        timeLeft -= dt;
        if (timeLeft <= 0) {
            timeLeft = 0;
            over = true;
            return;
        }

        // игрок идёт к пальцу
        moveTowards(0, targetX, targetY, 0.34f * dt);

        // боты идут к ближайшему кристаллу
        for (int i = 1; i < 4; i++) {
            if (gems.isEmpty()) break;
            float[] best = gems.get(0);
            float bestDistance = 10f;
            for (float[] gem : gems) {
                float distance = distance(px[i], py[i], gem[0], gem[1]);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = gem;
                }
            }
            moveTowards(i, best[0], best[1], 0.26f * dt);
        }

        for (int player = 0; player < 4; player++) {
            for (int i = gems.size() - 1; i >= 0; i--) {
                float[] gem = gems.get(i);
                if (distance(px[player], py[player], gem[0], gem[1]) < 0.045f) {
                    score[player]++;
                    gems.remove(i);
                    spawnGem();
                }
            }
        }
    }

    private float distance(float ax, float ay, float bx, float by) {
        return (float) Math.hypot(ax - bx, ay - by);
    }

    private void moveTowards(int player, float tx, float ty, float step) {
        float dx = tx - px[player];
        float dy = ty - py[player];
        float length = (float) Math.hypot(dx, dy);
        if (length < 0.001f) return;
        float move = Math.min(step, length);
        px[player] += dx / length * move;
        py[player] += dy / length * move;
        px[player] = Math.max(0.06f, Math.min(0.94f, px[player]));
        py[player] = Math.max(0.06f, Math.min(0.94f, py[player]));
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float top = topPad() + dp(6);
        float bottom = h - bottomPad() - dp(6);
        float left = dp(12);
        float right = w - dp(12);

        box(canvas, left, top, right, bottom, dp(10), android.graphics.Color.argb(26, 43, 127, 255));
        outline(canvas, left, top, right, bottom, dp(10),
                android.graphics.Color.argb(70, 99, 217, 255), 1f);

        paint.setColor(color("#FFC857"));
        for (float[] gem : gems) {
            canvas.drawCircle(left + gem[0] * (right - left), top + gem[1] * (bottom - top),
                    dp(6), paint);
        }

        int[] colors = {0xFF63D9FF, 0xFFFF7A66, 0xFF63D9FF, 0xFFFF7A66};
        for (int i = 0; i < 4; i++) {
            float cx = left + px[i] * (right - left);
            float cy = top + py[i] * (bottom - top);
            paint.setColor(android.graphics.Color.argb(70, 242, 236, 223));
            canvas.drawCircle(cx, cy, dp(13), paint);
            paint.setColor(i == 0 ? 0xFF7CFFB2 : colors[i]);
            canvas.drawCircle(cx, cy, dp(9), paint);
            if (i == 0) {
                outline(canvas, cx - dp(14), cy - dp(14), cx + dp(14), cy + dp(14), dp(14),
                        color("#F2ECDF"), 2f);
            }
        }

        label(canvas, "вы " + score[0], left, top + dp(20), dp(13),
                color("#7CFFB2"), android.graphics.Paint.Align.LEFT);
        for (int i = 1; i < 4; i++) {
            label(canvas, (i == 1 ? "бот 1 " : i == 2 ? "бот 2 " : "бот 3 ") + score[i],
                    left, top + dp(20) + dp(16) * i, dp(12),
                    android.graphics.Color.argb(170, 242, 236, 223),
                    android.graphics.Paint.Align.LEFT);
        }
        label(canvas, Math.round(timeLeft) + " с", right, top + dp(20), dp(14),
                color("#F2ECDF"), android.graphics.Paint.Align.RIGHT);

        if (over) {
            String summary;
            if (teams) {
                int a = score[0] + score[2];
                int b = score[1] + score[3];
                summary = a == b ? "ничья " + a + " : " + b
                        : (a > b ? "ваша пара победила " + a + " : " + b
                        : "пара ботов победила " + b + " : " + a);
            } else {
                int best = 0;
                for (int i = 1; i < 4; i++) if (score[i] > score[best]) best = i;
                summary = best == 0 ? "победа: вы" : "победил бот " + best;
            }
            centered(canvas, summary, (top + bottom) / 2f, dp(18), color("#F2ECDF"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        float top = topPad() + dp(6);
        float bottom = h - bottomPad() - dp(6);
        float left = dp(12);
        float right = w - dp(12);
        targetX = Math.max(0.06f, Math.min(0.94f, (x - left) / (right - left)));
        targetY = Math.max(0.06f, Math.min(0.94f, (y - top) / (bottom - top)));
        return true;
    }

    @Override
    public String scoreLine() {
        return teams ? (score[0] + score[2]) + " : " + (score[1] + score[3])
                : "вы " + score[0] + " · " + Math.round(timeLeft) + " с";
    }

    @Override
    public String hint() {
        return teams ? "вы с ботом 2 против ботов 1 и 3 · водите пальцем"
                : "вы против трёх ботов · 30 секунд";
    }
}
