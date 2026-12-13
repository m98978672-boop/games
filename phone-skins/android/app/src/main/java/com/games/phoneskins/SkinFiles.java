package com.games.phoneskins;

import android.content.Context;

import java.io.File;

/**
 * Минимальный файловый слой: пак модов с GitHub лежит в filesDir/skin/packs.json
 * (пишет UpdateChecker при входе, читает ModsActivity). Темы, снимки и раскладка
 * живут в ThemeStore, интерфейс телефона рисуется нативно из ассетов APK.
 */
final class SkinFiles {

    private SkinFiles() {
    }

    static File packsFile(Context c) {
        return new File(ThemeStore.skinRoot(c), "packs.json");
    }

    static void writeText(File f, String s) {
        ThemeStore.writeText(f, s);
    }

    static String readText(File f) {
        return ThemeStore.readText(f);
    }
}
