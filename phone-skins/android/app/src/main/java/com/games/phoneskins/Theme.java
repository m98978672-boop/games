package com.games.phoneskins;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Тема внешности НАСТОЯЩЕГО рабочего экрана (лаунчер).
 * JSON-схема мода (см. phone-skins/packs/android-catalog.json):
 * wallpaper: {type:"gradient",colors:[c1,c2],angle:135}
 *          | {type:"solid",color:"#rrggbb"}
 *          | {type:"image",file:"wallpapers/xxx.jpg"}   (файл уже в приложении)
 *          | {type:"imageUrl",url:"https://..."}        (скачается при установке)
 * iconShape: squircle|circle|square|blob
 * iconStyle: color|mono|outline
 * folderStyle: grid|stack|bubbles|list|drawer
 * windowAnim: pop|slide|fade|bounce|flip
 * dockStyle: pill|bar|floating|hidden
 * accent/label/panel/ink: #rrggbb
 *
 * Оболочка телефона целиком (v1.2.0, поля опциональны, старые моды годятся):
 * shellLock/shellKeyboard/shellShade/shellRecents/shellAssistant — какие части
 * системной оболочки мод заменяет своими (экран блокировки, клавиатура,
 * шторка уведомлений, недавние, голосовой ассистент);
 * wallpaperTarget: both|home|lock — куда ставить системные обои при установке;
 * lockStyle: clock|pin|minimal — вид нашего экрана блокировки.
 */
public class Theme {

    static final List<String> ICON_SHAPES = Arrays.asList("squircle", "circle", "square", "blob");
    static final List<String> ICON_STYLES = Arrays.asList("color", "mono", "outline");
    static final List<String> FOLDER_STYLES = Arrays.asList("grid", "stack", "bubbles", "list", "drawer");
    static final List<String> WINDOW_ANIMS = Arrays.asList("pop", "slide", "fade", "bounce", "flip");
    static final List<String> DOCK_STYLES = Arrays.asList("pill", "bar", "floating", "hidden");
    static final List<String> WALLPAPER_TARGETS = Arrays.asList("both", "home", "lock");
    static final List<String> LOCK_STYLES = Arrays.asList("clock", "pin", "minimal");

    String id = "factory";
    String name = "Заводская";
    String author = "Phone Skins";
    String version = "1.0";
    String desc = "";

    String wallpaperType = "gradient"; // gradient | solid | image | imageUrl
    String wallpaperColor = "#2f6fd6";
    String wallpaperColor2 = "#37d5c4";
    String wallpaperFile = "";
    String wallpaperUrl = "";
    int wallpaperAngle = 135;

    String iconShape = "squircle";
    String iconStyle = "color";
    String folderStyle = "grid";
    String windowAnim = "pop";
    String dockStyle = "pill";
    int gridCols = 4;
    boolean widget = true;
    String accent = "#2f7bff";
    String label = "#ffffff";   // текст на обоях
    String panel = "#ffffff";   // фон панелей/папок/докa
    String ink = "#17202c";     // текст на панелях
    int radius = 18;

    // Части системной оболочки, которые заменяет мод (если выдан доступ в настройках).
    boolean shellLock = true;
    boolean shellKeyboard = true;
    boolean shellShade = true;
    boolean shellRecents = true;
    boolean shellAssistant = true;
    String wallpaperTarget = "both"; // both | home | lock
    String lockStyle = "clock";      // clock | pin | minimal

    boolean builtin = false;

    Theme copy() {
        Theme t = new Theme();
        t.id = id; t.name = name; t.author = author; t.version = version; t.desc = desc;
        t.wallpaperType = wallpaperType; t.wallpaperColor = wallpaperColor;
        t.wallpaperColor2 = wallpaperColor2; t.wallpaperFile = wallpaperFile;
        t.wallpaperUrl = wallpaperUrl; t.wallpaperAngle = wallpaperAngle;
        t.iconShape = iconShape; t.iconStyle = iconStyle; t.folderStyle = folderStyle;
        t.windowAnim = windowAnim; t.dockStyle = dockStyle; t.gridCols = gridCols;
        t.widget = widget; t.accent = accent; t.label = label; t.panel = panel;
        t.ink = ink; t.radius = radius; t.builtin = builtin;
        t.shellLock = shellLock; t.shellKeyboard = shellKeyboard;
        t.shellShade = shellShade; t.shellRecents = shellRecents;
        t.shellAssistant = shellAssistant; t.wallpaperTarget = wallpaperTarget;
        t.lockStyle = lockStyle;
        return t;
    }

    JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("id", id); o.put("name", name); o.put("author", author);
            o.put("version", version); o.put("desc", desc); o.put("builtin", builtin);
            JSONObject w = new JSONObject();
            w.put("type", wallpaperType);
            if ("gradient".equals(wallpaperType)) {
                w.put("colors", new JSONArray(Arrays.asList(wallpaperColor, wallpaperColor2)));
                w.put("angle", wallpaperAngle);
            } else if ("solid".equals(wallpaperType)) {
                w.put("color", wallpaperColor);
            } else if ("image".equals(wallpaperType)) {
                w.put("file", wallpaperFile);
            } else if ("imageUrl".equals(wallpaperType)) {
                w.put("url", wallpaperUrl);
            }
            o.put("wallpaper", w);
            o.put("iconShape", iconShape); o.put("iconStyle", iconStyle);
            o.put("folderStyle", folderStyle); o.put("windowAnim", windowAnim);
            o.put("dockStyle", dockStyle); o.put("gridCols", gridCols);
            o.put("widget", widget); o.put("accent", accent); o.put("label", label);
            o.put("panel", panel); o.put("ink", ink); o.put("radius", radius);
            o.put("shellLock", shellLock); o.put("shellKeyboard", shellKeyboard);
            o.put("shellShade", shellShade); o.put("shellRecents", shellRecents);
            o.put("shellAssistant", shellAssistant);
            o.put("wallpaperTarget", wallpaperTarget); o.put("lockStyle", lockStyle);
        } catch (JSONException ignored) {
        }
        return o;
    }

    static Theme fromJson(JSONObject o) {
        Theme t = new Theme();
        if (o == null) return t;
        t.id = o.optString("id", t.id);
        t.name = o.optString("name", t.name);
        t.author = o.optString("author", t.author);
        t.version = o.optString("version", t.version);
        t.desc = o.optString("desc", "");
        t.builtin = o.optBoolean("builtin", false);
        JSONObject w = o.optJSONObject("wallpaper");
        if (w != null) {
            t.wallpaperType = w.optString("type", "gradient");
            JSONArray cols = w.optJSONArray("colors");
            if (cols != null && cols.length() > 0) {
                t.wallpaperColor = cols.optString(0, t.wallpaperColor);
                if (cols.length() > 1) t.wallpaperColor2 = cols.optString(1, t.wallpaperColor2);
            }
            t.wallpaperColor = w.optString("color", t.wallpaperColor);
            t.wallpaperAngle = w.optInt("angle", t.wallpaperAngle);
            t.wallpaperFile = w.optString("file", "");
            t.wallpaperUrl = w.optString("url", "");
        }
        t.iconShape = o.optString("iconShape", t.iconShape);
        t.iconStyle = o.optString("iconStyle", t.iconStyle);
        t.folderStyle = o.optString("folderStyle", t.folderStyle);
        t.windowAnim = o.optString("windowAnim", t.windowAnim);
        t.dockStyle = o.optString("dockStyle", t.dockStyle);
        t.gridCols = o.optInt("gridCols", t.gridCols);
        t.widget = o.optBoolean("widget", t.widget);
        t.accent = o.optString("accent", t.accent);
        t.label = o.optString("label", t.label);
        t.panel = o.optString("panel", t.panel);
        t.ink = o.optString("ink", t.ink);
        t.radius = o.optInt("radius", t.radius);
        t.shellLock = o.optBoolean("shellLock", t.shellLock);
        t.shellKeyboard = o.optBoolean("shellKeyboard", t.shellKeyboard);
        t.shellShade = o.optBoolean("shellShade", t.shellShade);
        t.shellRecents = o.optBoolean("shellRecents", t.shellRecents);
        t.shellAssistant = o.optBoolean("shellAssistant", t.shellAssistant);
        t.wallpaperTarget = o.optString("wallpaperTarget", t.wallpaperTarget);
        t.lockStyle = o.optString("lockStyle", t.lockStyle);
        return t;
    }

    static Theme fromJsonString(String text) throws JSONException {
        JSONObject root = new JSONObject(text);
        JSONObject themeObj = root.optJSONObject("theme");
        return fromJson(themeObj != null ? themeObj : root);
    }

    /** Проверка мода; возвращает список ошибок (пустой = годен). */
    List<String> validate() {
        List<String> e = new ArrayList<>();
        if (name == null || name.trim().isEmpty()) e.add("У мода нет названия.");
        if (!ICON_SHAPES.contains(iconShape)) e.add("iconShape: недопустимое значение «" + iconShape + "».");
        if (!ICON_STYLES.contains(iconStyle)) e.add("iconStyle: недопустимое значение «" + iconStyle + "».");
        if (!FOLDER_STYLES.contains(folderStyle)) e.add("folderStyle: недопустимое значение «" + folderStyle + "».");
        if (!WINDOW_ANIMS.contains(windowAnim)) e.add("windowAnim: недопустимое значение «" + windowAnim + "».");
        if (!DOCK_STYLES.contains(dockStyle)) e.add("dockStyle: недопустимое значение «" + dockStyle + "».");
        String[] colors = {accent, label, panel, ink, wallpaperColor, wallpaperColor2};
        String[] names = {"accent", "label", "panel", "ink", "wallpaper", "wallpaper2"};
        for (int i = 0; i < colors.length; i++) {
            if (colors[i] == null || !colors[i].matches("#[0-9a-fA-F]{6}")) {
                e.add(names[i] + ": нужен цвет вида #rrggbb (получено «" + colors[i] + "»).");
            }
        }
        if (gridCols < 3 || gridCols > 5) e.add("gridCols: от 3 до 5.");
        if (radius < 0 || radius > 40) e.add("radius: от 0 до 40.");
        if (!WALLPAPER_TARGETS.contains(wallpaperTarget)) e.add("wallpaperTarget: both|home|lock.");
        if (!LOCK_STYLES.contains(lockStyle)) e.add("lockStyle: clock|pin|minimal.");
        if (!Arrays.asList("gradient", "solid", "image", "imageUrl").contains(wallpaperType)) {
            e.add("wallpaper.type: gradient|solid|image|imageUrl.");
        }
        if ("imageUrl".equals(wallpaperType) && (wallpaperUrl == null || !wallpaperUrl.startsWith("http"))) {
            e.add("wallpaper.url: нужен http(s) адрес картинки.");
        }
        return e;
    }

    /** Человекочитаемый дифф против другой темы (для превью и доступов). */
    static class Diff {
        String field;
        String label;
        String from;
        String to;
        Diff(String f, String l, String a, String b) {
            field = f; label = l; from = a; to = b;
        }
    }

    static List<Diff> diff(Theme a, Theme b) {
        List<Diff> out = new ArrayList<>();
        add(out, a, b, "wallpaper", "Обои", wallpaperText(a), wallpaperText(b), !wallpaperText(a).equals(wallpaperText(b)));
        add(out, a, b, "iconShape", "Форма иконок", a.iconShape, b.iconShape, !a.iconShape.equals(b.iconShape));
        add(out, a, b, "iconStyle", "Стиль иконок", a.iconStyle, b.iconStyle, !a.iconStyle.equals(b.iconStyle));
        add(out, a, b, "folderStyle", "Папки", a.folderStyle, b.folderStyle, !a.folderStyle.equals(b.folderStyle));
        add(out, a, b, "windowAnim", "Анимация окон и запуска", a.windowAnim, b.windowAnim, !a.windowAnim.equals(b.windowAnim));
        add(out, a, b, "dockStyle", "Док внизу", a.dockStyle, b.dockStyle, !a.dockStyle.equals(b.dockStyle));
        add(out, a, b, "gridCols", "Сетка экрана", a.gridCols + " колонки", b.gridCols + " колонки", a.gridCols != b.gridCols);
        add(out, a, b, "widget", "Виджет часов", a.widget ? "есть" : "нет", b.widget ? "есть" : "нет", a.widget != b.widget);
        add(out, a, b, "accent", "Акцентный цвет", a.accent, b.accent, !a.accent.equals(b.accent));
        add(out, a, b, "panel", "Фон панелей и папок", a.panel, b.panel, !a.panel.equals(b.panel));
        add(out, a, b, "label", "Текст на обоях", a.label, b.label, !a.label.equals(b.label));
        add(out, a, b, "ink", "Текст в папках", a.ink, b.ink, !a.ink.equals(b.ink));
        add(out, a, b, "radius", "Скругление", a.radius + " dp", b.radius + " dp", a.radius != b.radius);
        add(out, a, b, "shellLock", "Экран блокировки оболочки", onOff(a.shellLock), onOff(b.shellLock), a.shellLock != b.shellLock);
        add(out, a, b, "shellKeyboard", "Клавиатура во всех приложениях", onOff(a.shellKeyboard), onOff(b.shellKeyboard), a.shellKeyboard != b.shellKeyboard);
        add(out, a, b, "shellShade", "Шторка уведомлений оболочки", onOff(a.shellShade), onOff(b.shellShade), a.shellShade != b.shellShade);
        add(out, a, b, "shellRecents", "Недавние приложения оболочки", onOff(a.shellRecents), onOff(b.shellRecents), a.shellRecents != b.shellRecents);
        add(out, a, b, "shellAssistant", "Голосовой ассистент оболочки", onOff(a.shellAssistant), onOff(b.shellAssistant), a.shellAssistant != b.shellAssistant);
        add(out, a, b, "wallpaperTarget", "Системные обои ставить", wallpaperTargetText(a.wallpaperTarget), wallpaperTargetText(b.wallpaperTarget), !a.wallpaperTarget.equals(b.wallpaperTarget));
        add(out, a, b, "lockStyle", "Вид экрана блокировки", lockStyleText(a.lockStyle), lockStyleText(b.lockStyle), !a.lockStyle.equals(b.lockStyle));
        return out;
    }

    static String onOff(boolean v) {
        return v ? "наша оболочка" : "системное";
    }

    static String wallpaperTargetText(String t) {
        if ("home".equals(t)) return "только домашний экран";
        if ("lock".equals(t)) return "только экран блокировки";
        return "дом + блокировка";
    }

    static String lockStyleText(String t) {
        if ("pin".equals(t)) return "часы + PIN-код";
        if ("minimal".equals(t)) return "минимал";
        return "часы";
    }

    private static String wallpaperText(Theme t) {
        if ("image".equals(t.wallpaperType) || "imageUrl".equals(t.wallpaperType)) return "Картинка-обои";
        if ("solid".equals(t.wallpaperType)) return "Цвет " + t.wallpaperColor;
        return "Градиент " + t.wallpaperColor + " → " + t.wallpaperColor2;
    }

    private static void add(List<Diff> out, Theme a, Theme b, String f, String l, String from, String to, boolean changed) {
        if (changed) out.add(new Diff(f, l, from, to));
    }

    /** Доступы мода по полям диффа (порядок фиксирован). */
    static List<String[]> permissionsFor(List<Diff> diffs) {
        java.util.LinkedHashMap<String, String[]> map = new java.util.LinkedHashMap<>();
        for (Diff d : diffs) {
            if ("wallpaper".equals(d.field) || "wallpaperTarget".equals(d.field)) {
                map.put("wallpaper", new String[]{"Системные обои", "поставить обои мода на домашний экран и/или экран блокировки телефона"});
            } else if ("shellLock".equals(d.field) || "lockStyle".equals(d.field)) {
                map.put("shellLock", new String[]{"Экран блокировки нашей оболочки", "показывать наш экран блокировки при включении экрана (доступ: спец. возможности → Phone Skins)"});
            } else if ("shellKeyboard".equals(d.field)) {
                map.put("shellKeyboard", new String[]{"Клавиатура нашей оболочки", "печатать нашей клавиатурой во всех приложениях (выбор в настройках ввода)"});
            } else if ("shellShade".equals(d.field)) {
                map.put("shellShade", new String[]{"Шторка с настоящими уведомлениями", "читать уведомления для нашей шторки (доступ к уведомлениям)"});
            } else if ("shellRecents".equals(d.field)) {
                map.put("shellRecents", new String[]{"Недавние приложения нашей оболочки", "видеть историю запуска для нашего списка недавних (доступ к истории использований)"});
            } else if ("shellAssistant".equals(d.field)) {
                map.put("shellAssistant", new String[]{"Голосовой ассистент оболочки", "заменять ассистента по долгому нажатию/Home (роль ассистента)"});
            } else if ("folderStyle".equals(d.field)) {
                map.put("folders", new String[]{"Папки", "изменить вид папок и их открытие"});
            } else if ("windowAnim".equals(d.field) || "radius".equals(d.field) || "panel".equals(d.field) || "ink".equals(d.field)) {
                map.put("windows", new String[]{"Окна, папки и анимации", "поменять оформление панелей, папок и анимации запуска"});
            } else if ("dockStyle".equals(d.field)) {
                map.put("dock", new String[]{"Панель внизу (док)", "изменить нижнюю панель быстрого запуска"});
            } else {
                map.put("home", new String[]{"Рабочий экран", "перестроить сетку иконок, их форму и стиль, виджет и цвета"});
            }
        }
        return new ArrayList<>(map.values());
    }
}
