package com.pocketone.app.games;

import android.graphics.Canvas;
import android.os.SystemClock;

/** Сапёр 9×9: короткий тап открывает клетку, удержание ставит флажок. */
public class MinesweeperGame extends Game {

    private static final int SIZE = 9;
    private static final int MINES = 10;

    private final boolean[][] mine = new boolean[SIZE][SIZE];
    private final boolean[][] open = new boolean[SIZE][SIZE];
    private final boolean[][] flag = new boolean[SIZE][SIZE];
    private final int[][] neighbours = new int[SIZE][SIZE];

    private float originX;
    private float originY;
    private float cell;
    private int opened;
    private int flags;
    private long downAt;
    private int downCell = -1;

    public MinesweeperGame() {
        super("minesweeper", "Сапёр", "логика", "1", "solo");
    }

    @Override
    protected void onViewport() {
        float field = Math.min(w - dp(28), h - topPad() - bottomPad() - dp(20));
        cell = field / SIZE;
        originX = (w - cell * SIZE) / 2f;
        originY = topPad() + ((h - topPad() - bottomPad()) - cell * SIZE) / 2f;
    }

    @Override
    protected void onReset() {
        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) {
                mine[x][y] = false;
                open[x][y] = false;
                flag[x][y] = false;
                neighbours[x][y] = 0;
            }
        }
        opened = 0;
        flags = 0;
        won = false;
        int placed = 0;
        while (placed < MINES) {
            int x = random.nextInt(SIZE);
            int y = random.nextInt(SIZE);
            if (!mine[x][y]) {
                mine[x][y] = true;
                placed++;
            }
        }
        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) {
                int count = 0;
                for (int dx = -1; dx <= 1; dx++) {
                    for (int dy = -1; dy <= 1; dy++) {
                        int nx = x + dx;
                        int ny = y + dy;
                        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
                        if (mine[nx][ny]) count++;
                    }
                }
                neighbours[x][y] = count;
            }
        }
    }

    @Override
    public void update(float dt) {
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float boardRight = originX + cell * SIZE;
        float boardBottom = originY + cell * SIZE;
        box(canvas, originX, originY, boardRight, boardBottom, dp(10),
                android.graphics.Color.argb(30, 43, 127, 255));

        for (int x = 0; x < SIZE; x++) {
            for (int y = 0; y < SIZE; y++) {
                float left = originX + x * cell;
                float top = originY + y * cell;
                float pad = dp(1.2f);
                if (open[x][y]) {
                    int argb = mine[x][y] ? 0xFFE2604F : 0xFF101817;
                    box(canvas, left + pad, top + pad, left + cell - pad, top + cell - pad,
                            dp(3), argb);
                    if (!mine[x][y] && neighbours[x][y] > 0) {
                        label(canvas, String.valueOf(neighbours[x][y]), left + cell / 2f,
                                top + cell / 2f + dp(5), dp(15), numberColor(neighbours[x][y]),
                                android.graphics.Paint.Align.CENTER);
                    }
                } else {
                    box(canvas, left + pad, top + pad, left + cell - pad, top + cell - pad,
                            dp(3), flag[x][y] ? 0xFFFFC857 : 0xFF1E2A2E);
                    if (flag[x][y]) {
                        label(canvas, "F", left + cell / 2f, top + cell / 2f + dp(5), dp(14),
                                color("#05070A"), android.graphics.Paint.Align.CENTER);
                    }
                }
            }
        }

        if (over) {
            String message = won ? "поле очищено" : "мина · попробуйте ещё";
            centered(canvas, message, boardBottom + dp(26), dp(17),
                    won ? color("#7CFFB2") : color("#E2604F"));
        }
    }

    private boolean won;

    private int numberColor(int value) {
        int[] palette = {0xFF63D9FF, 0xFF7CFFB2, 0xFFFFC857, 0xFFE2604F,
                0xFF9B7BFF, 0xFF4FD1C5, 0xFFF2ECDF, 0xFF63D9FF};
        return palette[(value - 1) % palette.length];
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        int col = (int) ((x - originX) / cell);
        int row = (int) ((y - originY) / cell);
        if (col < 0 || row < 0 || col >= SIZE || row >= SIZE) return true;
        int index = row * SIZE + col;

        if (phase == DOWN) {
            downAt = SystemClock.uptimeMillis();
            downCell = index;
            return true;
        }
        if (phase == UP) {
            long held = SystemClock.uptimeMillis() - downAt;
            if (index != downCell) return true;
            if (held > 320) {
                if (!open[col][row]) {
                    flag[col][row] = !flag[col][row];
                    flags += flag[col][row] ? 1 : -1;
                }
            } else {
                reveal(col, row);
            }
            checkWin();
        }
        return true;
    }

    private void reveal(int x, int y) {
        if (over) return;
        if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
        if (open[x][y] || flag[x][y]) return;
        open[x][y] = true;
        opened++;
        if (mine[x][y]) {
            won = false;
            over = true;
            return;
        }
        if (neighbours[x][y] == 0) {
            for (int dx = -1; dx <= 1; dx++) {
                for (int dy = -1; dy <= 1; dy++) {
                    reveal(x + dx, y + dy);
                }
            }
        }
    }

    private void checkWin() {
        if (over) return;
        if (opened >= SIZE * SIZE - MINES) {
            won = true;
            over = true;
        }
    }

    @Override
    public String scoreLine() {
        return "открыто " + opened + " · флагов " + flags;
    }

    @Override
    public String hint() {
        return "тап — открыть · удержание — флажок · мин " + MINES;
    }
}
