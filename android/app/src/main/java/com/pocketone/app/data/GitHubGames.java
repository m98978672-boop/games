package com.pocketone.app.data;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Каталог существующих игр с открытым кодом, которые раздают готовые APK
 * в GitHub Releases. Ничего не придумано: каждая запись — реальный репозиторий,
 * у которого есть файл .apk в последнем релизе (проверено через GitHub API).
 *
 * Нажатие на карточку сразу качает APK (никаких браузеров и страниц),
 * после установки та же карточка открывает игру.
 */
public final class GitHubGames {

    public static final class Game {
        public final String title;
        public final String repo;
        public final String pkg;
        /** Подсказка, по которой выбирается нужный .apk из релиза. */
        public final String assetHint;
        public final String genre;
        public final String mode;
        public final String players;
        public final String license;
        public final String about;

        Game(String title, String repo, String pkg, String assetHint, String genre,
             String mode, String players, String license, String about) {
            this.title = title;
            this.repo = repo;
            this.pkg = pkg;
            this.assetHint = assetHint;
            this.genre = genre;
            this.mode = mode;
            this.players = players;
            this.license = license;
            this.about = about;
        }

        public String cardSubtitle() {
            return about + " · " + players + " чел. · " + license;
        }
    }

    public static final class Folder {
        public final String id;
        public final String title;
        public final String subtitle;
        public final List<Game> games = new ArrayList<>();

        Folder(String id, String title, String subtitle) {
            this.id = id;
            this.title = title;
            this.subtitle = subtitle;
        }
    }

    public static final List<Game> ALL = new ArrayList<>();

    static {
        ALL.add(new Game("Shattered Pixel Dungeon", "00-Evan/shattered-pixel-dungeon",
                "com.shatteredpixel.shatteredpixeldungeon", "Android", "рогалик", "solo", "1",
                "GPL-3.0", "подземелья, 25 этажей, хардкор"));
        ALL.add(new Game("Mindustry", "Anuken/MindustryBuilds", "io.anuke.mindustry",
                "Android", "стратегия", "ffa", "1–4", "GPL-3.0", "башни и конвейеры, LAN"));
        ALL.add(new Game("Unciv", "yairm210/Unciv", "com.unciv.app", "signed",
                "стратегия", "ffa", "1–8", "MPL-2.0", "Civilization на телефоне"));
        ALL.add(new Game("Luanti (Minetest)", "luanti-org/luanti", "org.luanti.luanti",
                "v8a", "песочница", "ffa", "1–10", "LGPL-2.1", "блочный мир и сервера"));
        ALL.add(new Game("Cataclysm: Dark Days Ahead", "CleverRaven/Cataclysm-DDA",
                "com.cleverraven.cataclysmdda", "android-x", "рогалик", "solo", "1",
                "CC-BY-SA", "зомби-апокалипсис, крафт, выживание"));
        ALL.add(new Game("Simon Tatham's Puzzles", "chrisboyle/sgtpuzzles",
                "name.boyle.chris.sgtpuzzles", "SGTPuzzles", "логика", "solo", "1",
                "MIT", "40+ головоломок в одном APK"));
        ALL.add(new Game("DevilutionX", "diasurgical/devilutionX",
                "org.diasurgical.devilutionx", "android.apk", "рогалик", "duo", "1–4",
                "Unlicense", "Diablo с PlayStation 1 и ПК"));
        ALL.add(new Game("OpenBOR", "DCurrent/openbor", "org.openbor.engine",
                "Android", "аркада", "duo", "1–4", "BSD-3", "движок beat'em up: бесплатные игры"));
        ALL.add(new Game("TIC-80", "nesbox/TIC-80", "com.nesbox.tic", "android",
                "аркада", "solo", "1", "MIT", "фэнтези-консоль, готовые картриджи"));
        ALL.add(new Game("SuperTuxKart", "supertuxkart/stk-code", "org.supertuxkart.stk",
                ".apk", "гонки", "ffa", "1–8", "GPL-3.0", "карты, оружие, сетевые гонки"));
        ALL.add(new Game("Lichess", "lichess-org/lichobile", "org.lichess.mobileapp",
                "app-release", "настольные", "duel", "2", "GPL-3.0", "шахматы: онлайн и с ботом"));
        ALL.add(new Game("2048 (классика с веба)", "SecUSo/privacy-friendly-2048",
                "org.secuso.privacyfriendly2048", "release", "логика", "solo", "1",
                "GPL-3.0", "та же 2048, но нативная для телефона"));
        ALL.add(new Game("Судоку", "SecUSo/privacy-friendly-sudoku",
                "org.secuso.privacyfriendlysudoku", "release", "логика", "solo", "1",
                "GPL-3.0", "сетки 4 уровней, без рекламы"));
        ALL.add(new Game("Сапёр", "SecUSo/privacy-friendly-minesweeper",
                "org.secuso.privacyfriendlyminesweeper", "release", "логика", "solo", "1",
                "GPL-3.0", "мины, флажки, три сложности"));
        ALL.add(new Game("Мемори", "SecUSo/privacy-friendly-memory",
                "org.secuso.privacyfriendlymemory", "release", "логика", "solo", "1",
                "GPL-3.0", "карточки на память, несколько наборов"));
        ALL.add(new Game("Klooni 1010!", "LonamiWebs/Klooni1010", "dev.lonami.klooni",
                "Klooni", "логика", "solo", "1", "GPL-3.0", "1010! с веба, тач-управление"));
        ALL.add(new Game("ROTA: Bend Gravity", "HarmonyHoney/ROTA",
                "org.godotengine.rota", "ROTA", "платформер", "solo", "1", "MIT",
                "гравитация, блоки, один палец"));
        ALL.add(new Game("RetroWars", "retrowars/retrowars", "com.serwylo.retrowars",
                "retrowars", "аркада", "ffa", "2–4", "GPL-3.0", "ретро-аркады против друзей"));
        ALL.add(new Game("Simutrans", "simutrans/simutrans", "org.simutrans.simutrans",
                "simuandroid", "стратегия", "solo", "1", "Artistic-1.0", "транспортная империя"));
        ALL.add(new Game("Cataclysm: Bright Nights", "cataclysmbnteam/Cataclysm-BN",
                "com.cataclysmbnteam.cataclysm_bn", "x64", "рогалик", "solo", "1",
                "CC-BY-SA", "сборка CDDA с упором на бой"));
    }

    private GitHubGames() {
    }

    public static List<Folder> folders() {
        List<Folder> folders = new ArrayList<>();
        folders.add(folder("solo", "Одиночные", "кампании и рогалики для одного", "mode:solo"));
        folders.add(folder("duel", "1 на 1", "шахматы и дуэли", "mode:duel"));
        folders.add(folder("ffa", "Все против всех", "сетевые матчи на 4–10 человек", "mode:ffa"));
        folders.add(folder("roguelike", "Рогалики", "подземелья и выживание", "genre:рогалик"));
        folders.add(folder("strategy", "Стратегии", "строить, воевать, развиваться", "genre:стратегия"));
        folders.add(folder("arcade", "Аркады", "быстрые игры и движки", "genre:аркада"));
        folders.add(folder("racing", "Гонки", "скорость и трассы", "genre:гонки"));
        folders.add(folder("table", "Настольные", "шахматы и логика", "genre:настольные"));
        folders.add(folder("sandbox", "Песочницы", "открытый мир", "genre:песочница"));
        folders.add(folder("logic", "Логика", "2048, судоку, сапёр, мемори", "genre:логика"));
        folders.add(folder("platform", "Платформеры", "прыжки и гравитация", "genre:платформер"));
        folders.add(retro());
        return folders;
    }

    /** Отдельная папка для игр «с плоек» и аркад: порты и открытые движки. */
    private static Folder retro() {
        Folder folder = new Folder("retro", "Ретро и консоли",
                "PS1, аркады, фэнтези-консоль — всё с телефона");
        for (String title : new String[]{"DevilutionX", "OpenBOR", "TIC-80", "RetroWars",
                "ROTA: Bend Gravity", "Klooni 1010!"}) {
            for (Game game : ALL) {
                if (game.title.equals(title)) folder.games.add(game);
            }
        }
        return folder;
    }

    private static Folder folder(String id, String title, String subtitle, String key) {
        Folder folder = new Folder(id, title, subtitle);
        String value = key.substring(key.indexOf(':') + 1);
        boolean byMode = key.startsWith("mode:");
        for (Game game : ALL) {
            if (byMode ? value.equals(game.mode) : value.equals(game.genre)) {
                folder.games.add(game);
            }
        }
        return folder;
    }

    public static Folder folderById(String id) {
        for (Folder folder : folders()) {
            if (folder.id.equals(id)) return folder;
        }
        return null;
    }

    public static List<Game> search(String query) {
        List<Game> result = new ArrayList<>();
        String needle = query == null ? "" : query.trim().toLowerCase(Locale.getDefault());
        for (Game game : ALL) {
            if (needle.isEmpty()
                    || game.title.toLowerCase(Locale.getDefault()).contains(needle)
                    || game.genre.contains(needle)
                    || game.about.contains(needle)
                    || game.repo.toLowerCase(Locale.getDefault()).contains(needle)
                    || modeName(game.mode).contains(needle)) {
                result.add(game);
            }
        }
        return result;
    }

    public static String modeName(String mode) {
        if ("duel".equals(mode)) return "1 на 1";
        if ("duo".equals(mode)) return "2 на 2";
        if ("ffa".equals(mode)) return "все против всех";
        return "одиночная";
    }
}
