package com.pocketone.app.games;

import android.graphics.Canvas;

/** Тетрис: стакан 10×18, тап по краям сдвигает, тап по центру вращает, свайп вниз — сброс. */
public class TetrisGame extends Game {

    private static final int COLS = 10;
    private static final int ROWS = 18;
    private static final int[][] SHAPES = {
            {1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0},
            {1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0},
            {0, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0},
            {0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0},
            {1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0},
            {1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0},
            {0, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0}
    };
    private static final int[] SHAPE_COLORS = {
            0xFF63D9FF, 0xFF7CFFB2, 0xFFF2ECDF, 0xFFE2604F, 0xFFFFC857, 0xFF9B7BFF, 0xFF4FD1C5
    };

    private final int[][] board = new int[COLS][ROWS];
    private final int[][] piece = new int[4][4];
    private int pieceColor;
    private float originX;
    private float originY;
    private float cell;
    private int pieceX;
    private int pieceY;
    private float timer;
    private float interval = 0.6f;
    private int lines;
    private int score;
    private float downX;
    private float downY;
    private boolean dragged;

    public TetrisGame() {
        super("tetris", "Тетрис", "аркада", "1", "solo");
    }

    @Override
    protected void onViewport() {
        float fieldTop = topPad() + dp(8);
        float fieldBottom = h - bottomPad();
        cell = Math.min((w - dp(24)) / COLS, (fieldBottom - fieldTop) / ROWS);
        originX = (w - cell * COLS) / 2f;
        originY = fieldTop + ((fieldBottom - fieldTop) - cell * ROWS) / 2f;
    }

    @Override
    protected void onReset() {
        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) board[x][y] = 0;
        }
        lines = 0;
        score = 0;
        interval = 0.6f;
        timer = 0;
        spawn();
    }

    private void spawn() {
        int index = random.nextInt(SHAPES.length);
        int[] flat = SHAPES[index];
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) {
                piece[x][y] = flat[y * 4 + x];
            }
        }
        pieceColor = SHAPE_COLORS[index];
        pieceX = COLS / 2 - 2;
        pieceY = 0;
        if (collides(pieceX, pieceY)) over = true;
    }

    private boolean collides(int px, int py) {
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) {
                if (piece[x][y] == 0) continue;
                int bx = px + x;
                int by = py + y;
                if (bx < 0 || bx >= COLS || by >= ROWS) return true;
                if (by >= 0 && board[bx][by] != 0) return true;
            }
        }
        return false;
    }

    private void lockPiece() {
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) {
                if (piece[x][y] == 0) continue;
                int bx = pieceX + x;
                int by = pieceY + y;
                if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) board[bx][by] = pieceColor;
            }
        }
        clearLines();
        spawn();
    }

    private void clearLines() {
        int cleared = 0;
        for (int y = ROWS - 1; y >= 0; y--) {
            boolean full = true;
            for (int x = 0; x < COLS; x++) {
                if (board[x][y] == 0) {
                    full = false;
                    break;
                }
            }
            if (full) {
                cleared++;
                for (int row = y; row > 0; row--) {
                    for (int x = 0; x < COLS; x++) board[x][row] = board[x][row - 1];
                }
                for (int x = 0; x < COLS; x++) board[x][0] = 0;
                y++;
            }
        }
        if (cleared > 0) {
            lines += cleared;
            score += cleared * 100;
            interval = Math.max(0.12f, 0.6f - lines * 0.02f);
        }
    }

    @Override
    public void update(float dt) {
        timer += dt;
        if (timer < interval) return;
        timer = 0;
        if (!collides(pieceX, pieceY + 1)) {
            pieceY++;
        } else {
            lockPiece();
        }
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        paint.setColor(android.graphics.Color.argb(30, 43, 127, 255));
        canvas.drawRect(originX, originY, originX + cell * COLS, originY + cell * ROWS, paint);
        outline(canvas, originX, originY, originX + cell * COLS, originY + cell * ROWS,
                dp(8), android.graphics.Color.argb(80, 99, 217, 255), 1f);

        for (int x = 0; x < COLS; x++) {
            for (int y = 0; y < ROWS; y++) {
                if (board[x][y] == 0) continue;
                drawCell(canvas, x, y, board[x][y]);
            }
        }
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) {
                if (piece[x][y] == 0) continue;
                int bx = pieceX + x;
                int by = pieceY + y;
                if (by >= 0) drawCell(canvas, bx, by, pieceColor);
            }
        }

        paint.setColor(android.graphics.Color.argb(24, 242, 236, 223));
        for (int y = 1; y < ROWS; y++) {
            canvas.drawRect(originX, originY + y * cell, originX + cell * COLS,
                    originY + y * cell + dp(0.6f), paint);
        }

        if (over) centered(canvas, "стакан переполнен · линий " + lines,
                h / 2f, dp(18), color("#E2604F"));
    }

    private void drawCell(Canvas canvas, int x, int y, int argb) {
        paint.setColor(argb);
        float inset = cell * 0.08f;
        canvas.drawRoundRect(originX + x * cell + inset, originY + y * cell + inset,
                originX + (x + 1) * cell - inset, originY + (y + 1) * cell - inset,
                cell * 0.18f, cell * 0.18f, paint);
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
            if (y - downY > cell * 2.2f) {
                dragged = true;
                downY = y;
                hardDrop();
            }
            return true;
        }
        if (phase == UP && !dragged) {
            float third = w / 3f;
            if (x < third) {
                if (!collides(pieceX - 1, pieceY)) pieceX--;
            } else if (x > w - third) {
                if (!collides(pieceX + 1, pieceY)) pieceX++;
            } else {
                rotate();
            }
        }
        return true;
    }

    private void hardDrop() {
        int guard = 0;
        while (!collides(pieceX, pieceY + 1) && guard++ < ROWS) pieceY++;
        lockPiece();
    }

    private void rotate() {
        boolean longPiece = piece[0][0] == 1 && piece[1][0] == 1 && piece[2][0] == 1 && piece[3][0] == 1;
        int size = longPiece ? 4 : 3;
        int[][] rotated = new int[4][4];
        for (int x = 0; x < size; x++) {
            for (int y = 0; y < size; y++) {
                rotated[x][y] = piece[size - 1 - y][x];
            }
        }
        int[][] backup = new int[4][4];
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) backup[x][y] = piece[x][y];
        }
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) piece[x][y] = 0;
        }
        for (int x = 0; x < size; x++) {
            for (int y = 0; y < size; y++) piece[x][y] = rotated[x][y];
        }
        for (int shift = 0; shift <= 2; shift++) {
            if (!collides(pieceX + shift, pieceY)) {
                pieceX += shift;
                return;
            }
            if (!collides(pieceX - shift, pieceY)) {
                pieceX -= shift;
                return;
            }
        }
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) piece[x][y] = backup[x][y];
        }
    }

    @Override
    public String scoreLine() {
        return score + " очков";
    }

    @Override
    public String hint() {
        return "лево/право — сдвиг · центр — поворот · свайп вниз — сброс";
    }
}
