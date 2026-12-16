package com.antiblock.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.VpnService;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.antiblock.app.logic.Catalog;
import com.antiblock.app.logic.InstanceLogic;
import com.antiblock.app.logic.OpenLogic;
import com.antiblock.app.logic.PlayerLogic;
import com.antiblock.app.logic.SubsLogic;
import com.antiblock.app.logic.VlessLogic;
import com.antiblock.app.logic.VpnLogic;
import com.antiblock.app.model.Service;
import com.antiblock.app.ui.AboutSection;
import com.antiblock.app.ui.DiagSection;
import com.antiblock.app.ui.HomeSection;
import com.antiblock.app.ui.LinkSection;
import com.antiblock.app.ui.MirrorsSection;
import com.antiblock.app.ui.OneTapSection;
import com.antiblock.app.ui.PlayerSection;
import com.antiblock.app.ui.QrView;
import com.antiblock.app.ui.Section;
import com.antiblock.app.ui.SettingsSection;
import com.antiblock.app.ui.SubsSection;
import com.antiblock.app.ui.ToolsSection;
import com.antiblock.app.ui.TunnelSection;
import com.antiblock.app.ui.Ui;
import com.antiblock.app.ui.WhiteListSection;
import com.antiblock.app.util.Qr;
import com.antiblock.app.vpn.AntiblockVpnService;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;

/**
 * «Антиблок» — нативное приложение. Никакого WebView: экраны собраны из
 * обычных View, сеть и выбор способа делает {@link Engine}, а адреса
 * открывает система (браузер или установленное приложение).
 *
 * Две вкладки: «Включить» (одна кнопка на всё) и «Разделы» (всё остальное).
 *
 * Для смоук-теста в CI: запуск с extra
 *   apkcheck=1        — прогнать самопроверку логики (журнал: «selfcheck ok»);
 *   apkcheck=onetap   — нажать кнопку «Включить всё» (журнал: «onetap done …»);
 *   apkcheck=log      — открыть окно журнала (журнал: «log window shown»);
 *   apkcheck=whitelist — проверить белый список и узлы VPN (журнал: «whitelist done …»);
 *   apkcheck=tunnel    — нажать «Включить обход» (журнал: «tunnel consent requested» / «tunnel started»);
 *   apkcheck=open     — открыть адрес из extra url;
 *   apkcheck=player   — открыть видео из extra id во встроенном плеере;
 *   section=<id>      — сразу показать раздел (журнал: «section shown <id>»).
 */
public class MainActivity extends Activity {

    private static final String TAG = "Antiblock";
    public static final String EXTRA_CHECK = "apkcheck";
    public static final String EXTRA_SECTION = "section";
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_TEXT = "text";
    public static final String EXTRA_ID = "id";
    private static final int MENU_UPDATES = 1;
    private static final int MENU_SHARE = 2;
    private static final int MENU_BROWSER = 3;
    private static final int MENU_ABOUT = 4;
    private static final int MENU_LOG = 5;
    /** Запрос согласия системы на VPN-туннель. */
    private static final int REQ_VPN = 4102;
    /** Запрос права показывать уведомление туннеля (Android 13+). */
    private static final int REQ_NOTIFY = 4103;

    private Engine engine;
    private UpdateManager updates;
    private LinearLayout content;
    /** Вкладка «Разделы»: список разделов. */
    private LinearLayout sectionsList;
    /** Вкладка «Разделы»: открытый раздел. */
    private LinearLayout sectionBox;
    private OneTapSection oneTap;
    private TunnelSection tunnel;
    private Button tabStart;
    private Button tabSections;
    private ScrollView scroll;
    private TextView statusStrip;
    private Button favButton;
    private final Map<String, Section> sections = new LinkedHashMap<String, Section>();
    private String tab = "";
    private String current = "";
    private boolean selfCheckRunning;
    private boolean dataLogged;
    /** Идёт проверка всех способов; ждущие её получат тот же ответ. */
    private boolean checking;
    private final List<Engine.Done<int[]>> checkWaiters = new ArrayList<Engine.Done<int[]>>();

    // ─── Жизненный цикл ────────────────────────────────────────────────────

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        engine = new Engine(this);
        updates = new UpdateManager(this);
        setContentView(buildUi());
        addSections();
        engine.setTimedListener(new OpenLogic.TimedListener() {
            @Override
            public void onTimed(List<OpenLogic.Timed> timed) {
                Section home = sections.get("vpn");
                if (home instanceof HomeSection) ((HomeSection) home).onTimed(timed);
            }
        });
        showTab("start");
        refreshStatus();
        Log.i(TAG, "ui ready sections=" + sections.size() + " tabs=2 secure=" + engine.store.isSecure());
        handleIntent(getIntent());
        engine.ensureData(new Engine.Done<Void>() {
            @Override
            public void on(Void value) {
                onData();
            }
        });
        updates.checkAuto();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (tunnel != null) AntiblockVpnService.addListener(tunnel);
    }

    @Override
    protected void onStop() {
        if (tunnel != null) AntiblockVpnService.removeListener(tunnel);
        super.onStop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        updates.onResume();
        refreshStatus();
        // VPN могли только что включить или выключить в клиенте — кэш не
        // годится, проверяем заново.
        engine.checkVpn(true, new Engine.Done<Engine.VpnState>() {
            @Override
            public void on(Engine.VpnState state) {
                Section home = sections.get("vpn");
                if (home instanceof HomeSection) ((HomeSection) home).showVpn(state);
                oneTap.onVpn(state);
                refreshStatus();
            }
        });
    }

    @Override
    protected void onPause() {
        updates.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        updates.release();
        engine.release();
        EventLog.cancelAll("приложение закрыто");
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if ("sections".equals(tab)) {
            // Открытый раздел → список разделов → вкладка «Включить» → выход.
            showTab(current.isEmpty() ? "start" : "sections");
            return;
        }
        super.onBackPressed();
    }

    // ─── Разметка ──────────────────────────────────────────────────────────

    private View buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Ui.BG);

        LinearLayout header = Ui.column(this);
        header.setPadding(Ui.dp(this, 14), Ui.dp(this, 12), Ui.dp(this, 14), Ui.dp(this, 6));

        LinearLayout top = Ui.row(this);
        TextView title = Ui.text(this, "Антиблок", Ui.INK, 22);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        top.addView(title, Ui.grow());
        top.addView(Ui.button(this, "📜", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openLog();
            }
        }));
        favButton = Ui.button(this, "⭐", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openFav();
            }
        });
        favButton.setVisibility(View.GONE);
        top.addView(favButton);
        Ui.add(header, top, 0);

        LinearLayout tabs = Ui.row(this);
        tabStart = Ui.button(this, "⚡ Включить", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showTab("start");
            }
        });
        tabSections = Ui.button(this, "🗂 Разделы", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showTab("sections");
            }
        });
        tabs.addView(tabStart, Ui.grow());
        LinearLayout.LayoutParams second = Ui.grow();
        second.leftMargin = Ui.dp(this, 8);
        tabs.addView(tabSections, second);
        Ui.add(header, tabs, 10);

        statusStrip = Ui.status(this, "Загружаю списки…");
        statusStrip.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showSection("diag");
            }
        });
        Ui.add(header, statusStrip, 8);
        root.addView(header);

        scroll = new ScrollView(this);
        content = Ui.column(this);
        content.setPadding(Ui.dp(this, 12), Ui.dp(this, 6), Ui.dp(this, 12), Ui.dp(this, 28));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        return root;
    }

    private void addSections() {
        tunnel = new TunnelSection(this);
        content.addView(tunnel.compactView(), new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        oneTap = new OneTapSection(this);
        content.addView(oneTap.view(), new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        sectionsList = Ui.column(this);
        Ui.add(sectionsList, Ui.hint(this, "Всё остальное — здесь. Выбери раздел:"), 4);
        sectionBox = Ui.column(this);
        sectionBox.setVisibility(View.GONE);
        Ui.add(sectionBox, Ui.wideButton(this, "← Все разделы", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showTab("sections");
            }
        }), 0);
        content.addView(sectionsList, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        content.addView(sectionBox, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        addSection(tunnel);
        addSection(new HomeSection(this));
        addSection(new LinkSection(this));
        addSection(new PlayerSection(this));
        addSection(new MirrorsSection(this));
        addSection(new SubsSection(this));
        addSection(new WhiteListSection(this));
        addSection(new DiagSection(this));
        addSection(new ToolsSection(this));
        addSection(new SettingsSection(this));
        addSection(new AboutSection(this));
    }

    private void addSection(final Section section) {
        sections.put(section.id(), section);
        sectionBox.addView(section.view(), new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        section.view().setVisibility(View.GONE);
        Ui.add(sectionsList, Ui.wideButton(this, section.title(), new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showSection(section.id());
            }
        }), 8);
    }

    /** Показать вкладку: «start» — одна кнопка, «sections» — список разделов. */
    public void showTab(String id) {
        boolean start = !"sections".equals(id);
        tab = start ? "start" : "sections";
        current = "";
        Ui.style(tabStart, start);
        Ui.style(tabSections, !start);
        oneTap.view().setVisibility(start ? View.VISIBLE : View.GONE);
        sectionsList.setVisibility(start ? View.GONE : View.VISIBLE);
        sectionBox.setVisibility(View.GONE);
        for (Section section : sections.values()) section.view().setVisibility(View.GONE);
        scroll.scrollTo(0, 0);
        Log.i(TAG, "tab shown " + tab);
        if (start) oneTap.onShow();
    }

    /** Показать раздел по имени — на вкладке «Разделы». */
    public void showSection(String id) {
        Section next = sections.get(id);
        if (next == null) return;
        if (!"sections".equals(tab)) showTab("sections");
        sectionsList.setVisibility(View.GONE);
        sectionBox.setVisibility(View.VISIBLE);
        for (String key : sections.keySet()) {
            sections.get(key).view().setVisibility(key.equals(id) ? View.VISIBLE : View.GONE);
        }
        if (!id.equals(current)) {
            current = id;
            scroll.scrollTo(0, 0);
            Log.i(TAG, "section shown " + id);
            EventLog.info("Экран", "открыт раздел: " + next.title());
        }
        next.onShow();
    }

    /** Пересобрать все разделы — после сброса настроек. */
    public void rebuildUi() {
        sections.clear();
        content.removeAllViews();
        tab = "";
        current = "";
        addSections();
        showTab("start");
        refreshStatus();
    }

    // ─── Данные и проверки ─────────────────────────────────────────────────

    private void onData() {
        refreshStatus();
        Section home = sections.get("vpn");
        if (home instanceof HomeSection) ((HomeSection) home).rebuildCards();
        if (!dataLogged) {
            dataLogged = true;
            InstanceLogic.Instances inst = engine.instances();
            Log.i(TAG, "data ready proxies=" + engine.autoProxies().size()
                    + " inv=" + (inst != null ? inst.inv.size() : 0)
                    + " piped=" + (inst != null ? inst.piped.size() : 0)
                    + " src=" + (inst != null ? inst.src : "none"));
        }
        if (engine.prefs.autoCheck) checkAll();
    }

    /** Проверить все способы всех сервисов. */
    public void checkAll() {
        checkAll(null);
    }

    /**
     * То же со своим ответом. Если проверка уже идёт — не запускаем вторую,
     * а дожидаемся первой: и автопроверка при запуске, и кнопка «Включить всё»
     * получают один и тот же результат.
     */
    public void checkAll(final Engine.Done<int[]> done) {
        if (done != null) checkWaiters.add(done);
        if (checking) return;
        checking = true;
        statusStrip.setText("Проверяю все способы…");
        engine.checkAll(new Engine.Done<int[]>() {
            @Override
            public void on(int[] count) {
                checking = false;
                refreshStatus();
                if (count != null) Log.i(TAG, "check all done ok=" + count[0] + " total=" + count[1]);
                List<Engine.Done<int[]>> waiters = new ArrayList<Engine.Done<int[]>>(checkWaiters);
                checkWaiters.clear();
                for (Engine.Done<int[]> waiter : waiters) waiter.on(count);
            }
        });
    }

    /** Строка статуса и кнопка любимого сервиса. */
    public void refreshStatus() {
        if (statusStrip == null) return;
        statusStrip.setText(engine.summary());
        statusStrip.setTextColor(engine.vpnWorks() ? Ui.OK : Ui.DIM);
        Service fav = engine.service(engine.prefs.fav);
        favButton.setVisibility(fav == null ? View.GONE : View.VISIBLE);
        if (fav != null) favButton.setText("⭐ " + fav.name);
    }

    private void openFav() {
        final Service fav = engine.service(engine.prefs.fav);
        if (fav == null) {
            refreshStatus();
            return;
        }
        toast("Открываю: " + fav.name);
        engine.openService(fav, null, new Engine.Done<OpenLogic.Outcome>() {
            @Override
            public void on(OpenLogic.Outcome outcome) {
                if (outcome == null || outcome.opened == null) toast("Ни один способ не ответил");
            }
        });
    }

    // ─── Встроенный VPN ────────────────────────────────────────────────────

    /**
     * Кнопка «Включить обход»: туннель уже работает — выключаем, иначе
     * спрашиваем у системы согласие (один раз) и запускаем.
     */
    public void toggleTunnel() {
        if (AntiblockVpnService.isRunning()) {
            stopTunnel();
            return;
        }
        Intent prepare = VpnService.prepare(this);
        if (prepare == null) {
            startTunnel();
            return;
        }
        Log.i(TAG, "tunnel consent requested");
        try {
            startActivityForResult(prepare, REQ_VPN);
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, "tunnel consent failed: " + e);
            toast("Система не дала запросить VPN");
        }
    }

    private void startTunnel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            try {
                requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, REQ_NOTIFY);
            } catch (RuntimeException e) {
                Log.w(TAG, "уведомления: " + e);
            }
        }
        Intent intent = new Intent(this, AntiblockVpnService.class)
                .setAction(AntiblockVpnService.ACTION_START);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent);
            else startService(intent);
            Log.i(TAG, "tunnel started");
            toast("Включаю обход…");
        } catch (RuntimeException e) {
            Log.w(TAG, "tunnel start failed: " + e);
            toast("Не удалось запустить VPN: " + e);
        }
    }

    public void stopTunnel() {
        try {
            startService(new Intent(this, AntiblockVpnService.class)
                    .setAction(AntiblockVpnService.ACTION_STOP));
            Log.i(TAG, "tunnel stopped");
        } catch (RuntimeException e) {
            Log.w(TAG, "tunnel stop failed: " + e);
        }
    }

    /** Попросить туннель сменить узел. */
    public void switchTunnelNode() {
        if (!AntiblockVpnService.isRunning()) return;
        try {
            startService(new Intent(this, AntiblockVpnService.class)
                    .setAction(AntiblockVpnService.ACTION_SWITCH));
            toast("Ищу другой узел…");
        } catch (RuntimeException e) {
            Log.w(TAG, "tunnel switch failed: " + e);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_VPN) return;
        if (resultCode == RESULT_OK) {
            Log.i(TAG, "tunnel consent granted");
            startTunnel();
        } else {
            Log.i(TAG, "tunnel consent denied");
            toast("Без разрешения VPN обход не включить");
        }
    }

    // ─── Действия для разделов ─────────────────────────────────────────────

    public Engine engine() {
        return engine;
    }

    public void toast(String text) {
        engine.toast(text);
    }

    /** Похоже ли сеть на «белый список»: контрольные адреса не отвечают. */
    public boolean restricted() {
        Engine.VpnState vpn = engine.lastVpn();
        return vpn != null && vpn.controlOk == 0;
    }

    /**
     * «VPN в один тап»: открыть установленный клиент, а если подписки в нём
     * ещё нет — сначала добавить её. Клиента нет — открыть страницу установки.
     */
    public void openVpn() {
        final VpnLogic.Client client = engine.vpnClient();
        if (client == null) {
            engine.openWeb(VpnLogic.CLIENTS.get(0).page);
            Log.i(TAG, "vpn: no client, opened page");
            return;
        }
        if (engine.subsKnown()) {
            deliverVpn(client, false);
            return;
        }
        toast("Проверяю, откуда скачать подписку…");
        engine.checkSubs(new Engine.Done<Engine.SubsState>() {
            @Override
            public void on(Engine.SubsState state) {
                deliverVpn(client, false);
            }
        });
    }

    /** Кнопка конкретного клиента: добавить подписку заново, а если его нет — открыть страницу установки. */
    public void openVpnClient(String id) {
        VpnLogic.Client client = VpnLogic.byId(id);
        if (client == null) return;
        if (!engine.installed(client)) {
            engine.openWeb(client.page);
            Log.i(TAG, "vpn: client " + id + " not installed, opened page");
            return;
        }
        deliverVpn(client, true);
    }

    private void deliverVpn(VpnLogic.Client client, boolean force) {
        engine.prefs.vpnClient = client.id;
        engine.prefs.save(engine.store);
        Engine.VpnState vpn = engine.lastVpn();
        String url = engine.vpnSubUrl(restricted(), vpn != null && vpn.relayOk);
        if (!force && !engine.firstImport(client, url)) {
            engine.launchClient(client);
            Log.i(TAG, "vpn: launched " + client.id);
            return;
        }
        if (engine.openUri(VpnLogic.subLink(client, url, SubsLogic.APP_NAME), true)) {
            Log.i(TAG, "vpn: subscription sent to " + client.id);
            toast("Открыл " + client.name + " — подтверди добавление подписки и включи VPN");
        } else {
            // Клиент не откликнулся на ссылку — в следующий раз попробуем снова.
            engine.forgetImport();
            copy("Подписка VPN", url);
            toast("Клиент не открылся — ссылка скопирована, добавь её в " + client.name + " вручную");
        }
    }

    /** Добавить один узел в установленный клиент (или скопировать, если клиент так не умеет). */
    public void openNode(VlessLogic.Node node) {
        if (node == null) return;
        VpnLogic.Client client = engine.vpnClient();
        String link = VpnLogic.nodeLink(client, node.raw, node.name);
        if (!link.isEmpty() && engine.openUri(link, true)) {
            Log.i(TAG, "vpn: node sent to " + client.id);
            toast("Открыл " + client.name + " — подтверди добавление узла");
            return;
        }
        copy("Узел VPN", node.raw);
        toast(client == null ? "VPN-клиент не установлен — узел скопирован"
                : "Узел скопирован — добавь его в " + client.name + " из буфера обмена");
    }

    /** Текст из буфера обмена; пустая строка — там ничего нет. */
    public String clipboardText() {
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip()) return "";
            ClipData clip = cm.getPrimaryClip();
            if (clip == null || clip.getItemCount() == 0) return "";
            CharSequence text = clip.getItemAt(0).coerceToText(this);
            return text == null ? "" : text.toString();
        } catch (Exception e) {
            return "";
        }
    }

    public void openPlayer(String videoId) {
        EventLog.launch("Плеер", "открыт плеер: " + videoId);
        Intent intent = new Intent(this, PlayerActivity.class);
        intent.putExtra(PlayerActivity.EXTRA_ID, videoId);
        startActivity(intent);
    }

    /** Отдельное окно журнала: ошибки, запуски и время, которое прошло. */
    public void openLog() {
        startActivity(new Intent(this, LogActivity.class));
    }

    public void checkUpdates() {
        updates.checkManual();
    }

    public void share() {
        engine.share();
    }

    public void openSite() {
        engine.openWeb(Catalog.SITE_ROOT + "antiblock/");
    }

    public void copy(String label, String text) {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm == null) {
            toast("Буфер обмена недоступен");
            return;
        }
        cm.setPrimaryClip(ClipData.newPlainText(label, text));
        toast("Скопировано в буфер");
    }

    /** Показать QR-код для адреса (подписки, зеркала). */
    public void showQr(String title, String url) {
        Qr.Matrix matrix = null;
        try {
            matrix = Qr.encode(url, Qr.MEDIUM);
        } catch (RuntimeException e) {
            try {
                matrix = Qr.encode(url, Qr.LOW);
            } catch (RuntimeException e2) {
                matrix = null;
            }
        }
        if (matrix == null) {
            toast("Ссылка слишком длинная для QR — скопируй её");
            return;
        }
        QrView view = new QrView(this);
        view.setMatrix(matrix);
        LinearLayout box = Ui.column(this);
        box.setPadding(Ui.dp(this, 16), Ui.dp(this, 16), Ui.dp(this, 16), Ui.dp(this, 8));
        box.setGravity(Gravity.CENTER);
        box.addView(view, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        TextView caption = Ui.text(this, url, Ui.DIM, 12);
        caption.setGravity(Gravity.CENTER);
        Ui.add(box, caption, 10);
        new AlertDialog.Builder(this)
                .setTitle(title)
                .setView(box)
                .setPositiveButton("Закрыть", null)
                .show();
    }

    /** Диалог подтверждения: yes выполнится, если нажать «Да». */
    public void confirm(String title, String message, final Runnable yes) {
        new AlertDialog.Builder(this)
                .setTitle(title)
                .setMessage(message)
                .setNegativeButton("Отмена", null)
                .setPositiveButton("Да", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int which) {
                        yes.run();
                    }
                })
                .show();
    }

    /**
     * Самопроверка чистой логики (LogicSelfCheck) — в фоне, чтобы экран не ждал.
     * Результат всегда пишется в журнал: «selfcheck ok» или «selfcheck failed».
     */
    public void runSelfCheck(final boolean silent, final Engine.Done<Boolean> done) {
        if (selfCheckRunning) {
            toast("Самопроверка уже идёт");
            return;
        }
        selfCheckRunning = true;
        engine.submit(new Callable<Boolean>() {
            @Override
            public Boolean call() {
                try {
                    LogicSelfCheck.run();
                    return Boolean.TRUE;
                } catch (Throwable t) {
                    Log.e(TAG, "selfcheck failed: " + t, t);
                    return Boolean.FALSE;
                } finally {
                    Engine.installSleeper();
                }
            }
        }, new Engine.Done<Boolean>() {
            @Override
            public void on(Boolean ok) {
                selfCheckRunning = false;
                boolean passed = Boolean.TRUE.equals(ok);
                Log.i(TAG, "selfcheck " + (passed ? "ok" : "failed"));
                EventLog.add(passed ? EventLog.INFO : EventLog.ERROR, "Самопроверка",
                        passed ? "логика в порядке" : "самопроверка не пройдена");
                if (!silent && done == null) {
                    toast(passed ? "Самопроверка пройдена" : "Самопроверка не пройдена — см. журнал");
                }
                if (done != null) done.on(ok);
            }
        });
    }

    // ─── Запуск извне ──────────────────────────────────────────────────────

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String check = intent.getStringExtra(EXTRA_CHECK);
        if ("1".equals(check)) {
            runSelfCheck(true, null);
        } else if ("onetap".equals(check)) {
            oneTap.start();
        } else if ("log".equals(check)) {
            openLog();
        } else if ("whitelist".equals(check)) {
            showSection("whitelist");
            Section list = sections.get("whitelist");
            if (list instanceof WhiteListSection) ((WhiteListSection) list).check();
        } else if ("tunnel".equals(check)) {
            showSection("tunnel");
            toggleTunnel();
        } else if ("open".equals(check)) {
            boolean ok = engine.openUri(intent.getStringExtra(EXTRA_URL), true);
            Log.i(TAG, "apkcheck open " + (ok ? "ok" : "failed"));
        } else if ("player".equals(check)) {
            String id = intent.getStringExtra(EXTRA_ID);
            if (id != null && PlayerLogic.isVideoId(id)) {
                openPlayer(id);
                Log.i(TAG, "apkcheck player started");
            }
        }
        String section = intent.getStringExtra(EXTRA_SECTION);
        if (section != null) showSection(section);
        String text = intent.getStringExtra(EXTRA_TEXT);
        if (text == null && Intent.ACTION_SEND.equals(intent.getAction())) {
            text = intent.getStringExtra(Intent.EXTRA_TEXT);
        }
        if (text != null && !text.trim().isEmpty()) {
            showSection("link");
            Section link = sections.get("link");
            if (link instanceof LinkSection) ((LinkSection) link).openText(text);
        }
    }

    // ─── Меню ──────────────────────────────────────────────────────────────

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(Menu.NONE, MENU_UPDATES, Menu.NONE, R.string.menu_check_updates);
        menu.add(Menu.NONE, MENU_SHARE, Menu.NONE, "Поделиться");
        menu.add(Menu.NONE, MENU_BROWSER, Menu.NONE, R.string.menu_open_in_browser);
        menu.add(Menu.NONE, MENU_ABOUT, Menu.NONE, R.string.menu_about);
        menu.add(Menu.NONE, MENU_LOG, Menu.NONE, "Журнал");
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        switch (item.getItemId()) {
            case MENU_UPDATES:
                checkUpdates();
                return true;
            case MENU_SHARE:
                share();
                return true;
            case MENU_BROWSER:
                openSite();
                return true;
            case MENU_ABOUT:
                showSection("about");
                return true;
            case MENU_LOG:
                openLog();
                return true;
            default:
                return super.onOptionsItemSelected(item);
        }
    }
}
