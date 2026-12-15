package com.pocketone.app.games;

import android.graphics.Canvas;

/** Камень-ножницы-бумага против бота, до трёх побед. */
public class RpsGame extends Game {

    private static final String[] NAMES = {"камень", "бумага", "ножницы"};

    private int humanScore;
    private int botScore;
    private int humanChoice = -1;
    private int botChoice = -1;
    private String lastRound = "";
    private float roundTimer;

    public RpsGame() {
        super("rps", "Камень-ножницы-бумага", "настольные", "1", "solo");
    }

    @Override
    protected void onReset() {
        humanScore = 0;
        botScore = 0;
        humanChoice = -1;
        botChoice = -1;
        lastRound = "";
        roundTimer = 0;
    }

    @Override
    public void update(float dt) {
        if (humanChoice < 0) return;
        roundTimer += dt;
        if (roundTimer > 0.9f) {
            humanChoice = -1;
            botChoice = -1;
            roundTimer = 0;
        }
    }

    @Override
    public void draw(Canvas canvas) {
        background(canvas);
        float top = topPad();
        float bottom = h - bottomPad();

        centered(canvas, humanScore + " : " + botScore, top + dp(60), dp(40), color("#F2ECDF"));

        if (humanChoice >= 0) {
            centered(canvas, "вы: " + NAMES[humanChoice], top + dp(110), dp(16), color("#63D9FF"));
            centered(canvas, "бот: " + NAMES[botChoice], top + dp(134), dp(16), color("#7CFFB2"));
            centered(canvas, lastRound, top + dp(170), dp(18),
                    lastRound.startsWith("вы") ? color("#7CFFB2") : color("#E2604F"));
        } else {
            centered(canvas, "выберите ход", top + dp(120), dp(17),
                    android.graphics.Color.argb(170, 169, 162, 148));
        }

        float buttonWidth = (w - dp(48)) / 3f;
        float buttonTop = bottom - dp(120);
        for (int i = 0; i < 3; i++) {
            float left = dp(16) + i * (buttonWidth + dp(8));
            box(canvas, left, buttonTop, left + buttonWidth, buttonTop + dp(72), dp(12),
                    i == humanChoice ? 0xFF1F4A3C : 0xFF1B2A2E);
            centered(canvas, NAMES[i], buttonTop + dp(44), dp(13), color("#F2ECDF"));
        }
    }

    @Override
    public boolean onPointer(int phase, float x, float y) {
        if (phase != UP || over) return true;
        float top = topPad();
        float bottom = h - bottomPad();
        float buttonTop = bottom - dp(120);
        if (y < buttonTop || y > buttonTop + dp(72)) return true;
        float buttonWidth = (w - dp(48)) / 3f;
        int index = (int) ((x - dp(16)) / (buttonWidth + dp(8)));
        if (index < 0 || index > 2) return true;

        humanChoice = index;
        botChoice = random.nextInt(3);
        roundTimer = 0;

        if (humanChoice == botChoice) {
            lastRound = "ничья";
        } else if ((humanChoice == 0 && botChoice == 2)
                || (humanChoice == 1 && botChoice == 0)
                || (humanChoice == 2 && botChoice == 1)) {
            humanScore++;
            lastRound = "вы взяли раунд";
        } else {
            botScore++;
            lastRound = "раунд у бота";
        }
        if (humanScore >= 3 || botScore >= 3) over = true;
        return true;
    }

    @Override
    public String scoreLine() {
        return humanScore + " : " + botScore;
    }

    @Override
    public String hint() {
        return "тап по кнопке внизу · до трёх побед";
    }
}
