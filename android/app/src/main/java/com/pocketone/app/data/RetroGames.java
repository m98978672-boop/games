package com.pocketone.app.data;

import java.util.ArrayList;
import java.util.List;

/**
 * Игры со старых приставок — открытые homebrew-сборки (.gba / .gb), которые авторы
 * сами выкладывают для свободного скачивания. Никаких коммерческих ROM: только то,
 * что сделано энтузиастами и лежит в их собственных релизах на GitHub.
 * Запускаются в SkyEmu (GBA / GB / GBC).
 */
public final class RetroGames {

    public static final class Rom {
        public final String title;
        public final String repo;
        public final String extension;
        public final String hint;
        public final String system;
        public final String emulator;
        public final String license;
        public final String description;

        Rom(String title, String repo, String extension, String hint, String system,
            String emulator, String license, String description) {
            this.title = title;
            this.repo = repo;
            this.extension = extension;
            this.hint = hint;
            this.system = system;
            this.emulator = emulator;
            this.license = license;
            this.description = description;
        }

        public String meta() {
            return system + " · " + emulator + " · " + license + " · " + repo;
        }
    }

    public static final List<Rom> ALL = new ArrayList<>();

    static {
        ALL.add(new Rom("Celeste Classic", "JeffRuLz/Celeste-Classic-GBA", "gba",
                "Celeste.Classic", "GBA", "SkyEmu", "порт от автора",
                "Порт Celeste Classic на Game Boy Advance: та же гора, те же шипы и тот же "
                        + "смертельный рывок, только на экране консоли. Порт сделан энтузиастом "
                        + "и выложен в открытом виде — играется в SkyEmu в один тап."));
        ALL.add(new Rom("HEXES", "EigenlightArts/HEXES", "gba", "HEXES", "GBA", "SkyEmu", "MIT",
                "Паззл-шутер с GBA Jam 2022: чистите поле, стреляя по гексам и собирая комбо. "
                        + "Оригинальная музыка, несколько уровней, исходники под MIT."));
        ALL.add(new Rom("Snek", "LeonarthCG/Snek-GBA", "gba", "snek", "GBA", "SkyEmu", "homebrew",
                "Змейка для GBA, собранная на ассемблере: короткие сессии, чистый пиксельный "
                        + "стиль и никаких лишних кнопок."));
        ALL.add(new Rom("Galaxian Demake", "angelchips13/galaxian-gba-demake", "gba",
                "galaxian", "GBA", "SkyEmu", "MIT",
                "Демейк Galaxian для GBA, сделанный 13-летним разработчиком: волны врагов, "
                        + "узоры и честная аркада в 400 килобайтах."));
        ALL.add(new Rom("Google Dino", "fritzem/Google-Dino-GBA", "gba", "Google-Dino",
                "GBA", "SkyEmu", "MIT",
                "Тот самый динозаврик из браузера, но на Game Boy Advance: прыжки через кактусы "
                        + "и разгон по кнопке. 100 килобайт чистого ретро."));
        ALL.add(new Rom("Space Invaders (GB)", "LaroldsJubilantJunkyard/space-invaders-gameboy",
                "gb", "SpaceInvaders", "GB", "SkyEmu", "homebrew",
                "Ремейк Space Invaders для Game Boy, написанный с нуля на GBDK: пришельцы "
                        + "спускаются, пушка стреляет, 32 КБ на всё."));
        ALL.add(new Rom("Cursor Game", "ALittleBit8Bit/Cursor-Game", "gb", "Cursor",
                "GB", "SkyEmu", "homebrew",
                "Маленькая игра-головоломка для Game Boy: двигайте курсор, открывайте поле, "
                        + "ищите выход. Old-school, как картридж из 90-х."));
    }

    private RetroGames() {
    }

    public static Rom byTitle(String title) {
        if (title == null) return null;
        for (Rom rom : ALL) {
            if (rom.title.equalsIgnoreCase(title)) return rom;
        }
        return null;
    }
}
