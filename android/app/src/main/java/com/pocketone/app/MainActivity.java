package com.pocketone.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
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
import com.pocketone.app.data.AppHider;
import com.pocketone.app.data.Apps;
import com.pocketone.app.data.GameLibrary;
import com.pocketone.app.data.GameArt;
import com.pocketone.app.data.GitHubGames;
import com.pocketone.app.data.Installed;
import com.pocketone.app.data.LanLobby;
import com.pocketone.app.data.RetroGames;
import com.pocketone.app.data.RomInstaller;
import com.pocketone.app.data.Storage;
import com.pocketone.app.ui.BootView;
import com.pocketone.app.ui.GameCardView;
import com.pocketone.app.ui.GuideView;
import com.pocketone.app.ui.Icons;
import com.pocketone.app.widget.GamesWidgetProvider;
import com.pocketone.app.ui.PongView;
import com.pocketone.app.ui.TanksView;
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
 * Раздел «Игры»: существующие игры с открытым кодом из GitHub Releases (одно нажатие —
 * загрузка APK, установка и запуск), каталоги-папки, эмуляторы, свои образы и лобби.
 * Ни WebView, ни браузера: APK качается и ставится самим приложением.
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
    private static final String SCREEN_DOWNLOADS = "downloads";
    private static final String SCREEN_DESKTOP = "desktop";
    private static final String SCREEN_RETRO = "retro";
    private static final String KEY_PENDING_PKG = "pending_pkg";
    private static final String KEY_PENDING_TITLE = "pending_title";
    private static final String KEY_PENDING_TIME = "pending_time";

    private SharedPreferences prefs;
    private FrameLayout root;
    private XmbView xmb;
    private GuideView guide;
    private BootView boot;
    private EditText searchBar;
    private PongView pongView;
    private TanksView tanksView;
    private GameCardView gameCard;
    private GitHubGames.Game cardGame;
    private String cardPkg;
    private File pendingApkFile;
    private long pendingRomId;
    private RetroGames.Rom pendingRom;
    private RetroGames.Rom cardRom;
    private File pendingUpdateFile;
    private String cardTitle;
    private static final java.util.Set<String> artRequested = new java.util.HashSet<>();

    private final List<GameLibrary.Game> games = new ArrayList<>();
    private final List<GameLibrary.Game> visibleGames = new ArrayList<>();
    private long budgetUsed;

    private Updater.Update pendingUpdate;
    private String pendingVersion;
    private long pendingDownloadId = -1;

    private String pendingEmuPkg;
    private String pendingEmuTitle;
    private String pendingEmuVersion;
    private long pendingEmuDownloadId = -1;

    private String catalogQuery = "";
    private String screen = SCREEN_ROOT;
    private String folderId;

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
                File apk = resolveDownloaded(id, pendingUpdateFile != null
                        ? pendingUpdateFile : Updater.apkFile(MainActivity.this, pendingVersion));
                if (apk != null && apk.exists()) {
                    xmb.showMessage("Устанавливаю… при конфликте удалите старую версию");
                    Updater.install(MainActivity.this, apk);
                } else {
                    xmb.showMessage("Обновление не скачалось — попробуйте ещё раз");
                }
                return;
            }
            if (id == pendingRomId && pendingRom != null) {
                File rom = resolveDownloaded(id, RomInstaller.lastFile);
                pendingRomId = 0;
                if (rom != null && rom.exists()) {
                    xmb.finishDownload(pendingRom.title, "ROM готов");
                    if (gameCard != null && cardRom == pendingRom) {
                        gameCard.setState(true, false);
                        gameCard.setStatus("ROM готов · «Открыть» запускает " + pendingRom.emulator);
                    }
                    if (Apps.isInstalled(MainActivity.this, "org.libsdl.app")) {
                        RomInstaller.open(MainActivity.this, rom, pendingRom);
                    } else {
                        xmb.showMessage("ROM скачан · поставьте SkyEmu в «Эмуляторах»");
                    }
                } else {
                    xmb.clearDownload();
                    xmb.showMessage("ROM не скачался — попробуйте ещё раз");
                }
                return;
            }
            if (id == pendingEmuDownloadId && pendingEmuPkg != null) {
                File apk = resolveDownloaded(id, pendingApkFile != null ? pendingApkFile
                        : EmulatorInstaller.apkFile(MainActivity.this, pendingEmuPkg, pendingEmuVersion));
                if (apk != null && apk.exists()) {
                    String title = pendingEmuTitle == null ? "приложение" : pendingEmuTitle;
                    xmb.setDownload(title, "устанавливаю", -1);
                    Installed.remember(MainActivity.this, pendingEmuPkg, title,
                            isEmulatorPackage(pendingEmuPkg));
                    xmb.showMessage("Устанавливаю " + title + " — после установки он будет в разделе «Скачанное»");
                    Updater.install(MainActivity.this, apk);
                } else {
                    xmb.clearDownload();
                    xmb.showMessage("APK не скачался — нажмите карточку ещё раз");
                }
                pendingEmuDownloadId = 0;
            }
        }
    };

    private final BroadcastReceiver installReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            Uri data = intent.getData();
            if (data == null) return;
            String added = data.getSchemeSpecificPart();
            if (added == null || added.isEmpty()) return;

            if (Intent.ACTION_PACKAGE_REMOVED.equals(intent.getAction())) {
                if (!intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) {
                    Apps.invalidateCache();
                    Installed.forget(MainActivity.this, added);
                    GamesWidgetProvider.refresh(MainActivity.this);
                    buildCategories();
                    xmb.showMessage("Удалено · список «Скачанное» обновлён");
                }
                return;
            }

            String pending = prefs.getString(KEY_PENDING_PKG, null);
            String pendingTitle = prefs.getString(KEY_PENDING_TITLE, "");

            if (pending == null) {
                // ставили что-то своё без ожидания — просто покажем сообщение
                String label = labelOf(added);
                if (label != null && !label.isEmpty()) {
                    Installed.remember(MainActivity.this, added, label, isEmulatorPackage(added));
                    buildCategories();
                }
                return;
            }

            boolean samePkg = pending.equals(added);
            String label = labelOf(added);
            boolean sameLabel = label != null && !label.isEmpty() && !pendingTitle.isEmpty()
                    && (normalize(label).contains(normalize(pendingTitle))
                    || normalize(pendingTitle).contains(normalize(label)));

            if (samePkg || sameLabel || Apps.findPackage(MainActivity.this, pending, pendingTitle) != null) {
                Installed.remember(MainActivity.this, added, label == null ? pendingTitle : label,
                        isEmulatorPackage(added));
                onInstalled(pending, pendingTitle.isEmpty() ? label : pendingTitle);
            }
        }
    };

    /**
     * Настоящий путь скачанного файла: DownloadManager мог сохранить его под другим
     * именем, поэтому спрашиваем у него, а предполагаемый путь — только запасной вариант.
     */
    private File resolveDownloaded(long id, File fallback) {
        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        if (manager != null) {
            try (Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(id))) {
                if (cursor != null && cursor.moveToFirst()) {
                    int index = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
                    if (index >= 0) {
                        String uri = cursor.getString(index);
                        if (uri != null && uri.startsWith("file://")) {
                            File file = new File(Uri.decode(uri.substring(7)));
                            if (file.exists()) return file;
                        }
                    }
                }
            } catch (Exception ignored) {
                // упадём на запасной путь
            }
        }
        return fallback;
    }

    private String labelOf(String pkg) {
        try {
            return String.valueOf(getPackageManager()
                    .getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)));
        } catch (Exception e) {
            return null;
        }
    }

    private static String normalize(String value) {
        if (value == null) return "";
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            char c = Character.toLowerCase(value.charAt(i));
            if (Character.isLetterOrDigit(c)) builder.append(c);
        }
        return builder.toString();
    }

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
        new Thread(() -> Apps.index(this), "pocket-one-apps").start();
        String wanted = getIntent() == null ? null
                : getIntent().getStringExtra(GamesWidgetProvider.EXTRA_SCREEN);
        if (wanted != null) screen = wanted;

        if (prefs.getBoolean(KEY_ANIMATION, true)) {
            boot = new BootView(this);
            root.addView(boot, matchParent());
            boot.start(this::onBootFinished);
        } else {
            onBootFinished();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getStringExtra(GamesWidgetProvider.EXTRA_SCREEN) != null) {
            screen = intent.getStringExtra(GamesWidgetProvider.EXTRA_SCREEN);
            if (xmb != null) {
                buildCategories();
                xmb.setCategoryIndex(0);
            }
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

    private boolean keepSelection;

    /** Пересобрать экран, не сбрасывая выбор пользователя. */
    private void applyCategories(java.util.List<XmbView.Category> data) {
        if (keepSelection) {
            keepSelection = false;
            xmb.setCategoriesKeepingPosition(data);
        } else {
            xmb.setCategories(data);
        }
    }

    private void buildCategories() {
        List<XmbView.Category> categories = new ArrayList<>();
        int green = Color.parseColor("#10B981");
        int blue = Color.parseColor("#2B7FFF");

        if (SCREEN_FOLDERS.equals(screen)) {
            XmbView.Category folderCat = new XmbView.Category("КАТАЛОГИ", Icons.CAT_CATALOG);
            folderCat.items.add(backItem());
            for (GitHubGames.Folder folder : GitHubGames.folders()) {
                folderCat.items.add(new XmbView.Item(folder.title,
                        folder.games.size() + " игр · " + folder.subtitle, blue,
                        "folder:" + folder.id, false, Icons.CAT_CATALOG, 1));
            }
            folderCat.summary = "каталог — это папка с играми, а не игра";
            categories.add(folderCat);
            applyCategories(categories);
            return;
        }

        if (SCREEN_FOLDER.equals(screen)) {
            GitHubGames.Folder folder = GitHubGames.folderById(folderId);
            XmbView.Category folderView = new XmbView.Category(
                    folder == null ? "КАТАЛОГ" : upper(folder.title), Icons.CAT_CATALOG);
            folderView.items.add(backItem());
            if (folder != null) {
                for (GitHubGames.Game game : folder.games) folderView.items.add(entryItem(game, green));
                folderView.summary = folder.games.size() + " игр · " + folder.subtitle;
            }
            categories.add(folderView);
            applyCategories(categories);
            return;
        }

        if (SCREEN_ALL.equals(screen)) {
            List<GitHubGames.Game> found = GitHubGames.search(catalogQuery);
            XmbView.Category allCat = new XmbView.Category("ИГРЫ С GITHUB", Icons.CAT_GAMES);
            allCat.items.add(backItem());
            allCat.items.add(new XmbView.Item("Поиск",
                    catalogQuery.isEmpty() ? "нажмите и введите название"
                            : "запрос: " + catalogQuery,
                    0, "search", false, Icons.CAT_CATALOG, 1));
            for (GitHubGames.Game game : found) allCat.items.add(entryItem(game, green));
            allCat.summary = found.size() + " из " + GitHubGames.ALL.size()
                    + " · APK ставится в одно нажатие";
            categories.add(allCat);
            applyCategories(categories);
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
            applyCategories(categories);
            return;
        }

        if (SCREEN_DOWNLOADS.equals(screen)) {
            syncInstalledLibrary();
            XmbView.Category doneCat = new XmbView.Category("СКАЧАННОЕ", Icons.CAT_GAMES);
            doneCat.items.add(backItem());
            doneCat.items.add(new XmbView.Item("Проверить телефон на игры",
                    "если игра установилась, но её тут нет — найдём и добавим", 0,
                    "rescan_installed", false, Icons.GAME, 1));
            int shown = 0;
            int missing = 0;
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (Installed.Item item : Installed.all(this)) {
                String key = normalize(item.title);
                if (!key.isEmpty() && !seen.add(key)) continue;
                boolean present = Apps.findPackage(this, item.pkg, item.title) != null;
                String kind = item.emulator ? "эмулятор" : "игра";
                boolean hidden = present && AppHider.isHidden(this, item.pkg);
                doneCat.items.add(new XmbView.Item(
                        present ? item.title : item.title + " (не найдено)",
                        present ? kind + " · установлено" + (hidden ? " · спрятано" : "") + " · Открыть"
                                : kind + " · не видно на телефоне · нажмите, чтобы скачать снова",
                        present ? green : 0xFFFFC857,
                        item, false, item.emulator ? Icons.CAT_EMULATORS : Icons.GAME,
                        present ? 1 : 2));
                if (present) shown++;
                else missing++;
            }
            for (GitHubGames.Game game : GitHubGames.ALL) {
                if (!Apps.isInstalled(this, game.pkg)) continue;
                boolean known = false;
                for (Installed.Item item : Installed.all(this)) {
                    if (item.pkg.equals(game.pkg)) known = true;
                }
                if (known) continue;
                if (!seen.add(normalize(game.title))) continue;
                boolean present = Apps.findPackage(this, game.pkg, game.title) != null;
                doneCat.items.add(new XmbView.Item(
                        present ? game.title : game.title + " (не найдено)",
                        present ? "игра · установлено · Открыть"
                                : "игра · не видно на телефоне · нажмите, чтобы скачать снова",
                        present ? green : 0xFFFFC857, game, false, Icons.GAME, present ? 1 : 2));
                if (present) shown++;
                else missing++;
            }
            if (shown == 0) {
                doneCat.items.add(new XmbView.Item("Пока пусто",
                        "нажмите карточку игры в каталоге — APK скачается и установится сам",
                        0, "go:" + SCREEN_ALL, false, Icons.GAME, 1));
            }
            doneCat.summary = shown == 0 && missing == 0
                    ? "здесь появятся игры, которые вы скачали"
                    : shown + " установлено · всё запускается отсюда"
                    + (missing > 0 ? " · " + missing + " не найдено" : "");
            categories.add(doneCat);
            applyCategories(categories);
            return;
        }

        if (SCREEN_RETRO.equals(screen)) {
            XmbView.Category retroCat = new XmbView.Category("СТАРЫЕ ПРИСТАВКИ", Icons.RETRO);
            retroCat.items.add(backItem());
            int ready = 0;
            for (RetroGames.Rom rom : RetroGames.ALL) {
                File file = RomInstaller.romFile(this, rom);
                boolean done = file != null && file.exists();
                if (done) ready++;
                retroCat.items.add(new XmbView.Item(rom.title,
                        rom.system + " · " + rom.emulator + " · " + rom.license + " · "
                                + (done ? "ROM скачан · Открыть" : "скачать ROM в один тап"),
                        done ? green : 0, rom, false, Icons.RETRO, done ? 1 : 2));
            }
            retroCat.summary = RetroGames.ALL.size() + " открытых сборок · готово " + ready
                    + " · GBA и GB в SkyEmu";
            categories.add(retroCat);
            applyCategories(categories);
            return;
        }

        if (SCREEN_DESKTOP.equals(screen)) {
            XmbView.Category deskCat = new XmbView.Category("РАБОЧИЙ СТОЛ", Icons.CAT_UPDATES);
            deskCat.items.add(backItem());
            deskCat.items.add(new XmbView.Item(
                    usingHomeMode() ? "Pocket One — домашний экран: включено"
                            : "Убрать иконки игр с рабочего стола",
                    usingHomeMode()
                            ? "иконок игр на столе нет: всё только здесь · Открыть настройки"
                            : "одно нажатие: Pocket One станет домашним экраном без иконок",
                    0xFFFFC857, "be_home", false, Icons.CAT_UPDATES, 1));
            deskCat.items.add(new XmbView.Item("Как это работает",
                    "почему Android не даёт прятать чужие иконки — и что делаем мы", 0,
                    "desktop_help", false, Icons.CAT_UPDATES, 1));
            deskCat.items.add(new XmbView.Item(
                    AppHider.isDeviceOwner(this)
                            ? (AppHider.isEnabled(this) ? "Иконки игр спрятаны — включено"
                            : "Спрятать иконки игр (владелец устройства)")
                            : "Спрятать иконки игр совсем",
                    AppHider.isDeviceOwner(this)
                            ? (AppHider.isEnabled(this)
                            ? "нажмите, чтобы вернуть иконки на рабочий стол"
                            : "иконки пропадут из лаунчера · игры запускаются только здесь")
                            : "Android не даёт прятать чужие иконки — включаем режим владельца по ADB",
                    AppHider.isDeviceOwner(this) ? 0xFF7CFFB2 : 0xFFFFC857,
                    "hide_icons", false, Icons.CAT_UPDATES, 1));
            deskCat.items.add(new XmbView.Item("Папка игр на столе (виджет)",
                    "Pocket One сам создаёт папку: только ваши игры, тап — запуск", 0,
                    "pin_widget", false, Icons.CAT_UPDATES, 1));
            deskCat.items.add(new XmbView.Item("Ярлык «Скачанное» на стол",
                    "один значок, который открывает список игр", 0, "pin_shortcut",
                    false, Icons.CAT_UPDATES, 1));
            deskCat.items.add(new XmbView.Item("Вернуть обычный рабочий стол",
                    "открыть системный выбор домашнего экрана", 0, "home_settings",
                    false, Icons.CAT_UPDATES, 1));
            deskCat.summary = "игры не появляются на столе — они внутри Pocket One";
            categories.add(deskCat);
            applyCategories(categories);
            return;
        }

        if (SCREEN_EMULATORS.equals(screen)) {
            XmbView.Category emuCat = new XmbView.Category("ЭМУЛЯТОРЫ", Icons.CAT_EMULATORS);
            emuCat.items.add(backItem());
            for (Catalog.Emulator emulator : Catalog.EMULATORS) {
                boolean installed = Apps.isInstalled(this, emulator.pkg);
                String action = installed ? "установлен · Открыть"
                        : "Скачать APK с GitHub — одно нажатие";
                emuCat.items.add(new XmbView.Item(
                        emulator.name,
                        emulator.system + " · " + action,
                        installed ? green : blue,
                        emulator, false, Icons.forEmulator(emulator.pkg), installed ? 1 : 2));
            }
            emuCat.summary = installedCount() + " из " + Catalog.EMULATORS.length + " установлено";
            categories.add(emuCat);
            applyCategories(categories);
            return;
        }

        if (SCREEN_LOBBY.equals(screen)) {
            XmbView.Category lobbyCat = new XmbView.Category("ЛОББИ", Icons.CAT_LOBBY);
            lobbyCat.items.add(backItem());
            lobbyCat.items.add(new XmbView.Item("Как это работает",
                    "зачем серверы, что такое пинг и где он ниже в России", 0,
                    "servers_help", false, Icons.CAT_LOBBY, 1));
            String serverName = servers.isEmpty()
                    ? "нет списка" : servers.get(serverIndex % servers.size()).name;
            lobbyCat.items.add(new XmbView.Item("Сервер: " + serverName,
                    servers.isEmpty() ? "список серверов пуст"
                            : servers.get(serverIndex % servers.size()).note
                            + (serverPing >= 0 ? " · пинг " + serverPing + " мс" : " · тап — замерить"),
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
            lobbyCat.items.add(new XmbView.Item("Танчики на двоих (встроенные)",
                    "мини-игра внутри приложения · два игрока на одном телефоне", 0,
                    "tanks2", false, Icons.CAT_LOBBY, 1));
            lobbyCat.items.add(new XmbView.Item("Танчики против ИИ (встроенные)",
                    "волны врагов, кирпичи и орёл-база", 0, "tanks1", false, Icons.CAT_LOBBY, 1));
            for (LanLobby.Peer peer : peers) {
                lobbyCat.items.add(new XmbView.Item("Войти: " + peer.name,
                        peer.address + " · " + LanLobby.GAME_PORT, green, peer,
                        false, Icons.CAT_LOBBY, 1));
            }
            lobbyCat.summary = (serverPing >= 0 ? "пинг " + serverPing + " мс" : "пинг не измерен")
                    + " · друзей в сети: " + peers.size();
            categories.add(lobbyCat);
            applyCategories(categories);
            return;
        }

        XmbView.Category gamesCat = new XmbView.Category("ИГРЫ", Icons.CAT_GAMES);
        gamesCat.items.add(new XmbView.Item("Поиск",
                catalogQuery.isEmpty() ? "найдите игру по названию, жанру или режиму"
                        : "запрос: " + catalogQuery, 0, "search", false, Icons.CAT_CATALOG, 1));
        gamesCat.items.add(new XmbView.Item("Со старых приставок (" + RetroGames.ALL.size() + ")",
                "GBA и GB: открытые homebrew-сборки, ROM качается в один тап", green,
                "go:" + SCREEN_RETRO, false, Icons.RETRO, 1));
        gamesCat.items.add(new XmbView.Item("Скачанное (" + Installed.count(this) + ")",
                "всё, что уже установлено — открыть в один тап, без поиска иконок", green,
                "go:" + SCREEN_DOWNLOADS, false, Icons.GAME, 1));
        gamesCat.items.add(new XmbView.Item("Рабочий стол",
                usingHomeMode() ? "иконок игр нет — Pocket One домашний экран"
                        : "скрыть иконки игр с рабочего стола", 0,
                "go:" + SCREEN_DESKTOP, false, Icons.CAT_UPDATES, 1));
        gamesCat.items.add(new XmbView.Item("Игры с GitHub (" + GitHubGames.ALL.size() + ")",
                "существующие игры с открытым кодом · APK одним нажатием · всё для телефона", green,
                "go:" + SCREEN_ALL, false, Icons.GAME, 1));
        gamesCat.items.add(new XmbView.Item("Каталоги (" + GitHubGames.folders().size() + ")",
                "папки по режимам и жанрам — внутри лежат игры", blue,
                "go:" + SCREEN_FOLDERS, false, Icons.CAT_CATALOG, 1));
        gamesCat.items.add(new XmbView.Item("Эмуляторы (" + Catalog.EMULATORS.length + ")",
                installedCount() + " установлено · нажатие — загрузка и установка", 0,
                "go:" + SCREEN_EMULATORS, false, Icons.CAT_EMULATORS, 1));
        gamesCat.items.add(new XmbView.Item("Мои образы",
                visibleGames.size() + " файлов · запуск в эмуляторе", 0, "go:" + SCREEN_MINE,
                false, Icons.RETRO, 1));
        gamesCat.items.add(new XmbView.Item("Лобби",
                "играть с другом по Wi-Fi · пинг и объяснение серверов", 0,
                "go:" + SCREEN_LOBBY, false, Icons.CAT_LOBBY, 1));
        gamesCat.summary = GitHubGames.ALL.size() + " игр для телефона · каталоги · эмуляторы · лобби";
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
                "Pocket One " + BuildConfig.VERSION_NAME + " · " + GitHubGames.ALL.size()
                        + " игр с GitHub · без WebView", 0, "about",
                false, Icons.CAT_SETTINGS, 1));
        settingsCat.summary = Storage.human(Storage.freeBytes()) + " свободно на устройстве";
        categories.add(settingsCat);

        applyCategories(categories);
    }

    private XmbView.Item backItem() {
        return new XmbView.Item("◀ Назад", "вернуться в раздел «Игры»", 0, "back",
                false, Icons.CAT_GAMES, 1);
    }

    private XmbView.Item entryItem(GitHubGames.Game game, int accent) {
        boolean installed = Apps.findPackage(this, game.pkg, game.title) != null;
        String status = installed ? "Открыть" : "Скачать APK";
        String subtitle = game.cardSubtitle() + " · " + GitHubGames.modeName(game.mode)
                + " · " + status;
        XmbView.Item item = new XmbView.Item(game.title, subtitle, accent, game, false,
                Icons.GAME, installed ? 1 : 2);
        attachArt(item, game);
        return item;
    }

    /** Подтягивает настоящую аватарку: иконку установленной игры или картинку проекта. */
    private void attachArt(final XmbView.Item item, final GitHubGames.Game game) {
        Bitmap cached = GameArt.cached(this, "repo-" + game.pkg);
        if (cached != null) {
            item.art = cached;
            return;
        }
        String real = Apps.findPackage(this, game.pkg, game.title);
        if (real != null) {
            Bitmap icon = GameArt.installedIcon(this, real, game.title);
            if (icon != null) {
                item.art = icon;
                return;
            }
        }
        if (artRequested.size() > 12 || artRequested.contains(game.pkg)) return;
        artRequested.add(game.pkg);
        GameArt.load(this, "repo-" + game.pkg, GameArt.avatarUrl(game.repo), 192, bitmap -> {
            item.art = bitmap;
            if (xmb != null) xmb.refresh();
        });
    }

    private int installedCount() {
        int count = 0;
        for (Catalog.Emulator emulator : Catalog.EMULATORS) {
            if (Apps.isInstalled(this, emulator.pkg)) count++;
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

    private void buildGuideEntries() {
        List<GuideView.Entry> entries = new ArrayList<>();
        entries.add(new GuideView.Entry("Игры", "▶", () -> openScreen(SCREEN_ALL)));
        entries.add(new GuideView.Entry("Скачанное", "▤", () -> openScreen(SCREEN_DOWNLOADS)));
        entries.add(new GuideView.Entry("Рабочий стол", "▣", () -> openScreen(SCREEN_DESKTOP)));
        entries.add(new GuideView.Entry("Каталоги", "▦", () -> openScreen(SCREEN_FOLDERS)));
        entries.add(new GuideView.Entry("Лобби", "◎", () -> openScreen(SCREEN_LOBBY)));
        entries.add(new GuideView.Entry("Танчики на двоих", "▚", () -> openTanks(2)));
        entries.add(new GuideView.Entry("Старые приставки", "▩", () -> openScreen(SCREEN_RETRO)));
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
        if (item.tag instanceof GitHubGames.Game) {
            openGameCard((GitHubGames.Game) item.tag);
            return;
        }
        if (item.tag instanceof RetroGames.Rom) {
            openRomCard((RetroGames.Rom) item.tag);
            return;
        }

        if (item.tag instanceof Installed.Item) {
            Installed.Item done = (Installed.Item) item.tag;
            if (!Apps.launch(this, done.pkg, done.title)) {
                xmb.showMessage("Не открывается — видимо, приложение удалили");
                buildCategories();
            }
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
            case "servers_help":
                showServersHelp();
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
            case "tanks1":
                openTanks(1);
                break;
            case "tanks2":
                openTanks(2);
                break;
            case "be_home":
                becomeHome();
                break;
            case "rescan_installed": {
                syncInstalledLibrary();
                int found = Installed.count(this);
                xmb.showMessage(found == 0
                        ? "Игр не нашли — скачайте что-нибудь из каталога"
                        : "Нашли и добавили: " + found);
                keepSelection = true;
                buildCategories();
                break;
            }
            case "hide_icons":
                toggleHiddenIcons();
                break;
            case "pin_widget":
                pinGamesWidget();
                break;
            case "pin_shortcut":
                pinDownloadsShortcut();
                break;
            case "home_settings":
                startActivity(new Intent(Settings.ACTION_HOME_SETTINGS));
                break;
            case "desktop_help":
                xmb.showMessage("Android запрещает прятать чужие иконки. "
                        + "Зато Pocket One может сам быть домашним экраном — тогда игр на столе нет");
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
                        + GitHubGames.ALL.size() + " игр с GitHub · APK качается в одно нажатие");
                break;
            default:
                break;
        }
    }

    private void openGameCard(GitHubGames.Game game) {
        cardRom = null;
        openDetail(game.pkg, game.title, game.description(),
                game.genre + " · " + GitHubGames.modeName(game.mode) + " · " + game.players
                        + " чел. · " + game.license + " · " + game.repo,
                game);
    }

    /**
     * Подробная карточка: описание, аватарка и все действия, включая удаление.
     * Удаление живёт только здесь — в списках его нет.
     */
    private void openDetail(String pkg, String title, String body, String meta,
                            GitHubGames.Game download) {
        if (gameCard != null) {
            // вместо «ничего не произошло» закрываем прошлую карточку и открываем новую
            GameCardView stale = gameCard;
            gameCard = null;
            root.removeView(stale);
        }
        cardGame = download;
        cardPkg = pkg;
        cardTitle = title;

        final GameCardView card = new GameCardView(this);
        gameCard = card;
        final boolean installed = Apps.findPackage(this, pkg, title) != null;
        card.setContent(title, body, meta);
        card.setState(installed, false);
        card.setStatus(installed
                ? (AppHider.isHidden(this, pkg)
                ? "спрятано с рабочего стола · «Открыть» запускает, «Удалить» убирает"
                : "установлено · «Открыть» запускает игру, «Удалить» убирает с телефона")
                : "нажмите «Скачать APK» — без браузера и страниц");
        card.setActions(new GameCardView.Actions() {
            @Override
            public void onPrimary() {
                if (cardRom != null) {
                    File rom = RomInstaller.romFile(MainActivity.this, cardRom);
                    if (rom != null && rom.exists()) {
                        if (!Apps.isInstalled(MainActivity.this, "org.libsdl.app")) {
                            xmb.showMessage("Сначала SkyEmu: «Эмуляторы» → SkyEmu");
                            return;
                        }
                        if (!RomInstaller.open(MainActivity.this, rom, cardRom)) {
                            xmb.showMessage("Не получилось открыть эмулятор");
                        }
                        return;
                    }
                    startRomDownload(cardRom);
                    return;
                }
                boolean present = Apps.findPackage(MainActivity.this, cardPkg, cardTitle) != null;
                if (present) {
                    if (AppHider.launch(MainActivity.this, cardPkg, cardTitle)) {
                        Installed.remember(MainActivity.this, cardPkg, cardTitle, false);
                        xmb.showMessage("Открываю " + cardTitle);
                        return;
                    }
                    card.setStatus("система не даёт запустить — попробуйте удалить и поставить заново");
                    xmb.showMessage(cardTitle + ": запуск не удался, игра стоит на телефоне");
                    return;
                }
                if (cardGame != null) {
                    startGameDownload(cardGame);
                } else {
                    xmb.showMessage("Игра не установлена — найдите её в каталоге");
                }
            }

            @Override
            public void onRemove() {
                if (cardRom != null) {
                    File rom = RomInstaller.romFile(MainActivity.this, cardRom);
                    if (rom != null && rom.exists()) rom.delete();
                    closeGameCard();
                    xmb.showMessage(cardTitle + ": ROM удалён");
                    return;
                }
                String real = Apps.findPackage(MainActivity.this, cardPkg, cardTitle);
                if (real == null) {
                    Installed.forget(MainActivity.this, cardPkg);
                    GamesWidgetProvider.refresh(MainActivity.this);
                    closeGameCard();
                    xmb.showMessage(cardTitle + " убрана из списка");
                    return;
                }
                if (!AppHider.uninstall(MainActivity.this, real)) {
                    xmb.showMessage("Удаление недоступно на этом устройстве");
                    return;
                }
                Installed.forget(MainActivity.this, real);
                GamesWidgetProvider.refresh(MainActivity.this);
                xmb.showMessage("Подтвердите удаление " + cardTitle);
            }

            @Override
            public void onClose() {
                closeGameCard();
            }
        });

        Bitmap icon = GameArt.installedIcon(this, pkg, title);
        if (icon != null) card.setAvatar(icon);
        if (download != null) {
            GameArt.load(this, "repo-" + pkg, GameArt.avatarUrl(download.repo), 256, bitmap -> {
                if (gameCard == card) card.setAvatar(bitmap);
            });
        }

        root.addView(card, matchParent());
        card.bringToFront();
        card.requestFocus();
    }

    private void openRomCard(RetroGames.Rom rom) {
        cardRom = rom;
        openDetail("org.libsdl.app", rom.title, rom.description, rom.meta(), null);
        File file = RomInstaller.romFile(this, rom);
        boolean done = file != null && file.exists();
        if (gameCard != null) {
            gameCard.setState(done, false);
            gameCard.setStatus(done
                    ? "ROM на телефоне · «Открыть» запускает " + rom.emulator
                    : "«Скачать APK» скачает ROM · нужен " + rom.emulator);
        }
    }

    private void startRomDownload(final RetroGames.Rom rom) {
        if (pendingRomId > 0) {
            xmb.showMessage("Дождитесь окончания загрузки");
            return;
        }
        if (gameCard != null) gameCard.setStatus("ищу ROM в релизах GitHub…");
        RomInstaller.resolve(rom, (url, version, size, error) -> {
            if (url == null) {
                xmb.showMessage("Не вышло: " + (error == null ? "нет файла" : error));
                if (gameCard != null) gameCard.setStatus("ROM не найден — попробуйте позже");
                return;
            }
            pendingRom = rom;
            pendingRomId = RomInstaller.download(this, rom, url);
            if (pendingRomId <= 0) {
                pendingRomId = 0;
                xmb.showMessage("DownloadManager недоступен");
                return;
            }
            String megabytes = size > 0 ? " · " + Math.max(1, size / (1024 * 1024)) + " МБ" : "";
            xmb.setDownload(rom.title, "качаю ROM" + megabytes, -1);
            if (!Apps.isInstalled(this, "org.libsdl.app")) {
                xmb.showMessage("Не забудьте SkyEmu: «Эмуляторы» → SkyEmu");
            }
        });
    }

    private void closeGameCard() {
        if (gameCard == null) return;
        GameCardView card = gameCard;
        gameCard = null;
        cardGame = null;
        cardPkg = null;
        cardTitle = null;
        card.setVisibility(View.GONE);
        root.removeView(card);
        if (xmb != null) {
            xmb.setVisibility(View.VISIBLE);
            xmb.requestFocus();
        }
        keepSelection = true;
        buildCategories();
    }

    private void startGameDownload(final GitHubGames.Game game) {
        if (pendingEmuDownloadId > 0) {
            xmb.showMessage("Дождитесь окончания текущей загрузки");
            return;
        }
        if (gameCard != null && game.pkg.equals(cardPkg)) {
            gameCard.setStatus("ищу APK на GitHub…");
        }
        EmulatorInstaller.resolve(game.repo, game.assetHint, game.pkg, (url, version, error) -> {
            boolean mine = gameCard != null && game.pkg.equals(cardPkg);
            if (error != null || url == null) {
                xmb.showMessage("Не вышло: " + (error == null ? "в релизе нет APK" : error));
                if (mine) gameCard.setStatus("APK не найден — попробуйте позже");
                return;
            }
            if (mine) gameCard.setStatus("скачиваю APK…");
            pendingEmuTitle = game.title;
            savePending(game.pkg, game.title);
            startApkDownload(game.pkg, game.title, url, version);
            pollInstall(game.pkg, game.title);
        });
    }

    // ---- ожидание установки: система может не прислать событие, если процесс убили ----

    private void savePending(String pkg, String title) {
        prefs.edit()
                .putString(KEY_PENDING_PKG, pkg)
                .putString(KEY_PENDING_TITLE, title)
                .putLong(KEY_PENDING_TIME, System.currentTimeMillis())
                .apply();
    }

    private void clearPending() {
        prefs.edit()
                .remove(KEY_PENDING_PKG)
                .remove(KEY_PENDING_TITLE)
                .remove(KEY_PENDING_TIME)
                .apply();
    }

    private void pollInstall(final String pkg, final String title) {
        new Thread(() -> {
            for (int i = 0; i < 150; i++) {
                try {
                    Thread.sleep(2000);
                } catch (InterruptedException e) {
                    return;
                }
                if (Apps.findPackage(MainActivity.this, pkg, title) != null) {
                    runOnUiThread(() -> onInstalled(pkg, title));
                    return;
                }
            }
        }, "pocket-one-install").start();
    }

    /**
     * Сверяет память с телефоном: если игра стоит, но приложение об этом не знает
     * (установили до обновления, событие не пришло), она всё равно попадёт в «Скачанное».
     */
    /** Pocket One уже выбран домашним экраном? */
    private boolean usingHomeMode() {
        try {
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            android.content.pm.ResolveInfo info =
                    getPackageManager().resolveActivity(home, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
            return info != null && info.activityInfo != null
                    && getPackageName().equals(info.activityInfo.packageName);
        } catch (Exception e) {
            return false;
        }
    }

    /** Спрятать/показать иконки игр (нужен режим владельца устройства). */
    private void toggleHiddenIcons() {
        if (!AppHider.isDeviceOwner(this)) {
            xmb.showMessage("Включите режим владельца: adb shell dpm set-device-owner "
                    + getPackageName() + "/.data.PocketAdmin");
            xmb.showMessage("Потом эта кнопка спрячет иконки всех игр");
            return;
        }
        if (AppHider.isEnabled(this)) {
            int shown = AppHider.showAll(this);
            xmb.showMessage("Иконки вернулись на рабочий стол: " + shown);
            keepSelection = true;
            buildCategories();
            return;
        }
        int hidden = AppHider.hideAll(this);
        xmb.showMessage(hidden > 0
                ? "Спрятано игр: " + hidden + " — на столе их больше нет"
                : "Пока нечего прятать: сначала скачайте игры");
        keepSelection = true;
        buildCategories();
    }

    /** Открывает системный выбор домашнего экрана: выбираем Pocket One. */
    private void becomeHome() {
        if (usingHomeMode()) {
            startActivity(new Intent(Settings.ACTION_HOME_SETTINGS));
            return;
        }
        try {
            Intent selector = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_HOME);
            startActivity(selector);
            xmb.showMessage("Выберите Pocket One — иконок игр на столе не будет");
        } catch (Exception e) {
            try {
                startActivity(new Intent(Settings.ACTION_HOME_SETTINGS));
            } catch (Exception ignored) {
                xmb.showMessage("Настройки не открылись — см. Настройки → Приложения → Дом");
            }
        }
    }

    /** Ставит на рабочий стол виджет-папку «Мои игры». */
    private void pinGamesWidget() {
        if (Build.VERSION.SDK_INT < 26) {
            xmb.showMessage("Долгое нажатие на рабочем столе → Виджеты → Pocket One");
            return;
        }
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(this);
            if (manager == null || !manager.isRequestPinAppWidgetSupported()) {
                xmb.showMessage("Долгое нажатие на рабочем столе → Виджеты → Pocket One");
                return;
            }
            manager.requestPinAppWidget(
                    new ComponentName(this, GamesWidgetProvider.class), null, null);
            GamesWidgetProvider.refresh(this);
            xmb.showMessage("Подтвердите — папка «Мои игры» появится на столе");
        } catch (Exception e) {
            xmb.showMessage("Не вышло — добавьте виджет вручную: Виджеты → Pocket One");
        }
    }

    /** Ярлык, который сразу открывает «Скачанное». */
    private void pinDownloadsShortcut() {
        if (Build.VERSION.SDK_INT < 26) {
            xmb.showMessage("Ярлыки поддерживаются с Android 8");
            return;
        }
        try {
            ShortcutManager manager = getSystemService(ShortcutManager.class);
            if (manager == null || !manager.isRequestPinShortcutSupported()) {
                xmb.showMessage("Лаунчер не умеет ярлыки — используйте виджет");
                return;
            }
            ShortcutInfo shortcut = new ShortcutInfo.Builder(this, "downloads")
                    .setShortLabel("Скачанное")
                    .setLongLabel("Pocket One — мои игры")
                    .setIcon(android.graphics.drawable.Icon.createWithResource(this, R.mipmap.ic_launcher))
                    .setIntent(new Intent(this, MainActivity.class)
                            .setAction(Intent.ACTION_VIEW)
                            .putExtra(GamesWidgetProvider.EXTRA_SCREEN, SCREEN_DOWNLOADS))
                    .build();
            manager.requestPinShortcut(shortcut, null);
            xmb.showMessage("Подтвердите ярлык на рабочем столе");
        } catch (Exception e) {
            xmb.showMessage("Лаунчер не умеет ярлыки — используйте виджет");
        }
    }

    private void syncInstalledLibrary() {
        Apps.invalidateCache();
        java.util.Map<String, String> installed = Apps.index(this);
        if (installed.isEmpty()) return;
        for (GitHubGames.Game game : GitHubGames.ALL) {
            String key = normalize(game.title);
            String pkg = installed.get(key);
            if (pkg == null) {
                for (java.util.Map.Entry<String, String> entry : installed.entrySet()) {
                    if (entry.getKey().contains(key) || key.contains(entry.getKey())) {
                        pkg = entry.getValue();
                        break;
                    }
                }
            }
            if (pkg != null) Installed.remember(this, pkg, game.title, false);
        }
        GamesWidgetProvider.refresh(this);
        for (Catalog.Emulator emulator : Catalog.EMULATORS) {
            if (Apps.isInstalled(this, emulator.pkg)) {
                Installed.remember(this, emulator.pkg, emulator.name, true);
            }
        }
    }

    private void checkPendingInstall() {
        final String pkg = prefs.getString(KEY_PENDING_PKG, null);
        if (pkg == null) return;
        final String title = prefs.getString(KEY_PENDING_TITLE, "приложение");
        long when = prefs.getLong(KEY_PENDING_TIME, 0);
        if (System.currentTimeMillis() - when > 30L * 60L * 1000L) {
            clearPending();
            return;
        }
        if (Apps.findPackage(this, pkg, title) != null) {
            onInstalled(pkg, title);
        }
    }

    private void onInstalled(final String guess, final String title) {
        GamesWidgetProvider.refresh(this);
        final String real = Apps.findPackage(this, guess, title);
        final String pkg = real == null ? guess : real;
        Apps.invalidateCache();
        Installed.remember(this, pkg, title, isEmulatorPackage(pkg));
        if (AppHider.isEnabled(this) && AppHider.isDeviceOwner(this)) {
            AppHider.setHidden(this, pkg, true);
        }
        clearPending();
        keepSelection = true;
        buildCategories();
        Bitmap installedIcon = GameArt.installedIcon(this, pkg, title);
        final boolean sameCard = gameCard != null && cardPkg != null
                && (cardPkg.equals(pkg) || cardPkg.equals(guess));
        if (sameCard) {
            gameCard.setState(true, false);
            gameCard.setStatus("установлено · открываю…");
            if (installedIcon != null) gameCard.setAvatar(installedIcon);
        }
        xmb.finishDownload(title, "установлено");
        xmb.showMessage(title + " установлено — открываю");
        xmb.postDelayed(() -> {
            boolean opened = Apps.launch(MainActivity.this, pkg, title);
            if (opened && sameCard) closeGameCard();
            else if (!opened) xmb.showMessage("Откройте игру в разделе «Скачанное»");
        }, 900);
    }

    private void startApkDownload(String pkg, String title, String url, String version) {
        pendingEmuPkg = pkg;
        pendingEmuTitle = title;
        pendingEmuVersion = version;
        xmb.setDownload(title, "качаю APK", -1);
        if (gameCard != null && pkg != null && pkg.equals(cardPkg)) {
            gameCard.setStatus("скачиваю APK…");
        }
        pendingEmuDownloadId = EmulatorInstaller.download(this, pkg, title, url, version);
        if (pendingEmuDownloadId > 0) pendingApkFile = EmulatorInstaller.lastFile;
        if (pendingEmuDownloadId < 0) {
            pendingEmuDownloadId = 0;
            xmb.clearDownload();
            xmb.showMessage("DownloadManager недоступен");
        } else {
            xmb.showMessage("Качаю " + title + "… установка начнётся сама");
            watchDownload(pendingEmuDownloadId, title, pkg);
        }
    }

    /** Плашка загрузки: опрашиваем DownloadManager и показываем проценты. */
    private int progressGeneration;

    private void watchDownload(final long downloadId, final String title, final String pkg) {
        final int generation = ++progressGeneration;
        new Thread(() -> {
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (manager == null) return;
            int lastPercent = -2;
            while (true) {
                try {
                    Thread.sleep(700);
                } catch (InterruptedException e) {
                    return;
                }
                if (generation != progressGeneration) return;
                long done = -1;
                long total = -1;
                int status = -1;
                try (Cursor cursor = manager.query(
                        new DownloadManager.Query().setFilterById(downloadId))) {
                    if (cursor == null || !cursor.moveToFirst()) return;
                    int doneIndex = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
                    int totalIndex = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
                    int statusIndex = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                    if (doneIndex >= 0) done = cursor.getLong(doneIndex);
                    if (totalIndex >= 0) total = cursor.getLong(totalIndex);
                    if (statusIndex >= 0) status = cursor.getInt(statusIndex);
                } catch (Exception e) {
                    return;
                }

                final int percent = total > 0 ? (int) Math.max(0, Math.min(100, done * 100 / total)) : -1;
                final int state = status;

                if (state == DownloadManager.STATUS_FAILED) {
                    runOnUiThread(() -> {
                        xmb.clearDownload();
                        xmb.showMessage("Загрузка не удалась — нажмите карточку ещё раз");
                        if (gameCard != null && pkg != null && pkg.equals(cardPkg)) {
                            gameCard.setStatus("загрузка не удалась");
                        }
                    });
                    return;
                }
                if (state == DownloadManager.STATUS_SUCCESSFUL) {
                    runOnUiThread(() -> {
                        xmb.setDownload(title, "устанавливаю", -1);
                        if (gameCard != null && pkg != null && pkg.equals(cardPkg)) {
                            gameCard.setStatus("устанавливаю…");
                        }
                    });
                    return;
                }
                if (percent != lastPercent) {
                    lastPercent = percent;
                    runOnUiThread(() -> {
                        xmb.setDownload(title, "качаю APK", percent);
                        if (gameCard != null && pkg != null && pkg.equals(cardPkg)) {
                            gameCard.setStatus(percent >= 0
                                    ? "скачиваю " + percent + "%"
                                    : "скачиваю APK…");
                        }
                    });
                }
            }
        }, "pocket-one-progress").start();
    }

    private boolean isEmulatorPackage(String pkg) {
        for (Catalog.Emulator emulator : Catalog.EMULATORS) {
            if (emulator.pkg.equals(pkg)) return true;
        }
        return false;
    }

    private void openEmulator(String pkg) {
        if (Apps.launch(this, pkg, Catalog.emulatorName(pkg))) {
            Installed.remember(this, pkg, Catalog.emulatorName(pkg), true);
            return;
        }
        if (pendingEmuDownloadId > 0) {
            xmb.showMessage("Дождитесь окончания текущей загрузки");
            return;
        }
        xmb.showMessage("Ищу APK " + Catalog.emulatorName(pkg) + " на GitHub…");
        EmulatorInstaller.resolveApk(pkg, (url, version, error) -> {
            if (error != null || url == null) {
                xmb.showMessage("Не вышло: " + (error == null ? "нет APK" : error));
                return;
            }
            startApkDownload(pkg, Catalog.emulatorName(pkg), url, version);
        });
    }

    private void showServersHelp() {
        String text = "Как устроена сеть в Pocket One\n\n"
                + "1. Игра идёт напрямую между телефонами по Wi-Fi (TCP, порт "
                + LanLobby.GAME_PORT + "). Сервер для самой игры не нужен: чем ближе "
                + "друг, тем ниже пинг. В одной комнате это 0–5 мс — лучший результат, "
                + "который возможен в России.\n\n"
                + "2. Список серверов нужен для двух вещей: найти друга в сети "
                + "и честно замерить качество канала. Это бесплатные публичные точки — "
                + "Яндекс 77.88.8.8 (российская, обычно самая быстрая), Cloudflare 1.1.1.1 "
                + "и Google 8.8.8.8 (резерв). Кнопка «Замерить пинг всех» показывает "
                + "миллисекунды до каждой: меньше 50 мс — отлично, 50–120 — играбельно, "
                + "больше 150 — будут рывки.\n\n"
                + "3. Чтобы играть через интернет (друг в другом городе), нужен свой relay: "
                + "на ПК или VPS запустите node tools/p2p-server/server.mjs и впишите его "
                + "адрес в assets/servers.json. Это единственный бесплатный способ без "
                + "платных подписок.\n\n"
                + "4. Пинг в игре — это время сигнала туда и обратно. Он зависит от "
                + "Wi-Fi, мобильной сети и расстояния, а не от количества игр. "
                + "Проводной интернет на ПК-хосте обычно даёт пинг ниже.";
        new AlertDialog.Builder(this)
                .setTitle("Серверы и пинг — простыми словами")
                .setMessage(text)
                .setPositiveButton("Понятно", null)
                .show();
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
        searchBar.setHint("Поиск игры: shattered, гонки, шахматы, 1 на 1…");
        searchBar.setTextColor(Color.parseColor("#F2ECDF"));
        searchBar.setHintTextColor(Color.parseColor("#6F6A5F"));
        searchBar.setTextSize(18);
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
        searchBar.setCompoundDrawablesWithIntrinsicBounds(0, 0,
                android.R.drawable.ic_menu_close_clear_cancel, 0);
        searchBar.setOnTouchListener((view, event) -> {
            if (event.getAction() == android.view.MotionEvent.ACTION_UP) {
                android.graphics.drawable.Drawable end = searchBar.getCompoundDrawables()[2];
                if (end != null && event.getX() >= searchBar.getRight() - searchBar.getLeft()
                        - end.getBounds().width() - 40) {
                    searchBar.setText("");
                    screen = SCREEN_ALL;
                    buildCategories();
                    return true;
                }
            }
            return false;
        });
        root.addView(searchBar);
        searchBar.requestFocus();
        searchBar.post(() -> {
            android.view.inputmethod.InputMethodManager keyboard =
                    (android.view.inputmethod.InputMethodManager)
                            getSystemService(INPUT_METHOD_SERVICE);
            if (keyboard != null) keyboard.showSoftInput(searchBar, 0);
        });
    }

    private void hideSearch() {
        if (searchBar == null) return;
        android.view.inputmethod.InputMethodManager ime =
                (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (ime != null) ime.hideSoftInputFromWindow(searchBar.getWindowToken(), 0);
        searchBar.clearFocus();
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

    private void openTanks(int players) {
        if (tanksView != null) return;
        TanksView view = new TanksView(this);
        tanksView = view;
        view.setListener(this::closeTanks);
        root.addView(view, matchParent());
        view.requestFocus();
        view.start(players);
    }

    private void closeTanks() {
        if (tanksView == null) return;
        TanksView view = tanksView;
        tanksView = null;
        view.stop();
        root.removeView(view);
        keepSelection = true;
        buildCategories();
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
        if (pendingDownloadId > 0) pendingUpdateFile = Updater.lastFile;
        if (pendingDownloadId < 0) {
            xmb.showMessage("DownloadManager недоступен");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        IntentFilter installs = new IntentFilter(Intent.ACTION_PACKAGE_ADDED);
        installs.addAction(Intent.ACTION_PACKAGE_REMOVED);
        installs.addDataScheme("package");
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(downloadReceiver, filter, Context.RECEIVER_EXPORTED);
            registerReceiver(installReceiver, installs, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(downloadReceiver, filter);
            registerReceiver(installReceiver, installs);
        }
        Apps.invalidateCache();
        syncInstalledLibrary();
        buildCategories();
        checkPendingInstall();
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
        try {
            unregisterReceiver(installReceiver);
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
        if (tanksView != null) {
            return tanksView.onKeyDown(keyCode, event);
        }
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (gameCard != null) {
                closeGameCard();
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
            if (usingHomeMode()) {
                xmb.showMessage("Pocket One — домашний экран · MENU открывает гайд");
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

    @Override
    public boolean onKeyUp(int keyCode, KeyEvent event) {
        if (tanksView != null) return tanksView.onKeyUp(keyCode, event);
        return super.onKeyUp(keyCode, event);
    }

    private static String upper(String value) {
        return value == null ? "" : value.toUpperCase(Locale.getDefault());
    }
}
