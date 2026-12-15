package com.pocketone.app.games;

import android.graphics.Canvas;

/** Пятнашки 4×4: тап по соседней с пустой клеткой — двигаем. */
public class FifteenGame extends Game {

    private static final int SIZE = 4;

    private final int[][] cells = new int[SIZE][SIZE];
    private float originX;
    private float originY;
    private float cell;
    private int moves;

    public FifteenGame() {
        super("fifteen", "Пятнашки", "логика", "1", "solo");
    }

    @Override
    protected void onViewport() {
        float field = Math.min(w - dp(34), h - topPad() - bottomPad() - dp(20));
        cell = field / SIZE;
        originX = (w - cell * SIZE) / 2f;
        originY = topPad() + ((h - topPad() - bottomPad()) - cell * SIZE) / 2f;
    }

    @Override
    protected void onReset() {
        int value = 1;
        for (int y = 0; y < SIZE; y++) {
            for (int x = 0; x < SIZE; x++) {
                cells[x][y] = value++;
            }
        }
        cells[SIZE - 1][SIZE - 1] = 0;
        moves = 0;
        for (int i = 0; i < 220; i++) shuffleRandom();
    }

    private void shuffleRandom() {
        int emptyX = 0;
        int emptyY = 0;
        for (int y = 0; y < SIZE; y++) {
            for (int x = 0; x < SIZE; x++) {
                if (cells[x][y] == 0) {
                    emptyX = x;
                    emptyY = y;
                }
            }
        }
        int[][] dirs = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        int[] dir = dirs[random.nextInt(dirs.length)];
        int nx = emptyX + dir[0];
        int ny = emptyY + dir[1];
        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) return;
        cells[emptyX][emptyY] = cells[nx][ny];
        cells[nx][ny] = 0;
    }

    @Override
    public void update(float dt) {
        boolean solved = true;
        int value = 1;
        for (int y = 0; y < SIZE && solved; y++) {
            for (int x = 0; x < SIZE; x++) {
                int expected = value++;
                if (x == SIZE - 1 && y == SIZE - 1) expected = 0;
                if (cells[x][y] != expected) {
                    solved = false;
                    break;
                }
            }
        }
        if (solved) over = true;
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float boardRight = originX + cell * SIZE;
        float boardBottom = originY + cell * SIZE;
        box(canvas, originX, originY, boardRight, boardBottom, dp(12),
                android.graphics.Color.argb(28, 242, 236, 223));

        for (int y = 0; y < SIZE; y++) {
            for (int x = 0; x < SIZE; x++) {
                int value = cells[x][y];
                if (value == 0) continue;
                float left = originX + x * cell + dp(4);
                float top = originY + y * cell + dp(4);
                boolean correct = value == y * SIZE + x + 1;
                box(canvas, left, top, left + cell - dp(8), top + cell - dp(8), dp(8),
                        correct ? 0xFF1F4A3C : 0xFF20303A);
                label(canvas, String.valueOf(value), left + (cell - dp(8)) / 2f,
                        top + (cell - dp(8)) / 2f + dp(9), dp(26),
                        correct ? color("#7CFFB2") : color("#F2ECDF"),
                        android.graphics.Paint.Align.CENTER);
            }
        }

        if (over) {
            centered(canvas, "собрано за " + moves + " ходов",
                    boardBottom + dp(28), dp(18), color("#7CFFB2"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase != UP || over) return true;
        int col = (int) ((x - originX) / cell);
        int row = (int) ((y - originY) / cell);
        if (col < 0 || row < 0 || col >= SIZE || row >= SIZE) return true;

        int[][] dirs = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        for (int[] dir : dirs) {
            int nx = col + dir[0];
            int ny = row + dir[1];
            if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
            if (cells[nx][ny] == 0) {
                cells[nx][ny] = cells[col][row];
                cells[col][row] = 0;
                moves++;
                return true;
            }
        }
        return true;
    }

    @Override
    public String scoreLine() {
        return moves + " ходов";
    }

    @Override
    public String hint() {
        return "тап по костяшке рядом с пустой клеткой";
    }
}
