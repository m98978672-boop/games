package com.pocketone.app.games;

import android.graphics.Canvas;

/** Крестики-нолики: с ботом на одном телефоне или вдвоём по очереди. */
public class TicTacToeGame extends Game {

    private final boolean bot;
    private final int[] board = new int[9];
    private float originX;
    private float originY;
    private float cell;
    private int turn = 1;
    private int winner;
    private int winsHuman;
    private int winsOther;

    public TicTacToeGame(boolean bot) {
        super(bot ? "tictactoe-bot" : "tictactoe-duel",
                bot ? "Крестики-нолики с ботом" : "Крестики-нолики 1 на 1",
                "настольные", bot ? "1" : "2", bot ? "solo" : "duel");
        this.bot = bot;
    }

    @Override
    protected void onViewport() {
        float field = Math.min(w - dp(40), h - topPad() - bottomPad() - dp(30));
        cell = field / 3f;
        originX = (w - cell * 3) / 2f;
        originY = topPad() + ((h - topPad() - bottomPad()) - cell * 3) / 2f;
    }

    @Override
    protected void onReset() {
        for (int i = 0; i < 9; i++) board[i] = 0;
        turn = 1;
        winner = 0;
    }

    @Override
    public void update(float dt) {
        if (winner != 0) over = true;
    }

    private int checkWinner() {
        int[][] lines = {
                {0, 1, 2}, {3, 4, 5}, {6, 7, 8},
                {0, 3, 6}, {1, 4, 7}, {2, 5, 8},
                {0, 4, 8}, {2, 4, 6}
        };
        for (int[] line : lines) {
            int a = board[line[0]];
            if (a != 0 && a == board[line[1]] && a == board[line[2]]) return a;
        }
        for (int i = 0; i < 9; i++) {
            if (board[i] == 0) return 0;
        }
        return 3;
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float right = originX + cell * 3;
        float bottom = originY + cell * 3;

        box(canvas, originX, originY, right, bottom, dp(14),
                android.graphics.Color.argb(26, 242, 236, 223));
        paint.setColor(android.graphics.Color.argb(70, 99, 217, 255));
        for (int i = 1; i < 3; i++) {
            canvas.drawRect(originX + i * cell - dp(1), originY,
                    originX + i * cell + dp(1), bottom, paint);
            canvas.drawRect(originX, originY + i * cell - dp(1),
                    right, originY + i * cell + dp(1), paint);
        }

        for (int i = 0; i < 9; i++) {
            int col = i % 3;
            int row = i / 3;
            float cx = originX + col * cell + cell / 2f;
            float cy = originY + row * cell + cell / 2f;
            if (board[i] == 1) {
                stroke.setColor(color("#63D9FF"));
                stroke.setStrokeWidth(dp(6));
                float r = cell * 0.26f;
                canvas.drawLine(cx - r, cy - r, cx + r, cy + r, stroke);
                canvas.drawLine(cx - r, cy + r, cx + r, cy - r, stroke);
            } else if (board[i] == 2) {
                stroke.setColor(color("#7CFFB2"));
                stroke.setStrokeWidth(dp(5));
                canvas.drawCircle(cx, cy, cell * 0.27f, stroke);
            }
        }

        String status;
        if (winner == 3) status = "ничья";
        else if (winner == 1) status = bot ? "вы победили" : "победа крестиков";
        else if (winner == 2) status = bot ? "победил бот" : "победа ноликов";
        else status = (turn == 1 ? "крестики" : "нолики") + " ходят";
        centered(canvas, status, bottom + dp(34), dp(17), color("#F2ECDF"));

        if (bot) {
            label(canvas, "счёт: вы " + winsHuman + " · бот " + winsOther,
                    w / 2f, bottom + dp(58), dp(12),
                    android.graphics.Color.argb(170, 169, 162, 148),
                    android.graphics.Paint.Align.CENTER);
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase != UP || over || winner != 0) return true;
        int col = (int) ((x - originX) / cell);
        int row = (int) ((y - originY) / cell);
        if (col < 0 || col > 2 || row < 0 || row > 2) return true;
        int index = row * 3 + col;
        if (board[index] != 0) return true;

        if (bot) {
            if (turn != 1) return true;
            board[index] = 1;
            winner = checkWinner();
            if (winner == 0) {
                turn = 2;
                botMove();
            }
        } else {
            board[index] = turn;
            winner = checkWinner();
            turn = turn == 1 ? 2 : 1;
        }
        if (winner == 1) winsHuman++;
        if (winner == 2) winsOther++;
        if (winner != 0) over = true;
        return true;
    }

    private void botMove() {
        int[] lines = {
                0, 1, 2, 3, 4, 5, 6, 7, 8,
                0, 3, 6, 1, 4, 7, 2, 5, 8,
                0, 4, 8, 2, 4, 6
        };
        int move = findMove(lines, 2);
        if (move < 0) move = findMove(lines, 1);
        if (move < 0 && board[4] == 0) move = 4;
        if (move < 0) {
            int[] corners = {0, 2, 6, 8};
            for (int corner : corners) {
                if (board[corner] == 0 && (move < 0 || random.nextBoolean())) move = corner;
            }
        }
        if (move < 0) {
            for (int i = 0; i < 9; i++) {
                if (board[i] == 0) {
                    move = i;
                    break;
                }
            }
        }
        if (move >= 0) board[move] = 2;
        winner = checkWinner();
        turn = 1;
        if (winner != 0 && winner != 3) over = true;
    }

    private int findMove(int[] lines, int mark) {
        for (int i = 0; i + 2 < lines.length; i += 3) {
            int a = lines[i];
            int b = lines[i + 1];
            int c = lines[i + 2];
            int[] triple = {a, b, c};
            int mine = 0;
            int empty = -1;
            for (int cellIndex : triple) {
                if (board[cellIndex] == mark) mine++;
                else if (board[cellIndex] == 0) empty = cellIndex;
            }
            if (mine == 2 && empty >= 0) return empty;
        }
        return -1;
    }

    @Override
    public String scoreLine() {
        return bot ? winsHuman + " : " + winsOther : (winner == 0 ? "ход " + (turn == 1 ? "×" : "○") : "конец");
    }

    @Override
    public String hint() {
        return bot ? "тап по клетке · вы крестики, бот нолики" : "двое на одном телефоне: × и ○ по очереди";
    }
}
