package com.pocketone.app.ui;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.net.Socket;

/**
 * Пинг-понг 1 на 1: слева и справа по ракетке.
 * Режимы: локально на одном телефоне, хост по Wi-Fi и клиент по Wi-Fi.
 * Физику считает хост, клиент только рисует и отправляет свою ракетку.
 */
public class PongView extends View {

    public interface ExitListener {
        void onExit();
    }

    private static final int MODE_LOCAL = 0;
    private static final int MODE_HOST = 1;
    private static final int MODE_CLIENT = 2;

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint glow = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float density;

    private int mode = MODE_LOCAL;
    private Socket socket;
    private DataInputStream input;
    private DataOutputStream output;
    private volatile boolean networkBroken;

    private float leftY = 0.5f;
    private float rightY = 0.5f;
    private float ballX = 0.5f;
    private float ballY = 0.5f;
    private float vx = 0.42f;
    private float vy = 0.27f;
    private int scoreLeft;
    private int scoreRight;

    private volatile float netBallX = 0.5f;
    private volatile float netBallY = 0.5f;
    private volatile float netLeftY = 0.5f;
    private volatile float netRightY = 0.5f;
    private volatile int netScoreLeft;
    private volatile int netScoreRight;

    private long lastFrame;
    private ExitListener exitListener;

    public PongView(Context context) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        glow.setStyle(Paint.Style.FILL);
        setFocusable(true);
    }

    public void setExitListener(ExitListener listener) {
        this.exitListener = listener;
    }

    public void startLocal() {
        mode = MODE_LOCAL;
        lastFrame = SystemClock.uptimeMillis();
        invalidate();
    }

    public void startHost(Socket socket) {
        this.socket = socket;
        mode = MODE_HOST;
        try {
            input = new DataInputStream(socket.getInputStream());
            output = new DataOutputStream(socket.getOutputStream());
        } catch (Exception e) {
            networkBroken = true;
        }
        startReader(true);
        lastFrame = SystemClock.uptimeMillis();
        invalidate();
    }

    public void startClient(Socket socket) {
        this.socket = socket;
        mode = MODE_CLIENT;
        try {
            input = new DataInputStream(socket.getInputStream());
            output = new DataOutputStream(socket.getOutputStream());
        } catch (Exception e) {
            networkBroken = true;
        }
        startReader(false);
        lastFrame = SystemClock.uptimeMillis();
        invalidate();
    }

    private void startReader(boolean host) {
        Thread reader = new Thread(() -> {
            try {
                while (!Thread.currentThread().isInterrupted()) {
                    if (host) {
                        // клиент присылает только свою ракетку
                        netRightY = input.readFloat();
                    } else {
                        netBallX = input.readFloat();
                        netBallY = input.readFloat();
                        netLeftY = input.readFloat();
                        netRightY = input.readFloat();
                        netScoreLeft = input.readInt();
                        netScoreRight = input.readInt();
                    }
                }
            } catch (Exception e) {
                networkBroken = true;
            }
        }, "pocket-one-pong-reader");
        reader.setDaemon(true);
        reader.start();
    }

    private void closeQuietly() {
        try {
            if (socket != null) socket.close();
        } catch (Exception ignored) {
        }
        socket = null;
    }

    @Override
    protected void onDetachedFromWindow() {
        super.onDetachedFromWindow();
        closeQuietly();
    }

    public void requestExit() {
        closeQuietly();
        if (exitListener != null) exitListener.onExit();
    }

    // ------------------------------------------------------------------ логика

    private void step(float dt) {
        if (mode == MODE_CLIENT) return;
        if (mode == MODE_HOST) rightY += (netRightY - rightY) * 0.35f;

        ballX += vx * dt;
        ballY += vy * dt;

        if (ballY < 0.03f) {
            ballY = 0.03f;
            vy = Math.abs(vy);
        }
        if (ballY > 0.97f) {
            ballY = 0.97f;
            vy = -Math.abs(vy);
        }

        float paddleHalf = 0.12f;
        if (ballX < 0.07f) {
            if (Math.abs(ballY - leftY) < paddleHalf + 0.03f) {
                ballX = 0.07f;
                vx = Math.abs(vx) * 1.03f;
                vy += (ballY - leftY) * 0.8f;
            } else if (ballX < 0f) {
                scoreRight++;
                resetBall(false);
            }
        }
        if (ballX > 0.93f) {
            if (Math.abs(ballY - rightY) < paddleHalf + 0.03f) {
                ballX = 0.93f;
                vx = -Math.abs(vx) * 1.03f;
                vy += (ballY - rightY) * 0.8f;
            } else if (ballX > 1f) {
                scoreLeft++;
                resetBall(true);
            }
        }

        vx = clamp(vx, -1.5f, 1.5f);
        vy = clamp(vy, -1.1f, 1.1f);
    }

    private void resetBall(boolean toRight) {
        ballX = 0.5f;
        ballY = 0.5f;
        vx = toRight ? 0.42f : -0.42f;
        vy = (float) (Math.random() * 0.6 - 0.3);
    }

    private static float clamp(float value, float min, float max) {
        return Math.max(min, Math.min(max, value));
    }

    private void sendState() {
        if (mode != MODE_HOST || output == null) return;
        try {
            output.writeFloat(0f);
            output.flush();
        } catch (Exception e) {
            networkBroken = true;
        }
    }

    private void sendClientPaddle() {
        if (mode != MODE_CLIENT || output == null) return;
        try {
            output.writeFloat(rightY);
            output.flush();
        } catch (Exception e) {
            networkBroken = true;
        }
    }

    private void broadcastHostState() {
        if (mode != MODE_HOST || output == null) return;
        try {
            output.writeFloat(ballX);
            output.writeFloat(ballY);
            output.writeFloat(leftY);
            output.writeFloat(rightY);
            output.writeInt(scoreLeft);
            output.writeInt(scoreRight);
            output.flush();
        } catch (Exception e) {
            networkBroken = true;
        }
    }

    // ------------------------------------------------------------------ отрисовка

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();

        long now = SystemClock.uptimeMillis();
        float dt = Math.min(0.05f, (now - lastFrame) / 1000f);
        lastFrame = now;

        if (mode == MODE_CLIENT) {
            ballX = netBallX;
            ballY = netBallY;
            leftY = netLeftY;
            rightY = netRightY;
            scoreLeft = netScoreLeft;
            scoreRight = netScoreRight;
            sendClientPaddle();
        } else {
            step(dt);
            if (mode == MODE_HOST) {
                rightY += (netRightY - rightY) * 0.2f;
                broadcastHostState();
            }
        }

        paint.setColor(Color.parseColor("#05070A"));
        canvas.drawRect(0, 0, w, h, paint);

        // волны на фоне — стиль XMB
        paint.setColor(Color.argb(26, 43, 127, 255));
        for (int i = 0; i < 3; i++) {
            float y = h * (0.3f + i * 0.22f);
            canvas.drawRect(0, y, w, y + h * 0.09f, paint);
        }

        paint.setColor(Color.argb(60, 242, 236, 223));
        float x = w / 2f;
        for (float y = 0; y < h; y += 26 * density) {
            canvas.drawRect(x - 1 * density, y, x + 1 * density, y + 13 * density, paint);
        }

        float paddleW = 10 * density;
        float paddleH = h * 0.24f;
        paint.setColor(Color.parseColor("#63D9FF"));
        canvas.drawRoundRect(24 * density, leftY * h - paddleH / 2f,
                24 * density + paddleW, leftY * h + paddleH / 2f, 6 * density, 6 * density, paint);
        paint.setColor(Color.parseColor("#10B981"));
        canvas.drawRoundRect(w - 24 * density - paddleW, rightY * h - paddleH / 2f,
                w - 24 * density, rightY * h + paddleH / 2f, 6 * density, 6 * density, paint);

        glow.setColor(Color.argb(70, 124, 255, 178));
        canvas.drawCircle(ballX * w, ballY * h, 12 * density, glow);
        paint.setColor(Color.parseColor("#F2ECDF"));
        canvas.drawCircle(ballX * w, ballY * h, 6 * density, paint);

        text.setColor(Color.argb(220, 242, 236, 223));
        text.setTextSize(46 * density);
        canvas.drawText(String.valueOf(scoreLeft), w * 0.32f, h * 0.16f, text);
        canvas.drawText(String.valueOf(scoreRight), w * 0.64f, h * 0.16f, text);

        text.setTextSize(11 * density);
        text.setColor(Color.argb(160, 169, 162, 148));
        String label = mode == MODE_LOCAL ? "локально: две половины экрана"
                : mode == MODE_HOST ? "хост по Wi-Fi" : "клиент по Wi-Fi";
        canvas.drawText(label + "   ·   BACK — выход", 24 * density, h - 18 * density, text);

        if (networkBroken) {
            text.setColor(Color.parseColor("#E2604F"));
            text.setTextSize(13 * density);
            canvas.drawText("связь с другом потеряна — BACK, затем создайте игру заново",
                    24 * density, h - 40 * density, text);
        }

        postInvalidateOnAnimation();
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        float y = Math.max(0.06f, Math.min(0.94f, event.getY() / getHeight()));
        boolean leftHalf = event.getX() < getWidth() / 2f;

        if (mode == MODE_LOCAL) {
            if (leftHalf) leftY = y;
            else rightY = y;
        } else if (mode == MODE_HOST) {
            if (leftHalf) leftY = y;
        } else {
            if (!leftHalf) rightY = y;
        }
        invalidate();
        return true;
    }
}
