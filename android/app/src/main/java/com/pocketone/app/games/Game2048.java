package com.pocketone.app.games;

import android.graphics.Canvas;

/** 2048: свайпами складываем плитки до 2048. */
public class Game2048 extends Game {

    private static final int SIZE = 4;

    private final int[][] cells = new int[SIZE][SIZE];
    private float originX;
    private float originY;
    private float tile;
    private float gap;
    private int score;
    private int best;
    private float downX;
    private float downY;
    private boolean moved;

    public Game2048() {
        super("2048", "2048", "логика", "1", "solo");
    }

    @Override
    protected void onViewport() {
        gap = dp(8);
        float field = Math.min(w - dp(28), h - topPad() - bottomPad() - dp(40));
        tile = (field - gap * (SIZE + 1)) / SIZE;
        originX = (w - (tile * SIZE + gap * (SIZE + 1))) / 2f + gap;
        originY = topPad() + dp(10) + gap;
    }

    @Override
    protected void onReset() {
        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) cells[x][y] = 0;
        }
        score = 0;
        spawn();
        spawn();
    }

    private void spawn() {
        int empty = 0;
        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) {
                if (cells[x][y] == 0) empty++;
            }
        }
        if (empty == 0) return;
        int target = random.nextInt(empty);
        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) {
                if (cells[x][y] != 0) continue;
                if (target-- == 0) {
                    cells[x][y] = random.nextInt(10) == 0 ? 4 : 2;
                    return;
                }
            }
        }
    }

    @Override
    public void update(float dt) {
        if (!canMove()) over = true;
    }

    private boolean canMove() {
        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) {
                if (cells[x][y] == 0) return true;
                if (x + 1 < SIZE && cells[x][y] == cells[x + 1][y]) return true;
                if (y + 1 < SIZE && cells[x][y] == cells[x][y + 1]) return true;
            }
        }
        return false;
    }

    private boolean slide(int dirX, int dirY) {
        boolean changed = false;
        for (int line = 0; line < SIZE; line++) {
            int[] values = new int[SIZE];
            for (int i = 0; i < SIZE; i++) {
                int x = dirX != 0 ? (dirX > 0 ? SIZE - 1 - i : i) : line;
                int y = dirY != 0 ? (dirY > 0 ? SIZE - 1 - i : i) : line;
                values[i] = cells[x][y];
            }
            int[] merged = new int[SIZE];
            boolean[] done = new boolean[SIZE];
            int count = 0;
            for (int i = 0; i < SIZE; i++) {
                if (values[i] == 0) continue;
                if (count > 0 && !done[count - 1] && merged[count - 1] == values[i]) {
                    merged[count - 1] *= 2;
                    done[count - 1] = true;
                    score += merged[count - 1];
                    best = Math.max(best, merged[count - 1]);
                } else {
                    merged[count++] = values[i];
                }
            }
            for (int i = 0; i < SIZE; i++) {
                int x = dirX != 0 ? (dirX > 0 ? SIZE - 1 - i : i) : line;
                int y = dirY != 0 ? (dirY > 0 ? SIZE - 1 - i : i) : line;
                if (cells[x][y] != merged[i]) changed = true;
                cells[x][y] = merged[i];
            }
        }
        return changed;
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float board = tile * SIZE + gap * (SIZE + 1);
        box(canvas, originX - gap, originY - gap, originX - gap + board, originY - gap + board,
                dp(12), android.graphics.Color.argb(30, 242, 236, 223));

        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) {
                float left = originX + x * (tile + gap);
                float top = originY + y * (tile + gap);
                int value = cells[x][y];
                box(canvas, left, top, left + tile, top + tile, dp(8),
                        value == 0 ? android.graphics.Color.argb(24, 242, 236, 223) : tileColor(value));
                if (value > 0) {
                    float size = value < 100 ? dp(30) : value < 1000 ? dp(24) : dp(18);
                    label(canvas, String.valueOf(value), left + tile / 2f, top + tile / 2f + size / 3f,
                            size, value <= 4 ? color("#05070A") : color("#F2ECDF"),
                            android.graphics.Paint.Align.CENTER);
                }
            }
        }

        if (over) {
            centered(canvas, "ходов нет · " + score + " очков", h / 2f, dp(18), color("#E2604F"));
        }
    }

    private int tileColor(int value) {
        switch (value) {
            case 2:
                return 0xFFEDE8DB;
            case 4:
                return 0xFFF0E2C2;
            case 8:
                return 0xFFF3B27A;
            case 16:
                return 0xFFF29B62;
            case 32:
                return 0xFFEB7A54;
            case 64:
                return 0xFFE2604F;
            case 128:
                return 0xFF63D9FF;
            case 256:
                return 0xFF4CC2E8;
            case 512:
                return 0xFF7CFFB2;
            case 1024:
                return 0xFF52D98F;
            default:
                return 0xFFFFC857;
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase == DOWN) {
            downX = x;
            downY = y;
            moved = false;
            return true;
        }
        if (phase == MOVE && !moved) {
            float deltaX = x - downX;
            float deltaY = y - downY;
            if (Math.abs(deltaX) < dp(28) && Math.abs(deltaY) < dp(28)) return true;
            moved = true;
            if (Math.abs(deltaX) > Math.abs(deltaY)) slide(deltaX > 0 ? 1 : -1, 0);
            else slide(0, deltaY > 0 ? 1 : -1);
            spawn();
        }
        return true;
    }

    @Override
    public String scoreLine() {
        return score + " очков";
    }

    @Override
    public String hint() {
        return "свайп в любую сторону · плитки с равным числом складываются";
    }
}
