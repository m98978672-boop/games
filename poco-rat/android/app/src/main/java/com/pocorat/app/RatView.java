package com.pocorat.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.os.SystemClock;
import android.os.Vibrator;
import android.util.AttributeSet;
import android.view.MotionEvent;
import android.view.View;

import java.util.Random;

/**
 * Крыска для оверлея поверх других приложений (и для превью на главном экране).
 * Рисуется на Canvas кодом: объём дают тень, блик, поворот по курсу,
 * подпрыгивание при прыжке и фурра-детали (ушки, усы, хвост, лапки).
 * Настоящая 3D-версия той же крыски — в веб-версии poco-rat/index.html (Three.js);
 * здесь специально лёгкий рисунок, чтобы крыска не ела батарею Poco X6 5G
 * и не мешала другим приложениям даже на 120 Гц экране.
 */
public class RatView extends View {
    public static final int TOY_CHEESE = 0;
    public static final int TOY_YARN = 1;
    public static final int TOY_BELL = 2;

    private static final int ST_WANDER = 0, ST_SNIFF = 1, ST_GROOM = 2,
            ST_SLEEP = 3, ST_CHASE = 4, ST_NIBBLE = 5, ST_TOUCH = 6;

    /* шерсть: [основной, живот, розовый, тёмный контур] — все цвета полностью непрозрачные (FF) */
    private static final int[][] FURS = {
            {0xFF9AA3AD, 0xFFDFE6EC, 0xFFF49BB4, 0xFF5F6873},
            {0xFFEFE7DA, 0xFFFFFFFF, 0xFFF49BB4, 0xFFB8AD9C},
            {0xFFC47B4A, 0xFFF2CF9F, 0xFFF4A9A0, 0xFF8A4F26},
            {0xFF6F4B34, 0xFFB08A68, 0xFFD18A96, 0xFF4A2E1D},
            {0xFFE8A7B8, 0xFFFDE3EC, 0xFFF2728C, 0xFFB85C7A}
    };

    private final Random rnd = new Random();
    private float density = 1f;
    private float x, y, heading, speed, runPhase;
    private int state = ST_WANDER;
    private float stateT, idleT, hopT = -1;
    private float tx, ty;              // цель бега
    private boolean paused, attached, inited, touchDown;
    /** крыска сейчас на рабочем столе (служба определяет по UsageStats) */
    private boolean onHome = true;
    private float poseSit, poseSleep;
    private float blinkT, nextBlink = 3f;
    private String thought = "";
    private float thoughtT;

    /* игрушка */
    private int toyKind = TOY_CHEESE;
    private float toyX, toyY, toyVX, toyVY, toyScale = 1f, toyHiddenT, biteT;
    private boolean toyVisible = true;

    /* сердечки */
    private static final int MAX_HEARTS = 20;
    private final float[] hx = new float[MAX_HEARTS], hy = new float[MAX_HEARTS],
            hvx = new float[MAX_HEARTS], hvy = new float[MAX_HEARTS], hl = new float[MAX_HEARTS];

    private final Paint furPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint bellyPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pinkPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint darkPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint whitePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint tailPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint shadowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint heartPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint cheesePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint cheeseHolePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint yarnPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint yarnDarkPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint bellPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint linePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint outlinePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint highlightPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();
    private final Path tailPath = new Path();
    private long lastMs;
    private float speedMult = 1f;

    public RatView(Context c) { super(c); init(c); }
    public RatView(Context c, AttributeSet a) { super(c, a); init(c); }

    private void init(Context c) {
        density = getResources().getDisplayMetrics().density;
        furPaint.setStyle(Paint.Style.FILL);
        bellyPaint.setStyle(Paint.Style.FILL);
        pinkPaint.setStyle(Paint.Style.FILL);
        darkPaint.setStyle(Paint.Style.FILL);
        whitePaint.setStyle(Paint.Style.FILL);
        whitePaint.setColor(0xFFFFFFFF);
        darkPaint.setColor(0xFF191314);
        tailPaint.setStyle(Paint.Style.STROKE);
        tailPaint.setStrokeCap(Paint.Cap.ROUND);
        tailPaint.setStrokeJoin(Paint.Join.ROUND);
        tailPaint.setColor(0xFFD8A2A8);
        shadowPaint.setStyle(Paint.Style.FILL);
        shadowPaint.setColor(0x66000000);
        heartPaint.setTextAlign(Paint.Align.CENTER);
        heartPaint.setColor(0xFFFF4D6D);
        cheesePaint.setStyle(Paint.Style.FILL);
        cheesePaint.setColor(0xFFFFC83D);
        cheeseHolePaint.setStyle(Paint.Style.FILL);
        cheeseHolePaint.setColor(0xFFE09A17);
        yarnPaint.setColor(0xFFE84F7A);
        yarnDarkPaint.setColor(0xFFC22E5C);
        bellPaint.setColor(0xFFFFC400);
        linePaint.setStyle(Paint.Style.STROKE);
        linePaint.setColor(0xFFFFFFFF);
        outlinePaint.setStyle(Paint.Style.STROKE);
        outlinePaint.setStrokeCap(Paint.Cap.ROUND);
        highlightPaint.setStyle(Paint.Style.FILL);
        reloadPrefs();
    }

    /** настройки из SharedPreferences «rat»: скорость и цвет шерсти. */
    public void reloadPrefs() {
        SharedPreferences p = getContext().getSharedPreferences("rat", Context.MODE_PRIVATE);
        speedMult = p.getFloat("speed_mult", 1f);
        onHome = p.getBoolean("home_only", true);
        int fur = p.getInt("fur", 0);
        if (fur < 0 || fur >= FURS.length) fur = 0;
        furPaint.setColor(FURS[fur][0]);
        bellyPaint.setColor(FURS[fur][1]);
        pinkPaint.setColor(FURS[fur][2]);
        outlinePaint.setColor(FURS[fur][3]);
        highlightPaint.setColor(FURS[fur][1]);
        // Крыска полностью непрозрачная: ни один слой с альфой < 255.
        // (Полупрозрачная только тень под ней — иначе не видно, где рабочий стол.)
        furPaint.setAlpha(255);
        bellyPaint.setAlpha(255);
        pinkPaint.setAlpha(255);
        darkPaint.setAlpha(255);
        whitePaint.setAlpha(255);
        outlinePaint.setAlpha(255);
        highlightPaint.setAlpha(255);
        tailPaint.setAlpha(255);
        linePaint.setAlpha(255);
    }

    /** Служба сообщает режиму: крыска сейчас на главном экране или в приложении. */
    public void setOnHomeScreen(boolean v) {
        if (onHome != v) {
            onHome = v;
            if (v) say("\uD83C\uDFE0 Дома!");
        }
    }

    public boolean isOnHomeScreen() { return onHome; }

    public boolean isPaused() { return paused; }

    public void setPaused(boolean v) {
        paused = v;
        if (v) say("\uD83D\uDCA4");
    }

    /** бросить игрушку: 0 — сыр, 1 — клубок, 2 — шарик с колокольчиком */
    public void throwToy(int kind) {
        toyKind = kind;
        toyVisible = true;
        toyHiddenT = 0;
        toyScale = 1f;
        biteT = 0;
        float m = dp(40);
        for (int i = 0; i < 12; i++) {
            toyX = m + rnd.nextFloat() * Math.max(1, getWidth() - 2 * m);
            toyY = m + rnd.nextFloat() * Math.max(1, getHeight() - 2 * m);
            if (Math.hypot(toyX - x, toyY - y) > dp(130)) break;
        }
        if (kind == TOY_CHEESE) {
            toyVX = toyVY = 0;
            say("\uD83E\uDDC0 Сыр!");
        } else {
            float a = (float) (Math.atan2(y - toyY, x - toyX) + (rnd.nextFloat() - 0.5));
            float sp = dp(kind == TOY_YARN ? 190 : 170);
            toyVX = (float) Math.cos(a) * sp;
            toyVY = (float) Math.sin(a) * sp;
            say(kind == TOY_YARN ? "\uD83E\uDDF6 Клубок!" : "\uD83D\uDD14 Шарик!");
        }
        state = ST_CHASE;
        invalidate();
    }

    /** крыска подпрыгивает от радости */
    public void cheer() {
        if (inited) {
            hopT = 0;
            burstHearts(4);
            say("\uD83D\uDC00 Писк!");
            vibrate(20);
        }
    }

    private float dp(float v) { return v * density; }
    private float rr(float a, float b) { return a + rnd.nextFloat() * (b - a); }

    private void say(String s) { thought = s; thoughtT = 1.7f; }

    private void vibrate(int ms) {
        try {
            Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) v.vibrate(ms);
        } catch (Exception ignored) { }
    }

    private void burstHearts(int n) {
        for (int i = 0; i < MAX_HEARTS && n > 0; i++) {
            if (hl[i] > 0) continue;
            hl[i] = rr(0.7f, 1.2f);
            hx[i] = x + rr(-dp(10), dp(10));
            hy[i] = y - dp(26);
            hvx[i] = rr(-dp(14), dp(14));
            hvy[i] = rr(-dp(55), -dp(30));
            n--;
        }
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        attached = true;
        lastMs = SystemClock.elapsedRealtime();
        postInvalidateOnAnimation();
    }

    @Override protected void onDetachedFromWindow() {
        attached = false;
        super.onDetachedFromWindow();
    }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        super.onSizeChanged(w, h, ow, oh);
        if (!inited && w > 0 && h > 0) {
            inited = true;
            x = w * 0.35f; y = h * 0.62f;
            heading = -0.5f;
            toyX = w * 0.68f; toyY = h * 0.4f;
            pickWander();
            say("\uD83D\uDC00 Привет! Я Пискля!");
        }
    }

    private void pickWander() {
        if (getWidth() == 0) return;
        float m = dp(48);
        if (onHome) {
            // На рабочем столе бегаем по сетке ячеек иконок Poco Launcher (4x6):
            // так крыска буквально играет «по иконкам» главного экрана.
            int cols = 4, rows = 6;
            int col = rnd.nextInt(cols), row = rnd.nextInt(rows);
            tx = (col + 0.5f) * getWidth() / cols + rr(-dp(12), dp(12));
            ty = (row + 0.5f) * getHeight() / rows + rr(-dp(12), dp(12));
            tx = clamp(tx, m, Math.max(m, getWidth() - m));
            ty = clamp(ty, m, Math.max(m, getHeight() - m));
        } else {
            tx = m + rnd.nextFloat() * Math.max(1, getWidth() - 2 * m);
            ty = m + rnd.nextFloat() * Math.max(1, getHeight() - 2 * m);
        }
        state = ST_WANDER;
    }

    private void pickIdle() {
        float r = rnd.nextFloat();
        if (idleT > 26f || r < 0.07f) { state = ST_SLEEP; stateT = rr(5f, 8f); say("\uD83D\uDCA4"); }
        else if (r < 0.45f) { state = ST_SNIFF; stateT = rr(1.1f, 1.9f); }
        else if (r < 0.75f) { state = ST_GROOM; stateT = rr(2.2f, 3.2f); say("\uD83D\uDC39 Умываюсь"); }
        else pickWander();
    }

    private float angleDiff(float from, float to) {
        float d = (to - from) % (float) (Math.PI * 2);
        if (d > Math.PI) d -= (float) (Math.PI * 2);
        if (d < -Math.PI) d += (float) (Math.PI * 2);
        return d;
    }

    /** бег к точке; true — дошли */
    private boolean runTo(float px, float py, float wantSpeedDp, float arriveDp, float dt) {
        float dx = px - x, dy = py - y;
        float dist = (float) Math.hypot(dx, dy);
        if (dist < dp(arriveDp)) {
            speed = Math.max(0, speed - dp(420) * dt);
            return true;
        }
        float desired = (float) Math.atan2(dy, dx);
        float turn = clamp(angleDiff(heading, desired), -7f * dt, 7f * dt);
        heading += turn;
        float sp = dp(wantSpeedDp) * speedMult;
        if (dist < dp(56)) sp *= clamp(dist / dp(56), 0.35f, 1f);
        speed += clamp(sp - speed, -dp(520) * dt, dp(330) * dt);
        x += (float) Math.cos(heading) * speed * dt;
        y += (float) Math.sin(heading) * speed * dt;
        return false;
    }

    private static float clamp(float v, float a, float b) { return Math.max(a, Math.min(b, v)); }

    private void pounce() {
        hopT = 0;
        float dx = toyX - x, dy = toyY - y;
        float len = (float) Math.hypot(dx, dy);
        if (len < 1) len = 1;
        float pow = dp(rr(190f, 280f));
        toyVX = dx / len * pow + rr(-dp(40), dp(40));
        toyVY = dy / len * pow + rr(-dp(40), dp(40));
        burstHearts(3);
        vibrate(25);
        say(toyKind == TOY_YARN ? "\uD83E\uDDF6 Поймала!" : "\uD83D\uDD14 Дзынь!");
    }

    private void update(float dt, float t) {
        stateT -= dt;
        thoughtT -= dt;
        for (int i = 0; i < MAX_HEARTS; i++) {
            if (hl[i] <= 0) continue;
            hl[i] -= dt;
            hx[i] += hvx[i] * dt;
            hy[i] += hvy[i] * dt;
        }
        if (hopT >= 0) {
            hopT += dt / 0.45f;
            if (hopT >= 1) hopT = -1;
        }
        if (toyHiddenT > 0) {
            toyHiddenT -= dt;
            if (toyHiddenT <= 0) {
                toyVisible = true;
                toyScale = 0.08f;
                float m = dp(52);
                toyX = m + rnd.nextFloat() * Math.max(1, getWidth() - 2 * m);
                toyY = m + rnd.nextFloat() * Math.max(1, getHeight() - 2 * m);
                say("\uD83E\uDDC0 Новый сыр!");
            }
        } else if (toyVisible && toyKind != TOY_CHEESE) {
            toyX += toyVX * dt;
            toyY += toyVY * dt;
            float fr = (float) Math.pow(0.45, dt);
            toyVX *= fr; toyVY *= fr;
            float r = dp(16), m2 = r + dp(6);
            if (toyX < m2) { toyX = m2; toyVX = Math.abs(toyVX) * 0.82f; }
            if (toyX > getWidth() - m2) { toyX = getWidth() - m2; toyVX = -Math.abs(toyVX) * 0.82f; }
            if (toyY < m2) { toyY = m2; toyVY = Math.abs(toyVY) * 0.82f; }
            if (toyY > getHeight() - m2) { toyY = getHeight() - m2; toyVY = -Math.abs(toyVY) * 0.82f; }
        }
        if (toyVisible && toyKind == TOY_CHEESE && toyScale < 1f) {
            toyScale = Math.min(1f, toyScale + dt * 1.2f);
        }

        if (paused) {
            speed = 0;
            poseSleep += (1f - poseSleep) * clamp(dt * 5, 0, 1);
            poseSit += (0f - poseSit) * clamp(dt * 5, 0, 1);
            if (thoughtT <= 0) say("\uD83D\uDCA4");
            return;
        }
        poseSleep += ((state == ST_SLEEP ? 1f : 0f) - poseSleep) * clamp(dt * 4, 0, 1);
        boolean sitWanted = state == ST_GROOM || state == ST_NIBBLE;
        poseSit += ((sitWanted ? 1f : 0f) - poseSit) * clamp(dt * 6, 0, 1);
        idleT += dt;

        switch (state) {
            case ST_WANDER:
                if (runTo(tx, ty, rr(105f, 135f), 20, dt)) {
                    if (onHome && rnd.nextFloat() < 0.4f) {
                        // добежала до ячейки с иконкой — поиграла с ней
                        String[] homeEmoji = {"\uD83D\uDCF1", "\uD83C\uDFE0", "\u2B50", "\u2764\uFE0F",
                                "\uD83D\uDD0D", "\uD83C\uDFAE", "\uD83D\uDCAC"};
                        say(homeEmoji[rnd.nextInt(homeEmoji.length)]);
                        burstHearts(1);
                    }
                    if (rnd.nextFloat() < 0.4f && toyVisible) { state = ST_CHASE; }
                    else pickIdle();
                }
                break;
            case ST_CHASE:
                if (!toyVisible) { pickWander(); break; }
                float sp = toyKind == TOY_CHEESE ? 105 : 185;
                float arr = toyKind == TOY_CHEESE ? 30 : 26;
                if (runTo(toyX, toyY, sp, arr, dt)) {
                    if (toyKind == TOY_CHEESE) {
                        state = ST_NIBBLE; stateT = 3.2f; biteT = 0;
                        say("\uD83E\uDDC0 Ням-ням!");
                    } else {
                        pounce();
                        if (rnd.nextFloat() < 0.5f) state = ST_CHASE; else pickWander();
                    }
                }
                break;
            case ST_TOUCH:
                if (runTo(tx, ty, 200, touchDown ? 26 : 16, dt) && !touchDown) {
                    state = ST_SNIFF; stateT = 1.2f;
                }
                break;
            case ST_NIBBLE:
                speed = Math.max(0, speed - dp(600) * dt);
                heading += clamp(angleDiff(heading, (float) Math.atan2(toyY - y, toyX - x)), -6f * dt, 6f * dt);
                biteT += dt;
                if (biteT > 0.62f) {
                    biteT = 0;
                    toyScale = Math.max(0.3f, toyScale * 0.84f);
                    burstHearts(1);
                    vibrate(12);
                    if (toyScale <= 0.31f) {
                        toyVisible = false;
                        toyHiddenT = 1.6f;
                        say("\uD83E\uDDC0\uD83D\uDE0B Съела весь сыр!");
                        burstHearts(5);
                        vibrate(35);
                        state = ST_SNIFF; stateT = 1f;
                    }
                }
                if (stateT <= 0 && state == ST_NIBBLE) pickWander();
                break;
            case ST_SNIFF:
                speed = Math.max(0, speed - dp(600) * dt);
                if (stateT <= 0) pickIdle();
                break;
            case ST_GROOM:
                speed = 0;
                if (stateT <= 0) pickIdle();
                break;
            case ST_SLEEP:
                speed = 0;
                if (thoughtT <= 0) say("\uD83D\uDCA4");
                if (stateT <= 0) { pickWander(); idleT = 0; }
                break;
            default: break;
        }
        if (state != ST_SLEEP && state != ST_NIBBLE) idleT = Math.min(idleT, 26.5f);
        if (speed > dp(16)) idleT = 0;

        float m = dp(30);
        x = clamp(x, m, Math.max(m, getWidth() - m));
        y = clamp(y, m, Math.max(m, getHeight() - m));
        runPhase += dt * (3 + speed / dp(40));
        blinkT += dt;
        if (blinkT > nextBlink + 0.13f) { blinkT = 0; nextBlink = rr(2.2f, 4.2f); }
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!inited) return false;
        float px = e.getX(), py = e.getY();
        if (e.getAction() == MotionEvent.ACTION_DOWN) {
            touchDown = true;
            if (Math.hypot(px - x, py - y) < dp(52)) {
                cheer();
                return true;
            }
            if (toyVisible && Math.hypot(px - toyX, py - toyY) < dp(34)) {
                state = ST_CHASE;
                say(toyKind == TOY_CHEESE ? "\uD83E\uDDC0 Сыр!" : "\uD83E\uDDF6 Играю!");
                return true;
            }
            tx = px; ty = py;
            if (state != ST_NIBBLE) state = ST_TOUCH;
            say("\uD83D\uDC00 Бегу!");
            return true;
        } else if (e.getAction() == MotionEvent.ACTION_MOVE && touchDown) {
            tx = px; ty = py;
            if (state != ST_NIBBLE && state != ST_CHASE) state = ST_TOUCH;
            return true;
        } else if (e.getAction() == MotionEvent.ACTION_UP || e.getAction() == MotionEvent.ACTION_CANCEL) {
            touchDown = false;
            return true;
        }
        return super.onTouchEvent(e);
    }

    private void oval(Canvas c, Paint p, float cx, float cy, float rx, float ry) {
        rect.set(cx - rx, cy - ry, cx + rx, cy + ry);
        c.drawOval(rect, p);
    }

    private void drawToy(Canvas c) {
        if (!toyVisible) return;
        float s = toyScale;
        c.save();
        c.translate(toyX, toyY);
        c.rotate((float) Math.toDegrees(0)); // ориентация не нужна, сыр рисуем камерой вверх
        if (toyKind == TOY_CHEESE) {
            float w = dp(34) * s, hgt = dp(27) * s;
            // тень
            shadowPaint.setAlpha(70);
            oval(c, shadowPaint, 0, dp(9) * s, w * 0.95f, hgt * 0.55f);
            shadowPaint.setAlpha(255);
            Path p = new Path();
            p.moveTo(-w, hgt * 0.55f);
            p.lineTo(w, hgt * 0.55f);
            p.lineTo(-w, -hgt * 0.75f);
            p.close();
            c.drawPath(p, cheesePaint);
            oval(c, cheeseHolePaint, -w * 0.35f, hgt * 0.1f, dp(5.5f) * s, dp(4.5f) * s);
            oval(c, cheeseHolePaint, w * 0.25f, hgt * 0.32f, dp(4f) * s, dp(3.4f) * s);
            oval(c, cheeseHolePaint, -w * 0.1f, -hgt * 0.35f, dp(3.4f) * s, dp(3f) * s);
        } else if (toyKind == TOY_YARN) {
            shadowPaint.setAlpha(70);
            oval(c, shadowPaint, 0, dp(7), dp(17), dp(8));
            shadowPaint.setAlpha(255);
            oval(c, yarnPaint, 0, 0, dp(16), dp(16));
            yarnDarkPaint.setStyle(Paint.Style.STROKE);
            yarnDarkPaint.setStrokeWidth(dp(2.2f));
            rect.set(-dp(15), -dp(15), dp(15), dp(15));
            c.drawArc(rect, 20, 130, false, yarnDarkPaint);
            c.drawArc(rect, 170, 120, false, yarnDarkPaint);
            rect.set(-dp(11), -dp(11), dp(11), dp(11));
            c.drawArc(rect, 60, 200, false, yarnDarkPaint);
            yarnDarkPaint.setStyle(Paint.Style.FILL);
        } else {
            shadowPaint.setAlpha(70);
            oval(c, shadowPaint, 0, dp(7), dp(15), dp(7));
            shadowPaint.setAlpha(255);
            oval(c, bellPaint, 0, 0, dp(14), dp(14));
            bellPaint.setStyle(Paint.Style.STROKE);
            rect.set(-dp(13), -dp(13), dp(13), dp(13));
            c.drawArc(rect, 15, 150, false, bellPaint);
            bellPaint.setStyle(Paint.Style.FILL);
            oval(c, bellPaint, 0, -dp(13), dp(4), dp(4));
        }
        c.restore();
    }

    @Override protected void onDraw(Canvas c) {
        super.onDraw(c);
        long now = SystemClock.elapsedRealtime();
        float dt = clamp((now - lastMs) / 1000f, 0f, 0.05f);
        lastMs = now;
        if (!inited || getWidth() == 0) { if (attached) postInvalidateOnAnimation(); return; }
        update(dt, now / 1000f);
        drawToy(c);
        drawRat(c, now / 1000f);
        // сердечки
        heartPaint.setTextSize(dp(17));
        for (int i = 0; i < MAX_HEARTS; i++) {
            if (hl[i] <= 0) continue;
            heartPaint.setAlpha((int) (255 * clamp(hl[i], 0, 1)));
            c.drawText("\u2665", hx[i], hy[i], heartPaint);
        }
        heartPaint.setAlpha(255);
        if (thoughtT > 0 && thought.length() > 0) {
            heartPaint.setTextSize(dp(19));
            heartPaint.setColor(0xFFFFFFFF);
            // белая подложка-облачко
            shadowPaint.setColor(0xFFFFFFFF);
            float tw = heartPaint.measureText(thought);
            rect.set(x - tw / 2 - dp(9), y - dp(66), x + tw / 2 + dp(9), y - dp(38));
            c.drawRoundRect(rect, dp(13), dp(13), shadowPaint);
            shadowPaint.setColor(0x66000000);
            c.drawText(thought, x, y - dp(44), heartPaint);
            heartPaint.setColor(0xFFFF4D6D);
        }
        if (attached) postInvalidateOnAnimation();
    }

    private void drawRat(Canvas c, float t) {
        float L = dp(30), W = dp(19);
        float hop = hopT >= 0 ? (float) Math.sin(hopT * Math.PI) : 0;
        float pop = 1 + hop * 0.1f;
        float breathe = state == ST_SLEEP || paused ? (float) Math.sin(t * 2.1) * 0.04f : 0;
        float sit = poseSit, sleep = poseSleep;

        // тень (не поворачиваем)
        c.save();
        c.translate(x + dp(3), y + dp(7) + hop * dp(5));
        c.rotate((float) Math.toDegrees(heading));
        shadowPaint.setAlpha((int) (80 - hop * 30));
        oval(c, shadowPaint, 0, 0, L * (1 - hop * 0.15f), W * (1 - hop * 0.15f));
        shadowPaint.setAlpha(255);
        c.restore();

        c.save();
        c.translate(x, y - hop * dp(15));
        c.rotate((float) Math.toDegrees(heading));
        c.scale(pop * (1 - 0.2f * sit - 0.28f * sleep), pop * (1 + 0.12f * sit + 0.28f * sleep + breathe));

        // хвост
        float wave = (float) Math.sin(t * (speed > dp(30) ? 9 : 4)) * dp(11);
        tailPaint.setStrokeWidth(dp(3.6f));
        tailPath.reset();
        tailPath.moveTo(-L + dp(5), 0);
        tailPath.quadTo(-L - dp(16), wave, -L - dp(38), wave * 1.7f + (float) Math.sin(t * 3.1) * dp(6));
        if (sleep > 0.05f) {
            tailPath.reset();
            tailPath.moveTo(-L + dp(5), dp(4));
            tailPath.quadTo(-L - dp(6), dp(13), -L + dp(7), dp(5));
        }
        c.drawPath(tailPath, tailPaint);

        // лапки (диагональная пара в противофазе)
        float amp = clamp(speed / dp(150), 0, 1) * dp(6);
        float ph = runPhase;
        float[][] legs = {{-L * 0.55f, -W * 0.82f, ph}, {L * 0.55f, -W * 0.82f, ph + (float) Math.PI},
                {-L * 0.55f, W * 0.82f, ph + (float) Math.PI}, {L * 0.55f, W * 0.82f, ph}};
        for (float[] lg : legs) {
            if (sleep > 0.1f) continue;
            float off = (float) Math.sin(lg[2]) * amp;
            oval(c, furPaint, lg[0] + off, lg[1], dp(7), dp(4.6f));
            oval(c, pinkPaint, lg[0] + off + dp(4.5f), lg[1], dp(3.4f), dp(2.4f));
        }

        // тело и животик — всё сплошное, поверх — тёмный контур, чтобы крыска
        // не сливалась с обоями и иконками рабочего стола
        oval(c, furPaint, 0, 0, L, W);
        oval(c, bellyPaint, dp(3), dp(3), L * 0.76f, W * 0.7f);
        oval(c, highlightPaint, -dp(7), -dp(7), dp(16), dp(7));
        outlinePaint.setStrokeWidth(dp(1.8f));
        oval(c, outlinePaint, 0, 0, L, W);

        // голова
        float hx = L - dp(4) - sit * dp(11) - sleep * dp(13);
        float hy = sleep * dp(8);
        float hbob = state == ST_NIBBLE ? (float) Math.sin(t * 11) * dp(2.4f) : 0;
        float sniff = state == ST_SNIFF ? (float) Math.sin(t * 9) * dp(2) : 0;
        hx += hbob + sniff;
        float hr = dp(13.5f) * (1 + sit * 0.08f);
        // уши
        float earOff = (sleep > 0.5f ? dp(2) : dp(0));
        oval(c, furPaint, hx - dp(8), hy - dp(11) + earOff, dp(9), dp(9));
        oval(c, furPaint, hx - dp(8), hy + dp(11) - earOff, dp(9), dp(9));
        oval(c, outlinePaint, hx - dp(8), hy - dp(11) + earOff, dp(9), dp(9));
        oval(c, outlinePaint, hx - dp(8), hy + dp(11) - earOff, dp(9), dp(9));
        oval(c, pinkPaint, hx - dp(8), hy - dp(11) + earOff, dp(5.2f), dp(5.2f));
        oval(c, pinkPaint, hx - dp(8), hy + dp(11) - earOff, dp(5.2f), dp(5.2f));
        // череп и мордочка
        oval(c, furPaint, hx, hy, hr * 1.08f, hr * 0.95f);
        oval(c, outlinePaint, hx, hy, hr * 1.08f, hr * 0.95f);
        oval(c, bellyPaint, hx + dp(9), hy, dp(9), dp(6.4f));
        // нос
        float nosePulse = state == ST_SNIFF ? 1 + (float) Math.sin(t * 14) * 0.18f : 1f;
        oval(c, pinkPaint, hx + dp(17), hy, dp(3.2f) * nosePulse, dp(2.6f) * nosePulse);
        // глаза (сон — закрыты)
        boolean blink = blinkT <= 0.13f;
        if (sleep > 0.4f || paused) {
            linePaint.setStrokeWidth(dp(1.3f));
            c.drawLine(hx + dp(3), hy - dp(5), hx + dp(8), hy - dp(5), linePaint);
            c.drawLine(hx + dp(3), hy + dp(5), hx + dp(8), hy + dp(5), linePaint);
        } else if (!blink) {
            oval(c, darkPaint, hx + dp(5), hy - dp(5.5f), dp(2.7f), dp(3.1f));
            oval(c, darkPaint, hx + dp(5), hy + dp(5.5f), dp(2.7f), dp(3.1f));
            oval(c, whitePaint, hx + dp(6), hy - dp(6.5f), dp(1), dp(1));
            oval(c, whitePaint, hx + dp(6), hy + dp(4.5f), dp(1), dp(1));
        }
        // усы (сплошные белые)
        if (sleep < 0.4f) {
            linePaint.setStrokeWidth(dp(1f));
            c.drawLine(hx + dp(12), hy - dp(2), hx + dp(25), hy - dp(9), linePaint);
            c.drawLine(hx + dp(13), hy, hx + dp(26), hy - dp(3), linePaint);
            c.drawLine(hx + dp(12), hy + dp(2), hx + dp(25), hy + dp(9), linePaint);
        }
        // передние лапки при сидении/умывании
        if (sit > 0.15f) {
            float pawBob = state == ST_GROOM ? (float) Math.sin(t * 6) * dp(2.5f) : 0;
            oval(c, pinkPaint, hx + dp(7), hy - dp(10) + pawBob, dp(4), dp(3));
            oval(c, pinkPaint, hx + dp(7), hy + dp(10) - pawBob, dp(4), dp(3));
        }
        c.restore();
    }
}
