package com.pocketone.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;

import com.pocketone.app.data.Catalog;
import com.pocketone.app.data.EmulatorInstaller;
import com.pocketone.app.data.GameLibrary;
import com.pocketone.app.data.LanLobby;
import com.pocketone.app.data.Storage;
import com.pocketone.app.games.Game;
import com.pocketone.app.games.GameCatalog;
import com.pocketone.app.games.GameHostView;
import com.pocketone.app.ui.BootView;
import com.pocketone.app.ui.GuideView;
import com.pocketone.app.ui.Icons;
import com.pocketone.app.ui.PongView;
import com.pocketone.app.ui.XmbView;
import com.pocketone.app.update.Updater;

import java.io.File;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Один экран: загрузка → гибридное меню (XMB + Guide) → игра/лобби поверх.
 * Раздел «Игры»: встроенные нативные игры, каталоги-папки, образы пользователя,
 * эмуляторы и лобби. Все игры нарисованы на Canvas внутри APK.
 * Без WebView, без браузера, без интернета для самой игры.
 */
public class MainActivity extends Activity implements XmbView.Callback {

    private static final int REQ_TREE = 1001;
    private static final String PREFS = "pocket-one";
    private static final String KEY_AUTO_UPDATE = "auto_update";
    private static final String KEY_TREE = "tree_uri";
    private static final String KEY_ANIMATION = "boot_animation";
    private static final String SCREEN_ROOT = "root";
    private static final String SCREEN_ALL = "all";
    private static final String SCREEN_FOLDERS = "folders";
    private static final String SCREEN_FOLDER = "folder";
    private static final String SCREEN_MINE = "mine";
    private static final String SCREEN_EMULATORS = "emulators";
    private static final String SCREEN_LOBBY = "lobby";

    private SharedPreferences prefs;
    private FrameLayout root;
    private XmbView xmb;
    private GuideView guide;
    private BootView boot;
    private EditText searchBar;
    private PongView pongView;

    private final List<GameLibrary.Game> games = new ArrayList<>();
    private final List<GameLibrary.Game> visibleGames = new ArrayList<>();
    private long budgetUsed;

    private Updater.Update pendingUpdate;
    private String pendingVersion;
    private long pendingDownloadId = -1;

    private String pendingEmuPkg;
    private String pendingEmuVersion;
    private long pendingEmuDownloadId = -1;

    private String catalogQuery = "";
    private String screen = SCREEN_ROOT;
    private String folderId;
    private GameHostView gameHost;

    private final List<LanLobby.Server> servers = new ArrayList<>();
    private final List<LanLobby.Peer> peers = new ArrayList<>();
    private int serverIndex;
    private int serverPing = -1;
    private ServerSocket hostSocket;
    private Thread hostThread;

    private final BroadcastReceiver downloadReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
            if (id == pendingDownloadId && pendingVersion != null) {
                File apk = Updater.apkFile(MainActivity.this, pendingVersion);
                if (apk.exists()) {
                    xmb.showMessage("Устанавливаю… при конфликте удалите старую версию");
                    Updater.install(MainActivity.this, apk);
                }
                return;
            }
            if (id == pendingEmuDownloadId && pendingEmuPkg != null) {
                File apk = EmulatorInstaller.apkFile(MainActivity.this, pendingEmuPkg, pendingEmuVersion);
                if (apk.exists()) {
                    xmb.showMessage("Устанавливаю " + Catalog.emulatorName(pendingEmuPkg));
                    Updater.install(MainActivity.this, apk);
                } else {
                    xmb.showMessage("APK не найден — попробуйте ещё раз");
                }
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        goFullscreen();

        root = new FrameLayout(this);
        setContentView(root);

        xmb = new XmbView(this);
        xmb.setCallback(this);
        xmb.setVisibility(View.GONE);
        root.addView(xmb, matchParent());

        guide = new GuideView(this);
        buildGuideEntries();
        root.addView(guide, matchParent());

        servers.addAll(LanLobby.servers(this));

        if (prefs.getBoolean(KEY_ANIMATION, true)) {
            boot = new BootView(this);
            root.addView(boot, matchParent());
            boot.start(this::onBootFinished);
        } else {
            onBootFinished();
        }
    }

    private FrameLayout.LayoutParams matchParent() {
        return new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT);
    }

    private void goFullscreen() {
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    private void onBootFinished() {
        xmb.setVisibility(View.VISIBLE);
        if (boot != null) {
            boot.animate().alpha(0f).setDuration(260).withEndAction(() -> {
                root.removeView(boot);
                boot = null;
            }).start();
        }
        buildCategories();
        rescan();
        maybeCheckUpdate(false);
    }

    // ------------------------------------------------------------------ меню

    private void buildCategories() {
        List<XmbView.Category> categories = new ArrayList<>();
        int green = Color.parseColor("#10B981");
        int blue = Color.parseColor("#2B7FFF");

        if (SCREEN_FOLDERS.equals(screen)) {
            XmbView.Category folderCat = new XmbView.Category("КАТАЛОГИ", Icons.CAT_CATALOG);
            folderCat.items.add(backItem());
            for (GameCatalog.Folder folder : GameCatalog.folders()) {
                folderCat.items.add(new XmbView.Item(folder.title,
                        folder.games.size() + " игр · " + folder.subtitle, blue,
                        "folder:" + folder.id, false, Icons.CAT_CATALOG, 1));
            }
            folderCat.summary = "каталог — это папка с играми, а не игра";
            categories.add(folderCat);
            xmb.setCategories(categories);
            return;
        }

        if (SCREEN_FOLDER.equals(screen)) {
            GameCatalog.Folder folder = GameCatalog.folderById(folderId);
            XmbView.Category folderView = new XmbView.Category(
                    folder == null ? "КАТАЛОГ" : upper(folder.title), Icons.CAT_CATALOG);
            folderView.items.add(backItem());
            if (folder != null) {
                for (GameCatalog.Entry entry : folder.games) folderView.items.add(entryItem(entry, green));
                folderView.summary = folder.games.size() + " игр · " + folder.subtitle;
            }
            categories.add(folderView);
            xmb.setCategories(categories);
            return;
        }

        if (SCREEN_ALL.equals(screen)) {
            List<GameCatalog.Entry> found = GameCatalog.search(catalogQuery);
            XmbView.Category allCat = new XmbView.Category("ВСЕ ИГРЫ", Icons.CAT_GAMES);
            allCat.items.add(backItem());
            allCat.items.add(new XmbView.Item("Поиск",
                    catalogQuery.isEmpty() ? "нажмите и введите название"
                            : "запрос: " + catalogQuery,
                    0, "search", false, Icons.CAT_CATALOG, 1));
            for (GameCatalog.Entry entry : found) allCat.items.add(entryItem(entry, green));
            allCat.summary = found.size() + " из " + GameCatalog.all().size()
                    + " · всё внутри APK";
            categories.add(allCat);
            xmb.setCategories(categories);
            return;
        }

        if (SCREEN_MINE.equals(screen)) {
            XmbView.Category mineCat = new XmbView.Category("МОИ ОБРАЗЫ", Icons.CAT_GAMES);
            mineCat.items.add(backItem());
            for (GameLibrary.Game game : visibleGames) {
                mineCat.items.add(new XmbView.Item(game.title, game.subtitle(), blue, game,
                        false, Icons.forExtension(game.ext), 1));
            }
            if (visibleGames.isEmpty()) {
                mineCat.items.add(new XmbView.Item("Пусто",
                        "выберите папку с образами: Настройки → «Выбрать папку с играми»",
                        0, "add_folder", false, Icons.CAT_SETTINGS, 1));
            }
            mineCat.summary = Storage.summary(visibleGames.size(), games.size(), budgetUsed);
            categories.add(mineCat);
            xmb.setCategories(categories);
            return;
        }

        if (SCREEN_EMULATORS.equals(screen)) {
            XmbView.Category emuCat = new XmbView.Category("ЭМУЛЯТОРЫ", Icons.CAT_EMULATORS);
            emuCat.items.add(backItem());
            for (Catalog.Emulator emulator : Catalog.EMULATORS) {
                boolean installed = isInstalled(emulator.pkg);
                boolean github = EmulatorInstaller.hasGithubSource(emulator.pkg);
                String action = installed ? "установлен · Открыть"
                        : github ? "Скачать APK из GitHub" : "Открыть страницу загрузки";
                emuCat.items.add(new XmbView.Item(
                        emulator.name,
                        emulator.system + " · " + action,
                        installed ? green : blue,
                        emulator, false, Icons.forEmulator(emulator.pkg), installed ? 1 : 2));
            }
            emuCat.summary = installedCount() + " из " + Catalog.EMULATORS.length + " установлено";
            categories.add(emuCat);
            xmb.setCategories(categories);
            return;
        }

        if (SCREEN_LOBBY.equals(screen)) {
            XmbView.Category lobbyCat = new XmbView.Category("ЛОББИ", Icons.CAT_LOBBY);
            lobbyCat.items.add(backItem());
            String serverName = servers.isEmpty()
                    ? "нет списка" : servers.get(serverIndex % servers.size()).name;
            lobbyCat.items.add(new XmbView.Item("Сервер: " + serverName,
                    serverPing >= 0 ? "пинг " + serverPing + " мс · тап — следующий"
                            : "тап — выбрать и замерить",
                    0, "cycle_server", false, Icons.CAT_LOBBY, 1));
            lobbyCat.items.add(new XmbView.Item("Замерить пинг всех",
                    "бесплатные точки: Яндекс, Cloudflare, Google", 0, "ping_all",
                    false, Icons.CAT_LOBBY, 1));
            lobbyCat.items.add(new XmbView.Item("Найти друга в Wi-Fi",
                    "поиск хоста в этой же сети (0–5 мс)", 0, "discover",
                    false, Icons.CAT_LOBBY, 1));
            lobbyCat.items.add(new XmbView.Item("Создать игру (хост)",
                    "ждём друга на порту " + LanLobby.GAME_PORT, 0, "host",
                    false, Icons.CAT_LOBBY, 1));
            lobbyCat.items.add(new XmbView.Item("Пинг-понг 1 на 1",
                    "локально на одном телефоне", 0, "pong_local", false, Icons.CAT_LOBBY, 1));
            for (LanLobby.Peer peer : peers) {
                lobbyCat.items.add(new XmbView.Item("Войти: " + peer.name,
                        peer.address + " · " + LanLobby.GAME_PORT, green, peer,
                        false, Icons.CAT_LOBBY, 1));
            }
            lobbyCat.summary = (serverPing >= 0 ? "пинг " + serverPing + " мс" : "пинг не измерен")
                    + " · друзей в сети: " + peers.size();
            categories.add(lobbyCat);
            xmb.setCategories(categories);
            return;
        }

        XmbView.Category gamesCat = new XmbView.Category("ИГРЫ", Icons.CAT_GAMES);
        gamesCat.items.add(new XmbView.Item("Все игры",
                GameCatalog.all().size() + " встроенных игр · работают без интернета", green,
                "go:" + SCREEN_ALL, false, Icons.GAME, 1));
        gamesCat.items.add(new XmbView.Item("Каталоги",
                GameCatalog.folders().size()
                        + " папок: 1 на 1, 2 на 2, все против всех, одиночные, жанры", blue,
                "go:" + SCREEN_FOLDERS, false, Icons.CAT_CATALOG, 1));
        gamesCat.items.add(new XmbView.Item("Мои образы",
                visibleGames.size() + " файлов · запуск в эмуляторе", 0, "go:" + SCREEN_MINE,
                false, Icons.RETRO, 1));
        gamesCat.items.add(new XmbView.Item("Эмуляторы",
                installedCount() + " из " + Catalog.EMULATORS.length
                        + " установлено · скачивание с GitHub", 0, "go:" + SCREEN_EMULATORS,
                false, Icons.CAT_EMULATORS, 1));
        gamesCat.items.add(new XmbView.Item("Лобби",
                "играть с другом по Wi-Fi · пинг бесплатных серверов", 0, "go:" + SCREEN_LOBBY,
                false, Icons.CAT_LOBBY, 1));
        gamesCat.summary = "игры, каталоги, эмуляторы и лобби — всё в разделе «Игры»";
        categories.add(gamesCat);

        XmbView.Category updatesCat = new XmbView.Category("ОБНОВЛЕНИЯ", Icons.CAT_UPDATES);
        updatesCat.items.add(new XmbView.Item("Проверить обновление",
                "GitHub Releases · сейчас " + BuildConfig.VERSION_NAME, 0, "check_update",
                false, Icons.CAT_UPDATES, 2));
        updatesCat.items.add(new XmbView.Item("Автообновление",
                prefs.getBoolean(KEY_AUTO_UPDATE, true) ? "включено · проверка при запуске" : "выключено",
                0, "toggle_auto", prefs.getBoolean(KEY_AUTO_UPDATE, true), Icons.CAT_UPDATES, 1));
        if (pendingUpdate != null) {
            updatesCat.items.add(new XmbView.Item("Установить " + pendingUpdate.version,
                    "скачать APK и обновить приложение", 0, "install_update",
                    false, Icons.CAT_UPDATES, 2));
        }
        updatesCat.summary = "версия " + BuildConfig.VERSION_NAME;
        categories.add(updatesCat);

        XmbView.Category settingsCat = new XmbView.Category("НАСТРОЙКИ", Icons.CAT_SETTINGS);
        settingsCat.items.add(new XmbView.Item("Хранилище игр",
                Storage.locationLabel(treeUri()) + " · свободно " + Storage.human(Storage.freeBytes()),
                0, "storage_info", false, Icons.CAT_SETTINGS, 1));
        settingsCat.items.add(new XmbView.Item("Выбрать папку с играми",
                "SAF: внутренняя память, SD-карта или диск", 0, "add_folder",
                false, Icons.CAT_SETTINGS, 1));
        settingsCat.items.add(new XmbView.Item("Лимит библиотеки",
                "60 ГБ · занято " + Storage.human(budgetUsed), 0, "budget_info",
                false, Icons.CAT_SETTINGS, 1));
        settingsCat.items.add(new XmbView.Item("Загрузочная анимация",
                prefs.getBoolean(KEY_ANIMATION, true) ? "включена · волны PS + вспышка Xbox" : "выключена",
                0, "toggle_animation", prefs.getBoolean(KEY_ANIMATION, true), Icons.CAT_SETTINGS, 1));
        settingsCat.items.add(new XmbView.Item("Пересканировать файлы",
                "MediaStore + выбранная папка", 0, "rescan", false, Icons.CAT_SETTINGS, 1));
        settingsCat.items.add(new XmbView.Item("О приложении",
                "Pocket One " + BuildConfig.VERSION_NAME + " · " + GameCatalog.all().size()
                        + " встроенных игр · без WebView", 0, "about",
                false, Icons.CAT_SETTINGS, 1));
        settingsCat.summary = Storage.human(Storage.freeBytes()) + " свободно на устройстве";
        categories.add(settingsCat);

        xmb.setCategories(categories);
    }

    private XmbView.Item backItem() {
        return new XmbView.Item("◀ Назад", "вернуться в раздел «Игры»", 0, "back",
                false, Icons.CAT_GAMES, 1);
    }

    private XmbView.Item entryItem(GameCatalog.Entry entry, int accent) {
        String subtitle = entry.subtitle + " · " + GameCatalog.modeName(entry.mode)
                + " · " + entry.players + " чел."
                + (entry.action == null ? "" : " · по Wi-Fi");
        return new XmbView.Item(entry.title, subtitle, accent, entry, false, Icons.GAME, 1);
    }

    private int installedCount() {
        int count = 0;
        for (Catalog.Emulator emulator : Catalog.EMULATORS) {
            if (isInstalled(emulator.pkg)) count++;
        }
        return count;
    }

    private void openScreen(String id) {
        screen = id;
        hideSearch();
        buildCategories();
        xmb.setCategoryIndex(0);
    }

    private void goBack() {
        if (SCREEN_FOLDER.equals(screen)) screen = SCREEN_FOLDERS;
        else screen = SCREEN_ROOT;
        hideSearch();
        buildCategories();
        xmb.setCategoryIndex(0);
    }

    private Uri treeUri() {
        String raw = prefs.getString(KEY_TREE, null);
        return raw == null ? null : Uri.parse(raw);
    }

    private boolean isInstalled(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private void buildGuideEntries() {
        List<GuideView.Entry> entries = new ArrayList<>();
        entries.add(new GuideView.Entry("Игры", "▶", () -> openScreen(SCREEN_ALL)));
        entries.add(new GuideView.Entry("Каталоги", "▦", () -> openScreen(SCREEN_FOLDERS)));
        entries.add(new GuideView.Entry("Лобби", "◎", () -> openScreen(SCREEN_LOBBY)));
        entries.add(new GuideView.Entry("Эмуляторы", "▣", () -> openScreen(SCREEN_EMULATORS)));
        entries.add(new GuideView.Entry("Поиск", "⌕", this::showSearch));
        entries.add(new GuideView.Entry("Пинг серверов", "⟳", this::pingAllServers));
        entries.add(new GuideView.Entry("Настройки", "⚙", () -> openScreen(SCREEN_ROOT)));
        entries.add(new GuideView.Entry("Выход", "⏻", this::finish));
        guide.setEntries(entries);
    }

    private void selectCategory(int index) {
        xmb.setCategoryIndex(index);
    }

    // ------------------------------------------------------------------ действия

    @Override
    public void onItemActivated(XmbView.Category category, XmbView.Item item) {
        if (item.tag instanceof GameCatalog.Entry) {
            openEntry((GameCatalog.Entry) item.tag);
            return;
        }
        if (item.tag instanceof GameLibrary.Game) {
            GameLibrary.launch(this, (GameLibrary.Game) item.tag);
            return;
        }
        if (item.tag instanceof Catalog.Emulator) {
            openEmulator(((Catalog.Emulator) item.tag).pkg);
            return;
        }
        if (item.tag instanceof LanLobby.Peer) {
            joinPeer((LanLobby.Peer) item.tag);
            return;
        }

        String action = String.valueOf(item.tag);
        if (action.startsWith("go:")) {
            openScreen(action.substring(3));
            return;
        }
        if (action.startsWith("folder:")) {
            folderId = action.substring(7);
            screen = SCREEN_FOLDER;
            buildCategories();
            xmb.setCategoryIndex(0);
            return;
        }

        switch (action) {
            case "back":
                goBack();
                break;
            case "search":
                showSearch();
                break;
            case "noop":
                break;
            case "cycle_server":
                cycleServer();
                break;
            case "ping_all":
                pingAllServers();
                break;
            case "discover":
                discoverPeers();
                break;
            case "host":
                hostGame();
                break;
            case "pong_local":
                openPong(null, false);
                break;
            case "check_update":
                maybeCheckUpdate(true);
                break;
            case "install_update":
                startUpdate();
                break;
            case "toggle_auto":
                boolean auto = !prefs.getBoolean(KEY_AUTO_UPDATE, true);
                prefs.edit().putBoolean(KEY_AUTO_UPDATE, auto).apply();
                xmb.showMessage(auto ? "Автообновление включено" : "Автообновление выключено");
                buildCategories();
                break;
            case "toggle_animation":
                boolean animation = !prefs.getBoolean(KEY_ANIMATION, true);
                prefs.edit().putBoolean(KEY_ANIMATION, animation).apply();
                xmb.showMessage(animation ? "Анимация включена" : "Анимация выключена");
                buildCategories();
                break;
            case "add_folder":
                pickFolder();
                break;
            case "rescan":
                rescan();
                break;
            case "storage_info":
                xmb.showMessage("Образы: " + Storage.locationLabel(treeUri())
                        + " · свободно " + Storage.human(Storage.freeBytes()));
                break;
            case "budget_info":
                xmb.showMessage("Лимит 60 ГБ · занято " + Storage.human(budgetUsed)
                        + " · игр " + visibleGames.size() + " из " + games.size());
                break;
            case "about":
                xmb.showMessage("Pocket One " + BuildConfig.VERSION_NAME + " · "
                        + GameCatalog.all().size() + " встроенных игр · всё внутри APK, без WebView");
                break;
            default:
                break;
        }
    }

    private void openEntry(GameCatalog.Entry entry) {
        if ("pong".equals(entry.action)) {
            openPong(null, false);
            return;
        }
        Game game = entry.create();
        if (game == null) {
            xmb.showMessage("Эта игра недоступна");
            return;
        }
        if (gameHost != null) return;
        GameHostView host = new GameHostView(this, game);
        gameHost = host;
        host.setExitListener(() -> {
            root.removeView(host);
            gameHost = null;
            buildCategories();
        });
        root.addView(host, matchParent());
        host.requestFocus();
    }

    private void openEmulator(String pkg) {
        if (isInstalled(pkg)) {
            Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
            if (launch != null) {
                startActivity(launch);
                return;
            }
        }
        if (EmulatorInstaller.hasGithubSource(pkg)) {
            xmb.showMessage("Ищу APK в GitHub Releases…");
            EmulatorInstaller.resolveApk(pkg, (url, version, error) -> {
                if (error != null || url == null) {
                    openUrl(EmulatorInstaller.fallbackPage(pkg) != null
                            ? EmulatorInstaller.fallbackPage(pkg)
                            : "https://play.google.com/store/apps/details?id=" + pkg);
                    return;
                }
                pendingEmuPkg = pkg;
                pendingEmuVersion = version;
                pendingEmuDownloadId = EmulatorInstaller.download(this, pkg, url, version);
                if (pendingEmuDownloadId < 0) {
                    xmb.showMessage("Не удалось начать скачивание");
                } else {
                    xmb.showMessage("Скачиваю " + Catalog.emulatorName(pkg) + " " + version + "…");
                }
            });
            return;
        }
        String page = EmulatorInstaller.fallbackPage(pkg);
        openUrl(page != null ? page : "https://play.google.com/store/apps/details?id=" + pkg);
    }

    private void openUrl(String url) {
        if (url == null || url.isEmpty()) {
            xmb.showMessage("Ссылка недоступна");
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            Toast.makeText(this, "Нет приложения для ссылки", Toast.LENGTH_SHORT).show();
        }
    }

    // ------------------------------------------------------------------ поиск

    private void showSearch() {
        if (searchBar != null) {
            searchBar.requestFocus();
            return;
        }
        searchBar = new EditText(this);
        searchBar.setSingleLine(true);
        searchBar.setImeOptions(EditorInfo.IME_ACTION_DONE);
        searchBar.setHint("Поиск по встроенным играм: змейка, 2048, 1 на 1…");
        searchBar.setTextColor(Color.parseColor("#F2ECDF"));
        searchBar.setHintTextColor(Color.parseColor("#6F6A5F"));
        searchBar.setTextSize(16);
        searchBar.setBackgroundColor(Color.parseColor("#101413"));
        searchBar.setPadding(28, 18, 28, 18);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        params.gravity = Gravity.TOP;
        params.setMargins(40, 96, 40, 0);
        searchBar.setLayoutParams(params);
        searchBar.setText(catalogQuery);
        searchBar.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
                catalogQuery = s.toString();
                screen = SCREEN_ALL;
                buildCategories();
                xmb.setCategoryIndex(0);
            }

            @Override
            public void afterTextChanged(Editable s) {
            }
        });
        searchBar.setOnEditorActionListener((v, actionId, event) -> {
            hideSearch();
            return true;
        });
        root.addView(searchBar);
        searchBar.requestFocus();
    }

    private void hideSearch() {
        if (searchBar == null) return;
        root.removeView(searchBar);
        searchBar = null;
    }

    @Override
    public void onGuideRequested() {
        if (guide.isOpen()) guide.close();
        else guide.open();
    }

    @Override
    public void onUpdateTapped() {
        startUpdate();
    }

    // ------------------------------------------------------------------ лобби

    private void cycleServer() {
        if (servers.isEmpty()) {
            xmb.showMessage("Список серверов пуст");
            return;
        }
        serverIndex = (serverIndex + 1) % servers.size();
        LanLobby.Server server = servers.get(serverIndex);
        serverPing = -1;
        xmb.showMessage("Сервер: " + server.name + " · " + server.note);
        new Thread(() -> {
            final int ping = LanLobby.ping(server.host, server.port, 1500);
            runOnUiThread(() -> {
                serverPing = ping;
                buildCategories();
            });
        }, "pocket-one-ping").start();
    }

    private void pingAllServers() {
        if (servers.isEmpty()) {
            xmb.showMessage("Список серверов пуст");
            return;
        }
        xmb.showMessage("Замеряю пинг бесплатных точек…");
        new Thread(() -> {
            StringBuilder best = new StringBuilder();
            int bestPing = Integer.MAX_VALUE;
            String bestName = "";
            for (LanLobby.Server server : servers) {
                int ping = LanLobby.ping(server.host, server.port, 1200);
                if (ping >= 0) {
                    best.append(server.name.split(" — ")[0]).append(": ").append(ping).append(" мс  ");
                    if (ping < bestPing) {
                        bestPing = ping;
                        bestName = server.name;
                    }
                }
            }
            final String text = best.length() == 0
                    ? "Ни одна точка не ответила — проверьте интернет"
                    : best.toString();
            final String winner = bestName;
            final int winnerPing = bestPing;
            runOnUiThread(() -> {
                if (winnerPing != Integer.MAX_VALUE) {
                    serverPing = winnerPing;
                    for (int i = 0; i < servers.size(); i++) {
                        if (servers.get(i).name.equals(winner)) serverIndex = i;
                    }
                }
                buildCategories();
                xmb.showMessage(text);
            });
        }, "pocket-one-ping-all").start();
    }

    private void discoverPeers() {
        xmb.showMessage("Ищу хостов в этой Wi-Fi…");
        new Thread(() -> {
            List<LanLobby.Peer> found = LanLobby.discover(2500);
            runOnUiThread(() -> {
                peers.clear();
                peers.addAll(found);
                buildCategories();
                xmb.showMessage(found.isEmpty()
                        ? "Никого не нашёл: включите хост на другом телефоне"
                        : "Нашёл: " + found.size() + " — выберите «Войти»");
            });
        }, "pocket-one-discover").start();
    }

    private void hostGame() {
        if (hostSocket != null) {
            xmb.showMessage("Вы уже хост — ждём друга");
            return;
        }
        xmb.showMessage("Открываю лобби…");
        new Thread(() -> {
            try {
                ServerSocket server = LanLobby.host(android.os.Build.MODEL);
                hostSocket = server;
                runOnUiThread(() -> xmb.showMessage("Ждём друга: он должен нажать «Найти друга в Wi-Fi»"));
                Socket client = server.accept();
                runOnUiThread(() -> {
                    closeHost();
                    openPong(client, false);
                });
            } catch (Exception e) {
                runOnUiThread(() -> xmb.showMessage("Не удалось открыть лобби: " + e.getMessage()));
                closeHost();
            }
        }, "pocket-one-host").start();
    }

    private void joinPeer(LanLobby.Peer peer) {
        xmb.showMessage("Подключаюсь к " + peer.name + "…");
        new Thread(() -> {
            try {
                Socket socket = LanLobby.join(peer.address);
                runOnUiThread(() -> openPong(socket, true));
            } catch (Exception e) {
                runOnUiThread(() -> xmb.showMessage("Не подключиться: " + e.getMessage()));
            }
        }, "pocket-one-join").start();
    }

    private void closeHost() {
        LanLobby.stopAnnouncer();
        if (hostSocket != null) {
            try {
                hostSocket.close();
            } catch (Exception ignored) {
            }
            hostSocket = null;
        }
    }

    private void openPong(Socket socket, boolean client) {
        if (pongView != null) return;
        PongView view = new PongView(this);
        pongView = view;
        view.setExitListener(() -> {
            root.removeView(view);
            pongView = null;
            closeHost();
            hideSearch();
        });
        if (socket == null) view.startLocal();
        else if (client) view.startClient(socket);
        else view.startHost(socket);
        root.addView(view, matchParent());
        view.requestFocus();
    }

    // ------------------------------------------------------------------ файлы игр

    private void pickFolder() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try {
            startActivityForResult(intent, REQ_TREE);
        } catch (Exception e) {
            xmb.showMessage("Выбор папки недоступен на этом устройстве");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_TREE && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri tree = data.getData();
            try {
                getContentResolver().takePersistableUriPermission(tree,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) {
                // не все прошивки дают persistable-доступ
            }
            prefs.edit().putString(KEY_TREE, tree.toString()).apply();
            xmb.showMessage("Папка добавлена, ищу образы…");
            rescan();
        }
    }

    private void rescan() {
        final Uri tree = treeUri();
        new Thread(() -> {
            final List<GameLibrary.Game> found = GameLibrary.scan(MainActivity.this, tree);
            runOnUiThread(() -> {
                games.clear();
                games.addAll(found);
                visibleGames.clear();
                visibleGames.addAll(Storage.withinBudget(found, Storage.BUDGET_BYTES));
                budgetUsed = Storage.gamesBytes(visibleGames);
                buildCategories();
                if (found.isEmpty()) {
                    xmb.showMessage("Игры не найдены — выберите папку в настройках");
                } else {
                    xmb.showMessage("Найдено " + found.size() + " игр · "
                            + visibleGames.size() + " в лимите 60 ГБ · занято "
                            + Storage.human(budgetUsed));
                }
            });
        }, "pocket-one-scan").start();
    }

    // ------------------------------------------------------------------ обновления

    private void maybeCheckUpdate(boolean manual) {
        if (!manual && !prefs.getBoolean(KEY_AUTO_UPDATE, true)) return;
        if (manual) xmb.showMessage("Проверяю GitHub Releases…");
        Updater.check((update, error) -> {
            if (error != null) {
                if (manual) xmb.showMessage("Не удалось проверить: " + error);
                return;
            }
            if (update == null) {
                if (manual) xmb.showMessage("У вас последняя версия " + BuildConfig.VERSION_NAME);
                return;
            }
            pendingUpdate = update;
            pendingVersion = update.version;
            xmb.setUpdateBanner(update.version);
            buildCategories();
            xmb.showMessage("Доступно обновление " + update.version);
            if (prefs.getBoolean(KEY_AUTO_UPDATE, true)) startUpdate();
        });
    }

    private void startUpdate() {
        if (pendingUpdate == null) {
            maybeCheckUpdate(true);
            return;
        }
        xmb.showMessage("Скачиваю " + pendingUpdate.version + "…");
        pendingDownloadId = Updater.download(this, pendingUpdate);
        if (pendingDownloadId < 0) {
            xmb.showMessage("DownloadManager недоступен");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(downloadReceiver, filter, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(downloadReceiver, filter);
        }
        if (xmb != null && xmb.getVisibility() == View.VISIBLE) maybeCheckUpdate(false);
    }

    @Override
    protected void onPause() {
        super.onPause();
        try {
            unregisterReceiver(downloadReceiver);
        } catch (IllegalArgumentException ignored) {
            // уже отписались
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        closeHost();
    }

    // ------------------------------------------------------------------ ввод

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (gameHost != null) {
                gameHost.requestExit();
                return true;
            }
            if (pongView != null) {
                pongView.requestExit();
                return true;
            }
            if (searchBar != null) {
                hideSearch();
                return true;
            }
            if (guide.isOpen()) {
                guide.close();
                return true;
            }
            if (!SCREEN_ROOT.equals(screen)) {
                goBack();
                return true;
            }
            finish();
            return true;
        }
        if (pongView != null) return true;
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_LEFT:
                if (!guide.isOpen()) xmb.moveHorizontal(-1);
                return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                if (!guide.isOpen()) xmb.moveHorizontal(1);
                return true;
            case KeyEvent.KEYCODE_DPAD_UP:
                if (!guide.isOpen()) xmb.moveVertical(-1);
                return true;
            case KeyEvent.KEYCODE_DPAD_DOWN:
                if (!guide.isOpen()) xmb.moveVertical(1);
                return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_BUTTON_A:
                if (!guide.isOpen()) xmb.activate();
                return true;
            case KeyEvent.KEYCODE_MENU:
            case KeyEvent.KEYCODE_BUTTON_START:
            case KeyEvent.KEYCODE_BUTTON_Y:
                onGuideRequested();
                return true;
            default:
                return super.onKeyDown(keyCode, event);
        }
    }

    private static String upper(String value) {
        return value == null ? "" : value.toUpperCase(Locale.getDefault());
    }
}
