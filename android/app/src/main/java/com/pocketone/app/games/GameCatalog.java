package com.pocketone.app.games;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Встроенная библиотека: игры лежат внутри APK, ничего не скачивается и не открывается
 * в браузере. Каталоги — это папки по режимам и жанрам, а не отдельные игры.
 */
public final class GameCatalog {

    public interface Factory {
        Game create();
    }

    public static final class Entry {
        public final String title;
        public final String subtitle;
        public final String genre;
        public final String players;
        public final String mode;
        public final Factory factory;
        /** Специальное действие для сетевых игр: "pong". */
        public final String action;

        Entry(String title, String subtitle, String genre, String players, String mode,
              Factory factory, String action) {
            this.title = title;
            this.subtitle = subtitle;
            this.genre = genre;
            this.players = players;
            this.mode = mode;
            this.factory = factory;
            this.action = action;
        }

        public Game create() {
            return factory == null ? null : factory.create();
        }
    }

    public static final class Folder {
        public final String id;
        public final String title;
        public final String subtitle;
        public final List<Entry> games = new ArrayList<>();

        Folder(String id, String title, String subtitle) {
            this.id = id;
            this.title = title;
            this.subtitle = subtitle;
        }
    }

    private static List<Entry> entries;

    private GameCatalog() {
    }

    public static synchronized List<Entry> all() {
        if (entries != null) return entries;
        List<Entry> list = new ArrayList<>();

        list.add(new Entry("Змейка", "аркада · 1 игрок · свайпы", "аркада", "1", "solo",
                SnakeGame::new, null));
        list.add(new Entry("Тетрис", "аркада · 1 игрок · стакан 10×18", "аркада", "1", "solo",
                TetrisGame::new, null));
        list.add(new Entry("Арканоид", "аркада · 1 игрок · кирпичи", "аркада", "1", "solo",
                BreakoutGame::new, null));
        list.add(new Entry("Космические захватчики", "аркада · 1 игрок · волны", "аркада", "1",
                "solo", InvadersGame::new, null));
        list.add(new Entry("Птичка", "аркада · 1 игрок · трубы", "аркада", "1", "solo",
                FlappyGame::new, null));
        list.add(new Entry("2048", "логика · 1 игрок · плитки", "логика", "1", "solo",
                Game2048::new, null));
        list.add(new Entry("Сапёр", "логика · 1 игрок · 9×9, 10 мин", "логика", "1", "solo",
                MinesweeperGame::new, null));
        list.add(new Entry("Пятнашки", "логика · 1 игрок · 4×4", "логика", "1", "solo",
                FifteenGame::new, null));
        list.add(new Entry("Мемори", "логика · 1 игрок · 8 пар", "логика", "1", "solo",
                MemoryGame::new, null));
        list.add(new Entry("Крестики-нолики с ботом", "настольные · 1 игрок", "настольные", "1",
                "solo", () -> new TicTacToeGame(true), null));
        list.add(new Entry("Камень-ножницы-бумага", "настольные · 1 игрок · до 3", "настольные",
                "1", "solo", RpsGame::new, null));
        list.add(new Entry("Крестики-нолики 1 на 1", "настольные · 2 игрока · по очереди",
                "настольные", "2", "duel", () -> new TicTacToeGame(false), null));
        list.add(new Entry("Дуэль реакции 1 на 1", "спорт · 2 игрока · половины экрана", "спорт",
                "2", "duel", ReactionGame::new, null));
        list.add(new Entry("Пинг-понг 1 на 1", "спорт · 2 игрока · локально или по Wi-Fi",
                "спорт", "2", "duel", null, "pong"));
        list.add(new Entry("Пинг-понг 2 на 2", "спорт · 4 игрока · по ракетке каждому", "спорт",
                "4", "duo", PongDuoGame::new, null));
        list.add(new Entry("Арена 2 на 2", "арена · 4 игрока · вы с ботом против двух", "арена",
                "4", "duo", () -> new ArenaGame(true), null));
        list.add(new Entry("Арена: все против всех", "арена · 4 игрока · 30 секунд", "арена",
                "4", "ffa", () -> new ArenaGame(false), null));

        entries = list;
        return entries;
    }

    public static List<Folder> folders() {
        List<Folder> folders = new ArrayList<>();
        folders.add(folder("duel", "1 на 1", "дуэли: двое на одном телефоне или по Wi-Fi", "mode:duel"));
        folders.add(folder("duo", "2 на 2", "четверо на одном экране", "mode:duo"));
        folders.add(folder("ffa", "Все против всех", "четверо одновременно", "mode:ffa"));
        folders.add(folder("solo", "Одиночные", "против компьютера", "mode:solo"));
        folders.add(folder("arcade", "Аркады", "реакция и скорость", "genre:аркада"));
        folders.add(folder("logic", "Логика", "подумать", "genre:логика"));
        folders.add(folder("table", "Настольные", "ход за ходом", "genre:настольные"));
        folders.add(folder("sport", "Спорт и дуэли", "пинг-понг и реакция", "genre:спорт"));
        folders.add(folder("arena", "Арена", "кристаллы и боты", "genre:арена"));
        return folders;
    }

    private static Folder folder(String id, String title, String subtitle, String key) {
        Folder folder = new Folder(id, title, subtitle);
        String value = key.substring(key.indexOf(':') + 1);
        boolean byMode = key.startsWith("mode:");
        for (Entry entry : all()) {
            if (byMode ? value.equals(entry.mode) : value.equals(entry.genre)) {
                folder.games.add(entry);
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

    public static List<Entry> search(String query) {
        List<Entry> result = new ArrayList<>();
        String needle = query == null ? "" : query.trim().toLowerCase(Locale.getDefault());
        for (Entry entry : all()) {
            if (needle.isEmpty()
                    || entry.title.toLowerCase(Locale.getDefault()).contains(needle)
                    || entry.genre.contains(needle)
                    || entry.subtitle.contains(needle)
                    || modeName(entry.mode).contains(needle)) {
                result.add(entry);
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
