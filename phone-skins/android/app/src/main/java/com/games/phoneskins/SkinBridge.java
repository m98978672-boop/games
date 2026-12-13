package com.games.phoneskins;

import android.content.Context;
import android.webkit.JavascriptInterface;

/**
 * Мост между веб-интерфейсом телефона (app.js) и нативным слоем.
 * В обычном браузере объекта window.AndroidSkin нет — веб-версия
 * работает автономно (localStorage), откат там только темой.
 * В APK этот мост делает откат буквальным: файлы и состояние
 * восстанавливаются целиком (см. SkinFiles).
 */
public class SkinBridge {

    private final Context ctx;

    SkinBridge(Context c) {
        this.ctx = c.getApplicationContext();
    }

    /** Снимок рабочей папки перед установкой мода; возвращает id или "". */
    @JavascriptInterface
    public String snapshotDir() {
        return SkinFiles.snapshotCurrent(ctx);
    }

    /** Восстановить всю папку снимка в рабочую (код, текстуры, файлы). */
    @JavascriptInterface
    public boolean restoreDir(String id) {
        return SkinFiles.restoreSnapshot(ctx, id);
    }

    /** Заводская внешность из эталона в APK — без сброса телефона. */
    @JavascriptInterface
    public boolean factoryReset() {
        return SkinFiles.factoryReset(ctx);
    }

    /** Зеркало состояния веба (тема, моды, снимки) в файлы приложения. */
    @JavascriptInterface
    public void saveStateJson(String json) {
        if (json != null) {
            SkinFiles.writeText(SkinFiles.stateFile(ctx), json);
        }
    }

    @JavascriptInterface
    public String getStateJson() {
        return SkinFiles.readText(SkinFiles.stateFile(ctx));
    }

    /** Пак модов, скачанный с GitHub при входе (UpdateChecker). */
    @JavascriptInterface
    public String getPacksJson() {
        return SkinFiles.readText(SkinFiles.packsFile(ctx));
    }

    @JavascriptInterface
    public String appVersion() {
        return BuildConfig.VERSION_NAME;
    }

    @JavascriptInterface
    public int appVersionCode() {
        return BuildConfig.VERSION_CODE;
    }
}
