package com.pocketone.app.ui;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Random;

/**
 * «Танчики» — дань уважения Battle City: кирпичные стены, орёл-база, волны врагов.
 * Два игрока играют на одном телефоне: у каждого свой крест и кнопка огня,
 * плюс аппаратная клавиатура (WASD / стрелки).
 */
public class TanksView extends View {

    public interface Listener {
        void onExit();
    }

    private static final int COLS = 26;
    private static final int ROWS = 18;
    private static final int EMPTY = 0;
    private static final int BRICK = 1;
    private static final int STEEL = 2;
    private static final int BASE = 3;
    private static final int WATER = 4;

    private static final int UP = 0;
    private static final int RIGHT = 1;
    private static final int DOWN = 2;
    private static final int LEFT = 3;

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF rect = new RectF();
    private final Random random = new Random();
    private final float density;
    private final List<Tank> tanks = new ArrayList<>();
    private final List<Bullet> bullets = new ArrayList<>();
    private final List<Spark> sparks = new ArrayList<>();
    private final int[] map = new int[COLS * ROWS];
    private final boolean[] keys = new boolean[256];
    private final android.util.SparseIntArray pads = new android.util.SparseIntArray();

    private Listener listener;
    private int playerCount = 2;
    private int cell;
    private float originX;
    private float originY;
    private long lastFrame;
    private boolean running;
    private boolean paused;
    private boolean gameOver;
    private boolean victory;
    private int wave = 1;
    private int enemiesLeft;
    private int score;
    private long spawnTimer;
    private long messageUntil;

    public TanksView(Context context) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        setFocusable(true);
        setFocusableInTouchMode(true);
        text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        stroke.setStyle(Paint.Style.STROKE);
    }

    public void setListener(Listener listener) {
        this.listener = listener;
    }

    public void start(int players) {
        playerCount = players;
        wave = 1;
        score = 0;
        running = true;
        paused = false;
        gameOver = false;
        victory = false;
        buildLevel();
        lastFrame = SystemClock.uptimeMillis();
        postInvalidateOnAnimation();
    }

    public void stop() {
        running = false;
    }

    private void buildLevel() {
        java.util.Arrays.fill(map, EMPTY);
        // кирпичные «кварталы»
        for (int y = 2; y < ROWS - 3; y += 3) {
            for (int x = 2; x < COLS - 2; x += 4) {
                if (random.nextFloat() < 0.72f) {
                    map[index(x, y)] = BRICK;
                    map[index(x + 1, y)] = BRICK;
                    if (random.nextFloat() < 0.6f) map[index(x, y + 1)] = BRICK;
                }
            }
        }
        for (int i = 0; i < 7; i++) {
            int x = 1 + random.nextInt(COLS - 2);
            int y = 3 + random.nextInt(ROWS - 8);
            map[index(x, y)] = STEEL;
        }
        for (int i = 0; i < 5; i++) {
            int x = 3 + random.nextInt(COLS - 6);
            int y = 6 + random.nextInt(6);
            map[index(x, y)] = WATER;
            map[index(x + 1, y)] = WATER;
        }
        // чистое место под игроков и базу
        for (int x = COLS / 2 - 5; x <= COLS / 2 + 5; x++) {
            for (int y = ROWS - 4; y < ROWS; y++) map[index(x, y)] = EMPTY;
        }
        for (int y = 0; y < 3; y++) {
            for (int x = 0; x < COLS; x++) map[index(x, y)] = EMPTY;
        }
        // база-орёл с кирпичной защитой
        int bx = COLS / 2;
        int by = ROWS - 2;
        for (int x = bx - 1; x <= bx + 1; x++) {
            for (int y = by - 1; y <= by; y++) map[index(x, y)] = EMPTY;
        }
        map[index(bx, by)] = BASE;
        map[index(bx - 2, by)] = BRICK;
        map[index(bx - 2, by - 1)] = BRICK;
        map[index(bx + 2, by)] = BRICK;
        map[index(bx + 2, by - 1)] = BRICK;
        map[index(bx - 1, by - 1)] = BRICK;
        map[index(bx + 1, by - 1)] = BRICK;

        tanks.clear();
        bullets.clear();
        sparks.clear();
        addPlayer("Игрок 1", COLS / 2 - 4, ROWS - 2, 0xFF4CD964, 0);
        if (playerCount > 1) addPlayer("Игрок 2", COLS / 2 + 4, ROWS - 2, 0xFF6FA8FF, 1);
        enemiesLeft = 8 + wave * 2;
        spawnTimer = 0;
    }

    private void addPlayer(String name, int col, int row, int color, int id) {
        Tank tank = new Tank();
        tank.col = col;
        tank.row = row;
        tank.x = col;
        tank.y = row;
        tank.homeX = col;
        tank.homeY = row;
        tank.color = color;
        tank.player = true;
        tank.id = id;
        tank.name = name;
        tank.lives = 3;
        tank.cooldown = 0;
        tank.dir = UP;
        tank.alive = true;
        tanks.add(tank);
    }

    private void spawnEnemy() {
        if (enemiesLeft <= 0) return;
        int alive = 0;
        for (Tank tank : tanks) {
            if (!tank.player && tank.alive) alive++;
        }
        if (alive >= 3) return;
        for (int attempt = 0; attempt < 12; attempt++) {
            int col = 1 + random.nextInt(COLS - 2);
            Tank tank = new Tank();
            tank.col = col;
            tank.row = 0;
            tank.x = col;
            tank.y = 0;
            tank.color = random.nextBoolean() ? 0xFFE2574C : 0xFFC77DFF;
            tank.dir = DOWN;
            tank.alive = true;
            tank.lives = 1;
            tank.cooldown = 600;
            tank.speed = 1.8f + random.nextFloat() * 0.8f;
            tank.aiTimer = 0;
            if (!blocked(tank, tank.x, tank.y)) {
                tanks.add(tank);
                enemiesLeft--;
                sparks.add(new Spark(col + 0.5f, 0.5f, 0xFFE2574C));
                return;
            }
        }
    }

    private int index(int col, int row) {
        return row * COLS + col;
    }

    private boolean inside(int col, int row) {
        return col >= 0 && row >= 0 && col < COLS && row < ROWS;
    }

    private boolean solid(int col, int row) {
        if (!inside(col, row)) return true;
        int tile = map[index(col, row)];
        return tile == BRICK || tile == STEEL || tile == BASE || tile == WATER;
    }

    private boolean blocked(Tank tank, float nx, float ny) {
        int c0 = (int) Math.floor(nx);
        int c1 = (int) Math.floor(nx + 0.92f);
        int r0 = (int) Math.floor(ny);
        int r1 = (int) Math.floor(ny + 0.92f);
        for (int c = c0; c <= c1; c++) {
            for (int r = r0; r <= r1; r++) {
                if (solid(c, r)) return true;
            }
        }
        for (Tank other : tanks) {
            if (other == tank || !other.alive) continue;
            if (Math.abs(other.x - nx) < 0.9f && Math.abs(other.y - ny) < 0.9f) return true;
        }
        return false;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        computeMetrics();

        long now = SystemClock.uptimeMillis();
        float dt = Math.min(0.05f, (now - lastFrame) / 1000f);
        lastFrame = now;
        if (running && !paused && !gameOver && !victory) step(dt, now);

        paint.setColor(Color.parseColor("#080B10"));
        canvas.drawRect(0, 0, getWidth(), getHeight(), paint);

        drawField(canvas);
        drawSparks(canvas);
        for (Tank tank : tanks) if (tank.alive) drawTank(canvas, tank);
        for (Bullet bullet : bullets) drawBullet(canvas, bullet);
        drawHud(canvas, now);
        drawControls(canvas);

        if (running) postInvalidateOnAnimation();
    }

    private void computeMetrics() {
        float w = getWidth();
        float h = getHeight();
        cell = (int) Math.min((w - 24 * density) / COLS, (h - 96 * density) / ROWS);
        cell = Math.max(cell, 6);
        originX = (w - cell * COLS) / 2f;
        originY = 34 * density;
    }

    private void step(float dt, long now) {
        spawnTimer -= dt * 1000;
        if (spawnTimer <= 0 && enemiesLeft > 0) {
            spawnEnemy();
            spawnTimer = 1800;
        }

        for (Tank tank : tanks) {
            if (!tank.alive) continue;
            if (tank.player) {
                float vx = 0;
                float vy = 0;
                if (tank.id == 0) {
                    if (keys[KeyEvent.KEYCODE_W]) vy -= 1;
                    if (keys[KeyEvent.KEYCODE_S]) vy += 1;
                    if (keys[KeyEvent.KEYCODE_A]) vx -= 1;
                    if (keys[KeyEvent.KEYCODE_D]) vx += 1;
                } else {
                    if (keys[KeyEvent.KEYCODE_DPAD_UP]) vy -= 1;
                    if (keys[KeyEvent.KEYCODE_DPAD_DOWN]) vy += 1;
                    if (keys[KeyEvent.KEYCODE_DPAD_LEFT]) vx -= 1;
                    if (keys[KeyEvent.KEYCODE_DPAD_RIGHT]) vx += 1;
                }
                if (vx != 0 || vy != 0) {
                    tank.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? RIGHT : LEFT)
                            : (vy > 0 ? DOWN : UP);
                    tank.moveX = vx * (vx > 0 ? 1 : -1);
                    tank.moveY = vy * (vy > 0 ? 1 : -1);
                    tank.moveTimer = 120;
                }
            } else {
                tank.aiTimer -= dt * 1000;
                if (tank.aiTimer <= 0) {
                    tank.aiTimer = 400 + random.nextInt(900);
                    tank.dir = random.nextInt(4);
                    // иногда едет к базе
                    if (random.nextFloat() < 0.45f) {
                        int bx = COLS / 2;
                        tank.dir = tank.col > bx ? LEFT : (tank.col < bx ? RIGHT : DOWN);
                        if (random.nextFloat() < 0.4f) tank.dir = DOWN;
                    }
                    if (random.nextFloat() < 0.6f) shoot(tank);
                }
                tank.moveX = tank.dir == RIGHT ? 1 : (tank.dir == LEFT ? -1 : 0);
                tank.moveY = tank.dir == DOWN ? 1 : (tank.dir == UP ? -1 : 0);
            }

            float speed = (tank.player ? 3.6f : tank.speed) * dt * 2.2f;
            float nx = tank.x + tank.moveX * speed;
            float ny = tank.y + tank.moveY * speed;
            if (!blocked(tank, nx, tank.y)) tank.x = nx; else tank.moveX = 0;
            if (!blocked(tank, tank.x, ny)) tank.y = ny; else tank.moveY = 0;
            tank.col = (int) tank.x;
            tank.row = (int) tank.y;
            if (tank.cooldown > 0) tank.cooldown -= dt * 1000;
        }

        Iterator<Bullet> iterator = bullets.iterator();
        while (iterator.hasNext()) {
            Bullet bullet = iterator.next();
            bullet.x += bullet.vx * dt;
            bullet.y += bullet.vy * dt;
            if (!inside((int) bullet.x, (int) bullet.y)) {
                sparks.add(new Spark(bullet.x, bullet.y, 0xFFFFC857));
                iterator.remove();
                continue;
            }
            int tile = map[index((int) bullet.x, (int) bullet.y)];
            if (tile == BRICK) {
                map[index((int) bullet.x, (int) bullet.y)] = EMPTY;
                sparks.add(new Spark(bullet.x, bullet.y, 0xFFE2A24C));
                iterator.remove();
                continue;
            }
            if (tile == STEEL) {
                sparks.add(new Spark(bullet.x, bullet.y, 0xFFAAB4C0));
                iterator.remove();
                continue;
            }
            if (tile == BASE) {
                gameOver = true;
                sparks.add(new Spark(bullet.x, bullet.y, 0xFFFFC857));
                iterator.remove();
                continue;
            }
            boolean hit = false;
            for (Tank tank : tanks) {
                if (!tank.alive) continue;
                if (bullet.owner == tank) continue;
                if (bullet.player == tank.player) continue;
                if (Math.abs(tank.x + 0.45f - bullet.x) < 0.6f
                        && Math.abs(tank.y + 0.45f - bullet.y) < 0.6f) {
                    hit = true;
                    tank.lives--;
                    sparks.add(new Spark(tank.x + 0.5f, tank.y + 0.5f, 0xFFE2574C));
                    if (tank.lives <= 0) {
                        tank.alive = false;
                        if (!tank.player) score += 100;
                    } else if (tank.player) {
                        // каждый возвращается на свою позицию, а не в одну точку
                        tank.x = tank.homeX;
                        tank.y = tank.homeY;
                        tank.cooldown = 900;
                    }
                    if (tank.player && !tank.alive && !anyPlayerAlive()) gameOver = true;
                    break;
                }
            }
            if (hit) iterator.remove();
        }

        for (int i = tanks.size() - 1; i >= 0; i--) {
            Tank tank = tanks.get(i);
            if (!tank.player && !tank.alive) tanks.remove(i);
        }

        boolean allPlayersDead = !anyPlayerAlive();
        if (allPlayersDead) gameOver = true;
        boolean noEnemies = true;
        for (Tank tank : tanks) {
            if (!tank.player && tank.alive) noEnemies = false;
        }
        if (noEnemies && enemiesLeft <= 0) {
            wave++;
            buildLevel();
            messageUntil = now + 1400;
        }
    }

    private boolean anyPlayerAlive() {
        for (Tank tank : tanks) if (tank.player && tank.alive) return true;
        return false;
    }

    private void shoot(Tank tank) {
        if (tank.cooldown > 0) return;
        tank.cooldown = tank.player ? 420 : 900;
        Bullet bullet = new Bullet();
        bullet.x = tank.x + 0.45f;
        bullet.y = tank.y + 0.45f;
        float speed = 9f;
        bullet.vx = tank.dir == RIGHT ? speed : (tank.dir == LEFT ? -speed : 0);
        bullet.vy = tank.dir == DOWN ? speed : (tank.dir == UP ? -speed : 0);
        bullet.player = tank.player;
        bullet.owner = tank;
        bullets.add(bullet);
    }

    private void drawField(Canvas canvas) {
        paint.setStyle(Paint.Style.FILL);
        for (int row = 0; row < ROWS; row++) {
            for (int col = 0; col < COLS; col++) {
                int tile = map[index(col, row)];
                if (tile == EMPTY) continue;
                rect.set(originX + col * cell, originY + row * cell,
                        originX + (col + 1) * cell, originY + (row + 1) * cell);
                if (tile == BRICK) {
                    paint.setColor(0xFF8A4B2A);
                    canvas.drawRect(rect, paint);
                    stroke.setStrokeWidth(Math.max(1f, cell * 0.08f));
                    stroke.setColor(0xFFC97B4A);
                    canvas.drawLine(rect.left, rect.centerY(), rect.right, rect.centerY(), stroke);
                    canvas.drawLine(rect.centerX(), rect.top, rect.centerX(), rect.centerY(), stroke);
                } else if (tile == STEEL) {
                    paint.setColor(0xFF6C7684);
                    canvas.drawRect(rect, paint);
                    paint.setColor(0xFFA9B4C2);
                    canvas.drawRect(rect.left + cell * 0.18f, rect.top + cell * 0.18f,
                            rect.right - cell * 0.18f, rect.bottom - cell * 0.18f, paint);
                } else if (tile == WATER) {
                    paint.setColor(0xFF1F4E79);
                    canvas.drawRect(rect, paint);
                } else if (tile == BASE) {
                    paint.setColor(0xFF2B2B33);
                    canvas.drawRect(rect, paint);
                    paint.setColor(0xFFFFC857);
                    path.reset();
                    path.moveTo(rect.centerX(), rect.top + cell * 0.15f);
                    path.lineTo(rect.right - cell * 0.15f, rect.bottom - cell * 0.15f);
                    path.lineTo(rect.left + cell * 0.15f, rect.bottom - cell * 0.15f);
                    path.close();
                    canvas.drawPath(path, paint);
                }
            }
        }
    }

    private void drawTank(Canvas canvas, Tank tank) {
        rect.set(originX + tank.x * cell, originY + tank.y * cell,
                originX + (tank.x + 0.92f) * cell, originY + (tank.y + 0.92f) * cell);
        paint.setColor(tank.color);
        canvas.drawRoundRect(rect, cell * 0.18f, cell * 0.18f, paint);

        paint.setColor(Color.argb(120, 0, 0, 0));
        float barrel = cell * 0.42f;
        float cx = rect.centerX();
        float cy = rect.centerY();
        float thickness = Math.max(2f, cell * 0.16f);
        if (tank.dir == UP || tank.dir == DOWN) {
            float dir = tank.dir == UP ? -1 : 1;
            canvas.drawRect(cx - thickness / 2f, cy, cx + thickness / 2f, cy + dir * barrel, paint);
        } else {
            float dir = tank.dir == LEFT ? -1 : 1;
            canvas.drawRect(cx, cy - thickness / 2f, cx + dir * barrel, cy + thickness / 2f, paint);
        }
        paint.setColor(Color.argb(200, 255, 255, 255));
        canvas.drawCircle(cx, cy, cell * 0.16f, paint);
    }

    private void drawBullet(Canvas canvas, Bullet bullet) {
        paint.setColor(bullet.player ? 0xFF9BFFB0 : 0xFFFFD166);
        canvas.drawCircle(originX + bullet.x * cell, originY + bullet.y * cell,
                Math.max(2f, cell * 0.12f), paint);
    }

    private void drawSparks(Canvas canvas) {
        Iterator<Spark> iterator = sparks.iterator();
        while (iterator.hasNext()) {
            Spark spark = iterator.next();
            spark.life -= 0.06f;
            if (spark.life <= 0) {
                iterator.remove();
                continue;
            }
            paint.setColor((spark.color & 0x00FFFFFF) | ((int) (spark.life * 255) << 24));
            canvas.drawCircle(originX + spark.x * cell, originY + spark.y * cell,
                    Math.max(2f, cell * 0.5f * (1.1f - spark.life)), paint);
        }
    }

    private void drawHud(Canvas canvas, long now) {
        text.setTextAlign(Paint.Align.LEFT);
        text.setColor(0xFF63D9FF);
        text.setTextSize(12 * density);
        canvas.drawText("ТАНЧИКИ · волна " + wave + " · врагов " + enemiesLeft,
                originX, 22 * density, text);

        text.setTextAlign(Paint.Align.RIGHT);
        text.setColor(0xFFF2ECDF);
        canvas.drawText("очки " + score + " · " + playerCount + " игр. · BACK выход",
                originX + cell * COLS, 22 * density, text);

        for (Tank tank : tanks) {
            if (!tank.player) continue;
            text.setTextAlign(Paint.Align.LEFT);
            text.setColor(tank.color);
            text.setTextSize(11 * density);
            float x = tank.id == 0 ? originX : originX + cell * COLS * 0.55f;
            canvas.drawText(tank.name + " ♥ " + Math.max(0, tank.lives),
                    x, 22 * density + 16 * density, text);
        }

        if (now < messageUntil) {
            text.setTextAlign(Paint.Align.CENTER);
            text.setColor(0xFF7CFFB2);
            text.setTextSize(22 * density);
            canvas.drawText("ВОЛНА " + wave, getWidth() / 2f, getHeight() / 2f, text);
        }

        if (gameOver || victory) {
            paint.setColor(Color.argb(200, 5, 8, 12));
            canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
            text.setTextAlign(Paint.Align.CENTER);
            text.setColor(gameOver ? 0xFFE2574C : 0xFF7CFFB2);
            text.setTextSize(26 * density);
            canvas.drawText(gameOver ? "ИГРА ОКОНЧЕНА" : "ПОБЕДА", getWidth() / 2f,
                    getHeight() / 2f - 10 * density, text);
            text.setColor(0xFFF2ECDF);
            text.setTextSize(13 * density);
            canvas.drawText("нажмите, чтобы начать заново · BACK — выход",
                    getWidth() / 2f, getHeight() / 2f + 24 * density, text);
        }
    }

    private void drawControls(Canvas canvas) {
        if (gameOver || victory) return;
        float r = Math.min(getWidth(), getHeight()) * 0.075f;
        float y = getHeight() - r * 1.9f;
        for (int i = 0; i < playerCount; i++) {
            float x = i == 0 ? r * 2.2f : getWidth() - r * 2.2f;
            paint.setColor(Color.argb(60, 242, 236, 223));
            canvas.drawCircle(x, y, r, paint);
            stroke.setStrokeWidth(1.4f * density);
            stroke.setColor(Color.argb(160, 242, 236, 223));
            canvas.drawCircle(x, y, r, stroke);
            paint.setColor(Color.argb(190, 242, 236, 223));
            canvas.drawCircle(x, y - r * 0.55f, r * 0.16f, paint);
            canvas.drawCircle(x, y + r * 0.55f, r * 0.16f, paint);
            canvas.drawCircle(x - r * 0.55f, y, r * 0.16f, paint);
            canvas.drawCircle(x + r * 0.55f, y, r * 0.16f, paint);

            float fx = i == 0 ? r * 4.6f : getWidth() - r * 4.6f;
            paint.setColor(Color.argb(80, 226, 87, 76));
            canvas.drawCircle(fx, y, r * 0.8f, paint);
            stroke.setColor(Color.argb(170, 226, 87, 76));
            canvas.drawCircle(fx, y, r * 0.8f, stroke);
            text.setTextAlign(Paint.Align.CENTER);
            text.setColor(Color.argb(210, 255, 240, 230));
            text.setTextSize(11 * density);
            canvas.drawText("ОГОНЬ", fx, y + 4 * density, text);
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        float r = Math.min(getWidth(), getHeight()) * 0.075f;
        float y = getHeight() - r * 1.9f;
        int action = event.getActionMasked();

        if (action == MotionEvent.ACTION_DOWN && (gameOver || victory)) {
            start(playerCount);
            return true;
        }
        if (gameOver || victory) return true;

        switch (action) {
            case MotionEvent.ACTION_DOWN:
            case MotionEvent.ACTION_POINTER_DOWN: {
                int index = event.getActionIndex();
                grab(event.getX(index), event.getY(index), event.getPointerId(index), r, y);
                break;
            }
            case MotionEvent.ACTION_MOVE: {
                for (int p = 0; p < event.getPointerCount(); p++) {
                    int id = event.getPointerId(p);
                    int player = pads.get(id, -1);
                    if (player < 0) continue;
                    pointPlayer(player, event.getX(p), event.getY(p), r, y);
                }
                break;
            }
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_POINTER_UP:
            case MotionEvent.ACTION_CANCEL: {
                int index = event.getActionIndex();
                int id = event.getPointerId(index);
                int player = pads.get(id, -1);
                pads.delete(id);
                release(player);
                break;
            }
            default:
                break;
        }
        invalidate();
        return true;
    }

    /** Кто схватил палец: крест или кнопка огня. */
    private void grab(float x, float py, int pointerId, float r, float y) {
        for (int i = 0; i < playerCount; i++) {
            float fx = i == 0 ? r * 4.6f : getWidth() - r * 4.6f;
            if (Math.hypot(x - fx, py - y) < r * 0.95f) {
                for (Tank tank : tanks) {
                    if (tank.player && tank.id == i && tank.alive) shoot(tank);
                }
                return;
            }
            float dx = i == 0 ? r * 2.2f : getWidth() - r * 2.2f;
            if (Math.hypot(x - dx, py - y) < r * 1.1f) {
                pads.put(pointerId, i);
                pointPlayer(i, x, py, r, y);
                return;
            }
        }
    }

    private void pointPlayer(int player, float x, float py, float r, float y) {
        float dx = player == 0 ? r * 2.2f : getWidth() - r * 2.2f;
        float ox = x - dx;
        float oy = py - y;
        if (Math.abs(ox) < r * 0.22f && Math.abs(oy) < r * 0.22f) return;
        int dir = Math.abs(ox) > Math.abs(oy)
                ? (ox > 0 ? RIGHT : LEFT)
                : (oy > 0 ? DOWN : UP);
        movePlayer(player, dir);
    }

    /** Один палец на кресте задаёт направление: вверх/вниз/влево/вправо от центра. */
    private void release(int player) {
        if (player < 0) return;
        for (Tank tank : tanks) {
            if (tank.player && tank.id == player) {
                tank.moveX = 0;
                tank.moveY = 0;
            }
        }
    }

    private void movePlayer(int id, int dir) {
        for (Tank tank : tanks) {
            if (!tank.player || tank.id != id || !tank.alive) continue;
            tank.dir = dir;
            tank.moveX = dir == RIGHT ? 1 : (dir == LEFT ? -1 : 0);
            tank.moveY = dir == DOWN ? 1 : (dir == UP ? -1 : 0);
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (listener != null) listener.onExit();
            return true;
        }
        if (keyCode >= 0 && keyCode < keys.length) keys[keyCode] = true;
        if (keyCode == KeyEvent.KEYCODE_SPACE || keyCode == KeyEvent.KEYCODE_F) {
            for (Tank tank : tanks) if (tank.player && tank.id == 0 && tank.alive) shoot(tank);
        }
        if (keyCode == KeyEvent.KEYCODE_ENTER || keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER) {
            for (Tank tank : tanks) if (tank.player && tank.id == 1 && tank.alive) shoot(tank);
        }
        if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER) {
            for (Tank tank : tanks) if (tank.player && tank.alive) shoot(tank);
        }
        return true;
    }

    @Override
    public boolean onKeyUp(int keyCode, KeyEvent event) {
        if (keyCode >= 0 && keyCode < keys.length) keys[keyCode] = false;
        return true;
    }

    private static final class Tank {
        float x;
        float y;
        int col;
        int row;
        int dir = UP;
        int lives = 1;
        float speed = 2f;
        float cooldown;
        float aiTimer;
        float moveX;
        float moveY;
        int moveTimer;
        int color;
        int id;
        float homeX;
        float homeY;
        boolean player;
        boolean alive;
        String name;
    }

    private static final class Bullet {
        float x;
        float y;
        float vx;
        float vy;
        boolean player;
        Tank owner;
    }

    private static final class Spark {
        final float x;
        final float y;
        final int color;
        float life = 1f;

        Spark(float x, float y, int color) {
            this.x = x;
            this.y = y;
            this.color = color;
        }
    }
}
