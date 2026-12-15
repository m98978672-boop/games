package com.pocketone.app.data;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Справочник эмуляторов и расширений образов.
 * Пакеты — официальные сборки с открытым кодом (см. раздел consoles/ в репозитории).
 */
public final class Catalog {

    public static final class Emulator {
        public final String name;
        public final String pkg;
        public final String system;
        public final String note;

        Emulator(String name, String pkg, String system, String note) {
            this.name = name;
            this.pkg = pkg;
            this.system = system;
            this.note = note;
        }
    }

    public static final Emulator[] EMULATORS = new Emulator[]{
            new Emulator("AetherSX2 / NetherSX2", "xyz.aethersx2.android", "PlayStation 2", "ISO, CHD"),
            new Emulator("PPSSPP", "org.ppsspp.ppsspp", "PSP", "ISO, CSO, PBP"),
            new Emulator("DuckStation", "com.github.stenzek.duckstation", "PlayStation 1", "CUE/BIN, CHD"),
            new Emulator("Dolphin", "org.dolphinemu.dolphinemu", "GameCube / Wii", "RVZ, WBFS"),
            new Emulator("melonDS", "me.magnum.melonds", "Nintendo DS", "NDS"),
            new Emulator("mGBA", "io.mgba.mgba", "Game Boy / GBA", "GBA, GBC, GB"),
            new Emulator("Mupen64Plus", "org.mupen64plusae.v3.alpha", "Nintendo 64", "N64, Z64"),
            new Emulator("RetroArch", "com.retroarch", "Мультисистема", "NES, MD, SFC и другие")
    };

    /** расширение образа -> пакет эмулятора */
    private static final Map<String, String> EXT_TO_PKG = new LinkedHashMap<>();

    static {
        EXT_TO_PKG.put("iso", "xyz.aethersx2.android");
        EXT_TO_PKG.put("chd", "com.github.stenzek.duckstation");
        EXT_TO_PKG.put("cso", "org.ppsspp.ppsspp");
        EXT_TO_PKG.put("pbp", "org.ppsspp.ppsspp");
        EXT_TO_PKG.put("cue", "com.github.stenzek.duckstation");
        EXT_TO_PKG.put("bin", "com.github.stenzek.duckstation");
        EXT_TO_PKG.put("rvz", "org.dolphinemu.dolphinemu");
        EXT_TO_PKG.put("wbfs", "org.dolphinemu.dolphinemu");
        EXT_TO_PKG.put("gcm", "org.dolphinemu.dolphinemu");
        EXT_TO_PKG.put("nds", "me.magnum.melonds");
        EXT_TO_PKG.put("gba", "io.mgba.mgba");
        EXT_TO_PKG.put("gbc", "io.mgba.mgba");
        EXT_TO_PKG.put("gb", "io.mgba.mgba");
        EXT_TO_PKG.put("n64", "org.mupen64plusae.v3.alpha");
        EXT_TO_PKG.put("z64", "org.mupen64plusae.v3.alpha");
        EXT_TO_PKG.put("v64", "org.mupen64plusae.v3.alpha");
        EXT_TO_PKG.put("nes", "com.retroarch");
        EXT_TO_PKG.put("sfc", "com.retroarch");
        EXT_TO_PKG.put("smc", "com.retroarch");
        EXT_TO_PKG.put("md", "com.retroarch");
        EXT_TO_PKG.put("gen", "com.retroarch");
        EXT_TO_PKG.put("32x", "com.retroarch");
    }

    private Catalog() {
    }

    public static boolean isRom(String ext) {
        return ext != null && EXT_TO_PKG.containsKey(ext.toLowerCase(Locale.US));
    }

    public static String emulatorPackage(String ext) {
        if (ext == null) return "";
        String pkg = EXT_TO_PKG.get(ext.toLowerCase(Locale.US));
        return pkg == null ? "" : pkg;
    }

    public static String emulatorName(String pkg) {
        for (Emulator e : EMULATORS) {
            if (e.pkg.equals(pkg)) return e.name;
        }
        return "Эмулятор";
    }

    public static String extensionOf(String displayName) {
        if (displayName == null) return "";
        int dot = displayName.lastIndexOf('.');
        if (dot < 0 || dot == displayName.length() - 1) return "";
        return displayName.substring(dot + 1).toLowerCase(Locale.US);
    }
}
