package com.pocketone.app.data;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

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

        /** Человеческое описание для карточки игры. */
        public String description() {
            String value = DESCRIPTIONS.get(title);
            return value == null ? about : value;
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


    private static final Map<String, String> DESCRIPTIONS = new LinkedHashMap<>();

    static {
        DESCRIPTIONS.put("TowerJumper",
                "Прыжковый платформер про башню: этаж за этажом, с новыми способностями и "
                        + "ловушками. Управление рассчитано на палец, уровни короткие — удобно "
                        + "играть в дороге.");
        DESCRIPTIONS.put("Tiny Crate",
                "Головоломка-платформер: вы — маленький ящик, который толкают, ставят на кнопки "
                        + "и роняют с высоты. Короткие уровни, чистый пиксельный стиль, лицензия "
                        + "Unlicense — можно делать что угодно.");
        DESCRIPTIONS.put("StormPlane",
                "Вертикальная леталка-шутер: самолёт, волны врагов, боссы и апгрейды. "
                        + "Классика жанра «как в аркадах», написана на SurfaceView, без интернета "
                        + "и рекламы.");
        DESCRIPTIONS.put("Astro Loop",
                "Рогалик-шутер с простым управлением: забег, апгрейды, смерть, новый забег. "
                        + "Без рекламы, без трекинга и даже без разрешения на интернет.");
        DESCRIPTIONS.put("Feudal Tactics",
                "Пошаговая тактика на гексах: покупайте юнитов, захватывайте земли, "
                        + "переигрывайте уровни. Сотни карт и честная GPL-лицензия.");
        DESCRIPTIONS.put("Tetris",
                "Тот самый тетрис: стакан, фигуры, ускорение. Написан на Kotlin и Jetpack "
                        + "Compose, работает офлайн, управление — свайпы и кнопки.");
        DESCRIPTIONS.put("Arrow Escape",
                "Минималистичная головоломка со стрелками: разверните поле так, чтобы все "
                        + "стрелки вышли за край. Спокойная, без таймеров и рекламы.");
        DESCRIPTIONS.put("Gauguin",
                "Судоку-родственник, где вместо цифр — арифметика: складывайте, вычитайте и "
                        + "делите области, чтобы заполнить сетку. Для тех, кому мало обычного судоку.");
        DESCRIPTIONS.put("Tanks (Qt, с GitHub)",
                "Открытая игра студентов БГУ: ограниченная карта со стенами, разными типами "
                        + "покрытия, препятствиями, бонусами и телепортами. Нужно уничтожить "
                        + "всех ботов — их три вида, от сонных до тех, что целенаправленно ищут "
                        + "игрока. Четыре карты, три танка с разными характеристиками.");
        DESCRIPTIONS.put("Tankzors",
                "Аркадные танчики родом из j2me: ездите по лабиринту, расстреливайте врагов и "
                        + "пробивайтесь через уровни. Оригинальный открытый код, портированный на "
                        + "Android автором проекта.");
        DESCRIPTIONS.put("SuperTux",
                "Классический платформер с открытым кодом: пингвин Тикс бежит по заснеженным "
                        + "уровням, прыгает на врагов и собирает монеты. Android-сборки выходят "
                        + "прямо в релизах проекта, поэтому игра ставится в одно нажатие.");
        DESCRIPTIONS.put("Shattered Pixel Dungeon",
                "Классический рогалик: 25 этажей подземелья, шесть героев с разными умениями, "
                        + "сотни предметов и пошаговые бои. Каждый забег уникален, смерть окончательна. "
                        + "Управление полностью сенсорное, интерфейс под палец.");
        DESCRIPTIONS.put("Mindustry",
                "Стратегия-песочница: добывайте руду, стройте конвейеры и турели, защищайте ядро "
                        + "от волн врагов. Кампания, выживание и сетевые матчи по LAN и интернету "
                        + "на 4 игрока.");
        DESCRIPTIONS.put("Unciv",
                "Открытая реинкарнация Civilization для телефона: города, наука, дипломатия, "
                        + "юниты и победы разных типов. Работает офлайн, есть горячее место на 8 игроков.");
        DESCRIPTIONS.put("Luanti (Minetest)",
                "Блочная песочница с открытым кодом: копайте, стройте, ставьте моды. "
                        + "Подключайтесь к публичным серверам и играйте с десятком друзей одновременно.");
        DESCRIPTIONS.put("Cataclysm: Dark Days Ahead",
                "Пошаговый рогалик про выживание после зомби-апокалипсиса: крафт, транспорт, "
                        + "раны, голод и холод. Огромный мир и глубокая симуляция — с телефона.");
        DESCRIPTIONS.put("Cataclysm: Bright Nights",
                "Ветка Cataclysm с упором на бой и баланс: те же крафт и выживание, "
                        + "но противники опаснее, а оружие ближнего боя полезнее.");
        DESCRIPTIONS.put("Simon Tatham's Puzzles",
                "Сборник из 40+ логических головоломок в одном APK: сапёр, судоку, пазлы, "
                        + "мосты, нетсл.. Каждая генерируется бесконечно и настраивается по сложности.");
        DESCRIPTIONS.put("DevilutionX",
                "Порт Diablo с PlayStation 1 и ПК на современные устройства: те же катакомбы, "
                        + "те же классы, те же демоны. Нужны файлы данных игры (DIABDAT.MPQ), "
                        + "их кладут в папку приложения.");
        DESCRIPTIONS.put("OpenBOR",
                "Движок аркадных beat'em up: запускает бесплатные игры-моды в жанре "
                        + "Streets of Rage. Управление экранными кнопками, играется вдвоём на одном телефоне.");
        DESCRIPTIONS.put("TIC-80",
                "Фэнтези-консоль: тысячи маленьких игр-картриджей в одном приложении, "
                        + "плюс встроенный редактор кода и спрайтов. Идеально для коротких сессий в дороге.");
        DESCRIPTIONS.put("SuperTuxKart",
                "Аркадные гонки с открытым кодом: 20+ трасс, оружие, восемь персонажей "
                        + "и сетевые заезды. На телефоне — виртуальный руль и газ.");
        DESCRIPTIONS.put("Lichess",
                "Шахматы с открытым кодом: играйте онлайн, с ботом любого уровня или решайте задачи. "
                        + "Полностью бесплатно, без рекламы и подписок.");
        DESCRIPTIONS.put("2048 (классика с веба)",
                "Та самая 2048 с браузера, но нативная и без интернета: свайпы, плитки, "
                        + "рекорды. Работает мгновенно и не грузит батарею.");
        DESCRIPTIONS.put("Судоку",
                "Судоку без рекламы: четыре уровня сложности, подсказки, заметки в клетках "
                        + "и сохранение партии. Интерфейс рассчитан на палец.");
        DESCRIPTIONS.put("Сапёр",
                "Классический сапёр: три сложности, флажки долгим нажатием, первая клетка "
                        + "всегда без мины. Тот же, что был в Windows, но с телефона.");
        DESCRIPTIONS.put("Мемори",
                "Игра на память: открывайте карточки парами, тренируйте внимание. "
                        + "Несколько наборов картинок и уровней сложности.");
        DESCRIPTIONS.put("Klooni 1010!",
                "1010! с веба, переписанная нативно: ставьте блоки на сетку 10×10, "
                        + "собирайте линии и не дайте полю заполниться. Тактильная и спокойная.");
        DESCRIPTIONS.put("ROTA: Bend Gravity",
                "Платформер, где вы гнёте гравитацию: один палец, блоки и повороты мира. "
                        + "Короткие уровни, приятная музыка, полностью офлайн.");
        DESCRIPTIONS.put("RetroWars",
                "Ретро-аркады против друзей: пинг-понг, змейка и другие мини-игры по Bluetooth "
                        + "или через интернет на 2–4 человека, в любом составе команд.");
        DESCRIPTIONS.put("Simutrans",
                "Транспортная стратегия: соединяйте города дорогами, поездами и самолётами, "
                        + "управляйте расписаниями и прибылью. Глубокая экономика на телефоне.");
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
        ALL.add(new Game("TowerJumper", "Dariasteam/TowerJumper", "com.dariasteam.towerjumper",
                "TowerJumper", "платформер", "solo", "1", "GPL-3.0",
                "прыжки по башне, способности и этажи"));
        ALL.add(new Game("Tiny Crate", "HarmonyHoney/tiny_crate", "org.godotengine.tinycrate",
                "Tiny-Crate", "платформер", "solo", "1", "Unlicense",
                "ящик-головоломка: толкай, прыгай, думай"));
        ALL.add(new Game("StormPlane", "HurTeng/StormPlane", "com.hurteng.stormplane",
                "StormPlane", "аркада", "solo", "1", "Apache-2.0",
                "вертикальный скролл-шутер про самолёт"));
        ALL.add(new Game("Astro Loop", "PubDeer/astro-loop", "com.pubdeer.astroloop",
                "astro-loop", "аркада", "solo", "1", "GPL-3.0",
                "рогалик-шутер с простым управлением"));
        ALL.add(new Game("Feudal Tactics", "Sesu8642/FeudalTactics", "com.sesu8642.feudaltactics",
                "FeudalTactics", "стратегия", "duel", "1–2", "GPL-3.0",
                "пошаговая тактика: захватывай земли"));
        ALL.add(new Game("Tetris", "mykola-dev/Tetris", "dev.mykola.tetris",
                "tetris", "логика", "solo", "1", "Apache-2.0",
                "классический тетрис на Kotlin"));
        ALL.add(new Game("Arrow Escape", "sidhant947/ArrowEscape", "com.sidhant.arrowescape",
                "arm64", "логика", "solo", "1", "GPL-3.0",
                "стрелки-головоломки без спешки"));
        ALL.add(new Game("Gauguin", "meikpiep/gauguin", "de.meikpiep.gauguin",
                "gauguin", "логика", "solo", "1", "GPL-3.0",
                "судоку с арифметикой вместо цифр"));
        ALL.add(new Game("Tanks (Qt, с GitHub)", "anevero/tanks", "org.qtproject.example.tanks",
                "arm64", "аркада", "solo", "1", "GPL-3.0",
                "танк против ботов: четыре карты, бонусы, телепорты"));
        ALL.add(new Game("Tankzors", "CyanogenMod13/TankzorsPro", "com.tankzors.game",
                "tankzors", "аркада", "solo", "1", "GPL-3.0",
                "оригинальная аркада про танки, порт с j2me"));
        ALL.add(new Game("SuperTux", "SuperTux/supertux", "org.supertux",
                "arm64-v8a", "платформер", "solo", "1", "GPL-3.0",
                "пингвин, уровни и секреты — сборки APK в релизах"));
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
                "Tankzors", "Tanks (Qt, с GitHub)", "Tiny Crate", "Astro Loop", "Tetris",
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
