package com.games.phoneskins;

import java.util.ArrayList;
import java.util.List;

/** Встроенные моды внешности (заводская + пять пресетов). */
final class Presets {

    private Presets() {
    }

    static Theme make(String id, String name, String desc,
                      String wallType, String c1, String c2, int angle,
                      String iconShape, String iconStyle, String folderStyle,
                      String windowAnim, String dockStyle, int cols, boolean widget,
                      String accent, String label, String panel, String ink, int radius) {
        Theme t = new Theme();
        t.id = id; t.name = name; t.desc = desc;
        t.author = "Phone Skins"; t.version = "1.0"; t.builtin = true;
        t.wallpaperType = wallType; t.wallpaperColor = c1; t.wallpaperColor2 = c2;
        t.wallpaperAngle = angle;
        t.iconShape = iconShape; t.iconStyle = iconStyle; t.folderStyle = folderStyle;
        t.windowAnim = windowAnim; t.dockStyle = dockStyle; t.gridCols = cols;
        t.widget = widget; t.accent = accent; t.label = label; t.panel = panel;
        t.ink = ink; t.radius = radius;
        t.shellLock = true; t.shellKeyboard = true; t.shellShade = true;
        t.shellRecents = true; t.shellAssistant = true;
        t.wallpaperTarget = "both"; t.lockStyle = "clock";
        return t;
    }

    static Theme factory() {
        return all().get(0);
    }

    static List<Theme> all() {
        List<Theme> out = new ArrayList<>();
        out.add(make("factory", "Заводская",
                "Заводская внешность из коробки: синий градиент, обычные иконки, папки сеткой.",
                "gradient", "#2f6fd6", "#37d5c4", 135,
                "squircle", "color", "grid", "pop", "pill", 4, true,
                "#2f7bff", "#ffffff", "#ffffff", "#17202c", 18));
        Theme retro = make("retro", "Ретро 2007",
                "Кнопочный телефон: зелёное поле, контурные квадратные иконки, папки списком. Экран блокировки и ассистент — системные, как в 2007-м.",
                "gradient", "#6db3e8", "#3c7a26", 90,
                "square", "outline", "list", "flip", "bar", 3, false,
                "#5da244", "#ffffff", "#d4d0c8", "#1c1c1c", 4);
        retro.shellLock = false; retro.shellAssistant = false; retro.shellRecents = false;
        retro.wallpaperTarget = "home";
        out.add(retro);
        Theme neon = make("neon", "Неон Токио",
                "Тёмная тема с розовым неоном: круглые иконки, папки-пузыри, прыгающие окна.",
                "gradient", "#3b1054", "#07030f", 135,
                "circle", "color", "bubbles", "bounce", "floating", 4, true,
                "#ff2ea6", "#ffe9f8", "#150826", "#f2e9ff", 24);
        neon.lockStyle = "pin";
        out.add(neon);
        out.add(make("paper", "Бумага и чернила",
                "Тёплая бумага: монохромные иконки, папки стопкой, плавные окна.",
                "gradient", "#f7f0dd", "#e9dfc6", 170,
                "square", "mono", "stack", "fade", "bar", 3, true,
                "#b3541e", "#4a3a20", "#fdf7e7", "#3d2f16", 6));
        Theme acid = make("acid", "Кислотный пиксель",
                "Лайм и фиолет: иконки-капли, папки на весь экран, окна выезжают снизу.",
                "gradient", "#b6ff00", "#7a3cff", 135,
                "blob", "color", "drawer", "slide", "pill", 5, false,
                "#5b21b6", "#14260a", "#ffffff", "#131313", 10);
        acid.lockStyle = "pin";
        out.add(acid);
        Theme mono = make("mono", "Минимал • Монохром",
                "Белый минимализм: круглые монохромные иконки, папки списком, без дока.",
                "gradient", "#f4f5f7", "#dfe3e8", 90,
                "circle", "mono", "list", "fade", "hidden", 3, true,
                "#111418", "#22262c", "#ffffff", "#22262c", 2);
        mono.lockStyle = "minimal";
        out.add(mono);
        return out;
    }

    static Theme byId(String id) {
        for (Theme t : all()) {
            if (t.id.equals(id)) return t;
        }
        return null;
    }
}
