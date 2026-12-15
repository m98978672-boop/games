package com.pocketone.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.Toast;

import com.pocketone.app.data.Catalog;
import com.pocketone.app.data.GameLibrary;
import com.pocketone.app.data.Storage;
import com.pocketone.app.ui.BootView;
import com.pocketone.app.ui.GuideView;
import com.pocketone.app.ui.Icons;
import com.pocketone.app.ui.XmbView;
import com.pocketone.app.update.Updater;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Единственный экран приложения: загрузочная анимация → гибридное меню (XMB + Guide).
 * Без WebView, без внешнего UI-фреймворка — только View и Canvas.
 */
public class MainActivity extends Activity implements XmbView.Callback {

    private static final int REQ_TREE = 1001;
    private static final String PREFS = "pocket-one";
    private static final String KEY_AUTO_UPDATE = "auto_update";
    private static final String KEY_TREE = "tree_uri";
    private static final String KEY_ANIMATION = "boot_animation";

    private SharedPreferences prefs;
    private FrameLayout root;
    private XmbView xmb;
    private GuideView guide;
    private BootView boot;

    private final List<GameLibrary.Game> games = new ArrayList<>();
    private final List<GameLibrary.Game> visibleGames = new ArrayList<>();
    private long budgetUsed;
    private Updater.Update pendingUpdate;
    private String pendingVersion;
    private long pendingDownloadId = -1;
    private boolean updateCheckOnStart;

    private final BroadcastReceiver downloadReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
            if (id != pendingDownloadId || pendingVersion == null) return;
            File apk = Updater.apkFile(MainActivity.this, pendingVersion);
            if (apk.exists()) {
                xmb.showMessage("Устанавливаю… если Android пишет о конфликте — удалите старую версию");
                Updater.install(MainActivity.this, apk);
            } else {
                xmb.showMessage("Файл обновления не найден");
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

        boolean animate = prefs.getBoolean(KEY_ANIMATION, true);
        if (animate) {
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
        int green = android.graphics.Color.parseColor("#10B981");
        int blue = android.graphics.Color.parseColor("#2B7FFF");

        XmbView.Category gamesCat = new XmbView.Category("ИГРЫ", Icons.CAT_GAMES);
        for (GameLibrary.Game game : visibleGames) {
            gamesCat.items.add(new XmbView.Item(game.title, game.subtitle(), 0, game,
                    false, Icons.forExtension(game.ext), 1));
        }
        gamesCat.summary = Storage.summary(visibleGames.size(), games.size(), budgetUsed);
        categories.add(gamesCat);

        XmbView.Category emuCat = new XmbView.Category("ЭМУЛЯТОРЫ", Icons.CAT_EMULATORS);
        for (Catalog.Emulator emulator : Catalog.EMULATORS) {
            boolean installed = isInstalled(emulator.pkg);
            emuCat.items.add(new XmbView.Item(
                    emulator.name,
                    emulator.system + " · " + (installed ? "установлен · Открыть" : "нет · Скачать"),
                    installed ? green : blue,
                    emulator, false, Icons.forEmulator(emulator.pkg), installed ? 1 : 2));
        }
        int installedCount = 0;
        for (Catalog.Emulator emulator : Catalog.EMULATORS) {
            if (isInstalled(emulator.pkg)) installedCount++;
        }
        emuCat.summary = installedCount + " из " + Catalog.EMULATORS.length + " установлено";
        categories.add(emuCat);

        XmbView.Category updatesCat = new XmbView.Category("ОБНОВЛЕНИЯ", Icons.CAT_UPDATES);
        updatesCat.items.add(new XmbView.Item("Проверить обновление",
                "GitHub Releases · сейчас " + AppVersion.name(), 0, "check_update",
                false, Icons.CAT_UPDATES, 2));
        updatesCat.items.add(new XmbView.Item("Автообновление",
                prefs.getBoolean(KEY_AUTO_UPDATE, true) ? "включено · проверка при запуске" : "выключено",
                0, "toggle_auto", prefs.getBoolean(KEY_AUTO_UPDATE, true), Icons.CAT_UPDATES, 1));
        if (pendingUpdate != null) {
            updatesCat.items.add(new XmbView.Item("Установить " + pendingUpdate.version,
                    "скачать APK и обновить приложение", 0, "install_update",
                    false, Icons.CAT_UPDATES, 2));
        }
        updatesCat.summary = "версия " + AppVersion.name();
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
                "Pocket One " + AppVersion.name() + " · без WebView", 0, "about",
                false, Icons.CAT_SETTINGS, 1));
        settingsCat.summary = Storage.human(Storage.freeBytes()) + " свободно на устройстве";
        categories.add(settingsCat);

        xmb.setCategories(categories);
    }

    private Uri treeUri() {
        String raw = prefs.getString(KEY_TREE, null);
        return raw == null ? null : Uri.parse(raw);
    }

    private static final class AppVersion {
        static String name() {
            return BuildConfig.VERSION_NAME;
        }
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
        entries.add(new GuideView.Entry("Игры", "▶", () -> selectCategory(0)));
        entries.add(new GuideView.Entry("Эмуляторы", "◎", () -> selectCategory(1)));
        entries.add(new GuideView.Entry("Обновления", "↓", () -> selectCategory(2)));
        entries.add(new GuideView.Entry("Настройки", "⚙", () -> selectCategory(3)));
        entries.add(new GuideView.Entry("Проверить обновление", "⟳", () -> maybeCheckUpdate(true)));
        entries.add(new GuideView.Entry("Репозиторий", "↗", this::openRepo));
        entries.add(new GuideView.Entry("Скан файлов", "⌕", this::rescan));
        entries.add(new GuideView.Entry("Выход", "⏻", this::finish));
        guide.setEntries(entries);
    }

    private void selectCategory(int index) {
        xmb.setCategoryIndex(index);
    }

    private void openRepo() {
        Intent intent = new Intent(Intent.ACTION_VIEW,
                Uri.parse("https://github.com/" + Updater.OWNER + "/" + Updater.REPO));
        try {
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "Браузер не найден", Toast.LENGTH_SHORT).show();
        }
    }

    // ------------------------------------------------------------------ действия

    @Override
    public void onItemActivated(XmbView.Category category, XmbView.Item item) {
        if (item.tag instanceof GameLibrary.Game) {
            GameLibrary.launch(this, (GameLibrary.Game) item.tag);
            return;
        }
        if (item.tag instanceof Catalog.Emulator) {
            Catalog.Emulator emulator = (Catalog.Emulator) item.tag;
            Intent intent = getPackageManager().getLaunchIntentForPackage(emulator.pkg);
            if (intent != null) {
                startActivity(intent);
            } else {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW,
                            Uri.parse("market://details?id=" + emulator.pkg)));
                } catch (Exception e) {
                    startActivity(new Intent(Intent.ACTION_VIEW,
                            Uri.parse("https://play.google.com/store/apps/details?id=" + emulator.pkg)));
                }
            }
            return;
        }
        String action = String.valueOf(item.tag);
        switch (action) {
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
                xmb.showMessage("Игры: " + Storage.locationLabel(treeUri())
                        + " · свободно " + Storage.human(Storage.freeBytes()));
                break;
            case "budget_info":
                xmb.showMessage("Лимит 60 ГБ · занято " + Storage.human(budgetUsed)
                        + " · игр " + visibleGames.size() + " из " + games.size());
                break;
            case "about":
                xmb.showMessage("Pocket One " + AppVersion.name() + " · XMB × GUIDE · 0% WebView");
                break;
            default:
                break;
        }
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
                // некоторые прошивки не дают persistable-доступ — работаем на сессию
            }
            prefs.edit().putString(KEY_TREE, tree.toString()).apply();
            xmb.showMessage("Папка добавлена, ищу образы…");
            rescan();
        }
    }

    private void rescan() {
        final Uri tree = prefs.getString(KEY_TREE, null) == null
                ? null : Uri.parse(prefs.getString(KEY_TREE, null));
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
                if (manual) xmb.showMessage("У вас последняя версия " + AppVersion.name());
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
        if (appsReady()) maybeCheckUpdate(false);
    }

    private boolean appsReady() {
        return xmb != null && xmb.getVisibility() == View.VISIBLE;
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

    // ------------------------------------------------------------------ ввод

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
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
            case KeyEvent.KEYCODE_BACK:
                if (guide.isOpen()) {
                    guide.close();
                } else {
                    finish();
                }
                return true;
            default:
                return super.onKeyDown(keyCode, event);
        }
    }
}
