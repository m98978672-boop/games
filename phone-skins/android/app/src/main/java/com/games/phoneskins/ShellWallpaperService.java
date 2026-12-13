package com.games.phoneskins;

import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.service.wallpaper.WallpaperService;
import android.view.SurfaceHolder;

/**
 * Живые обои оболочки: системные обои телефона (домашний экран и экран
 * блокировки, если выбраны эти живые обои) рисуются активной темой мода.
 * Тема прочитается при каждой отрисовке — смена мода обновляет живые обои.
 */
public class ShellWallpaperService extends WallpaperService {

    @Override
    public Engine onCreateEngine() {
        return new ShellEngine();
    }

    class ShellEngine extends Engine {
        private final Handler handler = new Handler();
        private boolean visible = true;
        private final Runnable drawTick = new Runnable() {
            @Override
            public void run() {
                drawFrame();
                if (visible) handler.postDelayed(this, 30000);
            }
        };

        @Override
        public void onVisibilityChanged(boolean isVisible) {
            visible = isVisible;
            if (isVisible) {
                handler.removeCallbacks(drawTick);
                handler.post(drawTick);
            } else {
                handler.removeCallbacks(drawTick);
            }
        }

        @Override
        public void onSurfaceChanged(SurfaceHolder holder, int format, int width, int height) {
            super.onSurfaceChanged(holder, format, width, height);
            drawFrame();
        }

        @Override
        public void onSurfaceDestroyed(SurfaceHolder holder) {
            super.onSurfaceDestroyed(holder);
            visible = false;
            handler.removeCallbacks(drawTick);
        }

        private void drawFrame() {
            SurfaceHolder holder = getSurfaceHolder();
            Canvas canvas = null;
            try {
                canvas = holder.lockCanvas();
                if (canvas == null) return;
                Theme theme = new ThemeStore(ShellWallpaperService.this).loadCurrent();
                Drawable d = ThemeRenderer.wallpaperDrawable(ShellWallpaperService.this, theme);
                d.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
                d.draw(canvas);
            } catch (Exception ignored) {
            } finally {
                if (canvas != null) {
                    try {
                        holder.unlockCanvasAndPost(canvas);
                    } catch (Exception ignored) {
                    }
                }
            }
        }
    }
}
