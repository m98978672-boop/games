package com.pocketone.app.games;

import android.graphics.Canvas;

/** Космические захватчики: палец водит корабль, выстрелы идут сами. */
public class InvadersGame extends Game {

    private static final int COLS = 6;
    private static final int ROWS = 4;

    private final boolean[][] alive = new boolean[COLS][ROWS];
    private final java.util.List<float[]> bullets = new java.util.ArrayList<>();
    private float shipX;
    private float enemyX;
    private float enemyY;
    private float enemyDir = 1;
    private float fireTimer;
    private int wave = 1;
    private int score;
    private int lives = 3;

    public InvadersGame() {
        super("invaders", "Космические захватчики", "аркада", "1", "solo");
    }

    @Override
    protected void onReset() {
        wave = 1;
        score = 0;
        lives = 3;
        shipX = w / 2f;
        bullets.clear();
        spawnWave();
    }

    private void spawnWave() {
        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) alive[x][y] = true;
        }
        enemyX = w * 0.16f;
        enemyY = topPad() + dp(24);
        enemyDir = 1;
        bullets.clear();
    }

    private float enemyStepX() {
        return dp(11) * (1 + 0.12f * (wave - 1)) * enemyDir;
    }

    private float enemyStepY() {
        return dp(9);
    }

    @Override
    public void update(float dt) {
        fireTimer += dt;
        if (fireTimer > Math.max(0.18f, 0.42f - wave * 0.03f)) {
            fireTimer = 0;
            bullets.add(new float[]{shipX, h - bottomPad() - dp(46)});
        }

        float speed = dp(360) * dt;
        for (int i = bullets.size() - 1; i >= 0; i--) {
            float[] bullet = bullets.get(i);
            bullet[1] -= speed;
            if (bullet[1] < topPad()) bullets.remove(i);
        }

        float cellW = (w - dp(32)) / COLS;
        float cellH = dp(30);
        enemyX += enemyStepX() * dt * 6;

        boolean edge = false;
        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) {
                if (!alive[x][y]) continue;
                float left = enemyX + x * cellW;
                if (left < dp(8) || left + cellW > w - dp(8)) edge = true;
            }
        }
        if (edge) {
            enemyDir = -enemyDir;
            enemyY += enemyStepY();
        }

        // попадания
        for (int b = bullets.size() - 1; b >= 0; b--) {
            float[] bullet = bullets.get(b);
            boolean hit = false;
            for (int x = 0; x < COLS && !hit; x++) {
                for (int y = 0; y < ROWS; y++) {
                    if (!alive[x][y]) continue;
                    float left = enemyX + x * cellW;
                    float top = enemyY + y * cellH;
                    if (bullet[0] > left && bullet[0] < left + cellW - dp(6)
                            && bullet[1] > top && bullet[1] < top + cellH - dp(4)) {
                        alive[x][y] = false;
                        score += 10 * wave;
                        hit = true;
                        break;
                    }
                }
            }
            if (hit) bullets.remove(b);
        }

        boolean any = false;
        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) {
                if (alive[x][y]) {
                    any = true;
                    if (enemyY + y * cellH + cellH > h - bottomPad() - dp(52)) {
                        over = true;
                    }
                }
            }
        }
        if (!any && !over) {
            wave++;
            spawnWave();
        }
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float cellW = (w - dp(32)) / COLS;
        float cellH = dp(30);

        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) {
                if (!alive[x][y]) continue;
                float left = enemyX + x * cellW;
                float top = enemyY + y * cellH;
                box(canvas, left, top, left + cellW - dp(6), top + cellH - dp(6), dp(5),
                        y % 2 == 0 ? 0xFF9B7BFF : 0xFF7CFFB2);
            }
        }

        paint.setColor(color("#63D9FF"));
        for (float[] bullet : bullets) {
            canvas.drawCircle(bullet[0], bullet[1], dp(3), paint);
        }

        float shipY = h - bottomPad() - dp(40);
        paint.setColor(color("#F2ECDF"));
        android.graphics.Path path = new android.graphics.Path();
        path.moveTo(shipX, shipY);
        path.lineTo(shipX - dp(16), shipY + dp(22));
        path.lineTo(shipX + dp(16), shipY + dp(22));
        path.close();
        canvas.drawPath(path, paint);

        if (over) {
            centered(canvas, "корабль сбит · " + score + " очков", h / 2f, dp(18), color("#E2604F"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        shipX = Math.max(dp(20), Math.min(w - dp(20), x));
        return true;
    }

    @Override
    public String scoreLine() {
        return score + " · волна " + wave + " · жизней " + Math.max(0, lives);
    }

    @Override
    public String hint() {
        return "водите пальцем · стрельба автоматическая";
    }
}
