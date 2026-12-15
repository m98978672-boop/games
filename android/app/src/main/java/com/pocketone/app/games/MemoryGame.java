package com.pocketone.app.games;

import android.graphics.Canvas;

/** Мемори: 8 пар карточек, открываем по две. */
public class MemoryGame extends Game {

    private static final int SIZE = 4;
    private static final String[] MARKS = {"А", "Б", "В", "Г", "Д", "Е", "Ж", "З"};

    private final int[] value = new int[SIZE * SIZE];
    private final boolean[] shown = new boolean[SIZE * SIZE];
    private final boolean[] done = new boolean[SIZE * SIZE];
    private float originX;
    private float originY;
    private float cell;
    private int first = -1;
    private int second = -1;
    private float pairTimer;
    private int moves;
    private int matches;

    public MemoryGame() {
        super("memory", "Мемори", "логика", "1", "solo");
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
        for (int i = 0; i < value.length; i++) {
            value[i] = i % MARKS.length;
            shown[i] = false;
            done[i] = false;
        }
        for (int i = value.length - 1; i > 0; i--) {
            int j = random.nextInt(i + 1);
            int swap = value[i];
            value[i] = value[j];
            value[j] = swap;
        }
        first = -1;
        second = -1;
        pairTimer = 0;
        moves = 0;
        matches = 0;
    }

    @Override
    public void update(float dt) {
        if (second < 0) return;
        pairTimer += dt;
        if (pairTimer < 0.65f) return;
        if (value[first] == value[second]) {
            done[first] = true;
            done[second] = true;
            matches++;
            if (matches == MARKS.length) over = true;
        } else {
            shown[first] = false;
            shown[second] = false;
        }
        first = -1;
        second = -1;
        pairTimer = 0;
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        for (int i = 0; i < value.length; i++) {
            int col = i % SIZE;
            int row = i / SIZE;
            float left = originX + col * cell + dp(5);
            float top = originY + row * cell + dp(5);
            boolean visible = shown[i] || done[i];
            box(canvas, left, top, left + cell - dp(10), top + cell - dp(10), dp(9),
                    done[i] ? 0xFF1F4A3C : visible ? 0xFF22343C : 0xFF15211F);
            String mark = visible ? MARKS[value[i]] : "?";
            label(canvas, mark, left + (cell - dp(10)) / 2f, top + (cell - dp(10)) / 2f + dp(9),
                    dp(24), visible ? color("#F2ECDF") : color("#4A5A57"),
                    android.graphics.Paint.Align.CENTER);
        }

        if (over) {
            centered(canvas, "все пары найдены за " + moves + " ходов",
                    originY + cell * SIZE + dp(26), dp(17), color("#7CFFB2"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase != UP || over || second >= 0) return true;
        int col = (int) ((x - originX) / cell);
        int row = (int) ((y - originY) / cell);
        if (col < 0 || row < 0 || col >= SIZE || row >= SIZE) return true;
        int index = row * SIZE + col;
        if (done[index] || shown[index]) return true;

        shown[index] = true;
        if (first < 0) {
            first = index;
            moves++;
        } else {
            second = index;
            pairTimer = 0;
        }
        return true;
    }

    @Override
    public String scoreLine() {
        return matches + "/" + MARKS.length + " пар";
    }

    @Override
    public String hint() {
        return "открывайте по две карточки: одинаковые остаются";
    }
}
