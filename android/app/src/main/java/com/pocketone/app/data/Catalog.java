package com.pocketone.app.data;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Справочник эмуляторов и расширений образов.
 * Только проекты, которые выкладывают APK в GitHub Releases: установка в одно нажатие.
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
            new Emulator("ARMSX2", "com.armsx2", "PlayStation 2", "ISO, CHD · APK прямо с GitHub"),
            new Emulator("Vita3K", "org.vita3k.emulator", "PlayStation Vita", "VPK, ZIP · APK с GitHub"),
            new Emulator("SkyEmu", "org.libsdl.app", "GBA / NDS", "GBA, NDS · APK с GitHub"),
            new Emulator("Flycast", "com.flycast.emulator", "Dreamcast", "GDI, CDI, CHD · APK с GitHub"),
            new Emulator("Azahar", "org.azahar_emu.azahar", "Nintendo 3DS", "3DS, CCI, CIA · APK с GitHub")
    };

    /** расширение образа -> пакет эмулятора */
    private static final Map<String, String> EXT_TO_PKG = new LinkedHashMap<>();

    static {
        EXT_TO_PKG.put("iso", "com.armsx2");
        EXT_TO_PKG.put("chd", "com.armsx2");
        EXT_TO_PKG.put("vpk", "org.vita3k.emulator");
        EXT_TO_PKG.put("gba", "org.libsdl.app");
        EXT_TO_PKG.put("gbc", "org.libsdl.app");
        EXT_TO_PKG.put("gb", "org.libsdl.app");
        EXT_TO_PKG.put("nds", "org.libsdl.app");
        EXT_TO_PKG.put("gdi", "com.flycast.emulator");
        EXT_TO_PKG.put("cdi", "com.flycast.emulator");
        EXT_TO_PKG.put("3ds", "org.azahar_emu.azahar");
        EXT_TO_PKG.put("cci", "org.azahar_emu.azahar");
        EXT_TO_PKG.put("cia", "org.azahar_emu.azahar");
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
