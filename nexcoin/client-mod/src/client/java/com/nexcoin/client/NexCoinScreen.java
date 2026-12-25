package com.nexcoin.client;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

import java.util.concurrent.CompletableFuture;

// NexCoin — экран меню (Fabric 1.21.1, официальные Mojang-маппинги)
// Вкладки: Отправить / Задания / Майнинг / Обмен / Кошелёк
// Все действия обрабатываются Ядром; сюда приходит только подпись.
public class NexCoinScreen extends Screen {
    private static final int W = 520, H = 300;
    private static final String[] TABS = {"Отправить", "Задания", "Майнинг", "Обмен", "Кошелёк"};

    private final NexCoinApi api;
    private final Minecraft client;
    private final String deviceId;
    private final int currentTab;

    private volatile JsonObject lastWallet = null;
    private volatile JsonObject lastBounties = null;
    private volatile JsonObject lastServers = null;
    private volatile JsonObject lastPrice = null;
    private volatile JsonObject lastMining = null;
    private volatile String status = "Загрузка…";
    private volatile boolean loading = false;

    // Асинхронные запросы (опрашиваются в render())
    private CompletableFuture<JsonObject> serversFuture = null;
    private CompletableFuture<JsonObject> bountiesFuture = null;
    private CompletableFuture<JsonObject> walletFuture = null;
    private CompletableFuture<JsonObject> priceFuture = null;
    private CompletableFuture<JsonObject> miningFuture = null;
    private CompletableFuture<JsonObject> transferFuture = null;

    public NexCoinScreen(NexCoinApi api) {
        this(api, 0);
    }

    private NexCoinScreen(NexCoinApi api, int currentTab) {
        super(Component.literal("NexCoin — крипта"));
        this.api = api;
        this.currentTab = currentTab;
        this.client = Minecraft.getInstance();
        this.deviceId = NexCoinClient.deviceIdFor(this.client);
    }

    @Override
    protected void init() {
        super.init();
        startRefresh();

        int x = (this.width - W) / 2;
        int y = (this.height - H) / 2;

        // Вкладки — верхняя панель
        int tx = x + 10;
        for (int i = 0; i < TABS.length; i++) {
            final int tab = i;
            Button b = Button.builder(Component.literal(TABS[i]), btn -> {
                if (tab != this.currentTab) this.minecraft.setScreen(new NexCoinScreen(this.api, tab));
            }).bounds(tx, y + 8, 94, 22).build();
            this.addRenderableWidget(b);
            tx += 98;
        }

        // Кнопки контента по вкладке
        int contentY = y + 40;
        if (this.currentTab == 1) {
            // Задания: переход по баунти + обновить
            Button jump = Button.builder(Component.literal("➡️ Перейти на сервер из задания"), btn -> jumpToFirstBounty())
                .bounds(x + 10, contentY, W - 20, 24).build();
            this.addRenderableWidget(jump);
            this.addRenderableWidget(Button.builder(Component.literal("🔄 Обновить"), btn -> this.startRefresh())
                .bounds(x + 10, contentY + 32, W - 20, 20).build());
        } else if (this.currentTab == 2) {
            this.addRenderableWidget(Button.builder(Component.literal("⛏️ Клик!"), btn -> this.handleMine())
                .bounds(x + 10, contentY, W - 20, 34).build());
            this.addRenderableWidget(Button.builder(Component.literal("🔄 Обновить"), btn -> this.startRefresh())
                .bounds(x + 10, contentY + 44, W - 20, 20).build());
        } else {
            // Отправить / Обмен / Кошелёк
            this.addRenderableWidget(Button.builder(Component.literal("🔄 Обновить"), btn -> this.startRefresh())
                .bounds(x + 10, contentY, W - 20, 24).build());
        }
    }

    // Запуск асинхронной перезагрузки (не блокирует игровой поток)
    private void startRefresh() {
        if (bountiesFuture != null || walletFuture != null || priceFuture != null || serversFuture != null) return;
        this.loading = true;
        this.status = "Загрузка…";
        this.serversFuture = this.api.listServersAsync();
        this.bountiesFuture = this.api.listBountiesAsync("");
        this.walletFuture = this.api.walletAsync(this.deviceId);
        this.priceFuture = this.api.getAsync("/api/price");
    }

    // Опрос асинхронных результатов — вызывается из render()
    private void pollAsyncResults() {
        if (serversFuture != null && serversFuture.isDone()) { this.lastServers = serversFuture.join(); serversFuture = null; }
        if (bountiesFuture != null && bountiesFuture.isDone()) { this.lastBounties = bountiesFuture.join(); bountiesFuture = null; }
        if (priceFuture != null && priceFuture.isDone()) { this.lastPrice = priceFuture.join(); priceFuture = null; }
        if (walletFuture != null && walletFuture.isDone()) { this.lastWallet = walletFuture.join(); walletFuture = null; }

        if (miningFuture != null && miningFuture.isDone()) {
            JsonObject r = miningFuture.join();
            miningFuture = null;
            if (r != null) {
                this.lastMining = r;
                if (r.has("balance") && !r.get("balance").isJsonNull()) {
                    this.walletFuture = this.api.walletAsync(this.deviceId); // обновить баланс после тика майнинга
                } else {
                    this.status = "";
                }
            } else {
                this.loading = false;
                this.status = "Ошибка майнинга (Ядро недоступно)";
            }
        }

        if (transferFuture != null && transferFuture.isDone()) {
            JsonObject r = transferFuture.join();
            transferFuture = null;
            if (r != null && r.get("token") != null && r.get("token").isJsonPrimitive() && !r.get("token").isJsonNull()) {
                String token = r.get("token").getAsString();
                if (this.client.player != null) {
                    this.client.player.displayClientMessage(Component.literal("/nexcoin join " + token), false);
                }
                this.status = "Следуй чат-команде";
            } else {
                this.status = "Не удалось получить токен перехода";
            }
        }

        boolean anyPending = serversFuture != null || bountiesFuture != null || walletFuture != null
            || priceFuture != null || miningFuture != null || transferFuture != null;
        if (loading && !anyPending) {
            loading = false;
            if (status == null || status.isEmpty() || status.startsWith("Загрузка") || status.startsWith("Клик") || status.startsWith("Перехват")) {
                this.status = "";
            }
        }
    }

    @Override
    public void render(GuiGraphics context, int mouseX, int mouseY, float delta) {
        super.render(context, mouseX, mouseY, delta);
        this.pollAsyncResults();

        int x = (this.width - W) / 2;
        int y = (this.height - H) / 2;

        // фон
        context.fill(x, y, x + W, y + H, 0xF01E1E1E);
        context.fill(x, y, x + W, y + 34, 0xFF1E1E28);

        // заголовок + цена
        String priceLine = "NXC";
        if (this.lastPrice != null && this.lastPrice.has("price") && !this.lastPrice.get("price").isJsonNull()) {
            priceLine = "1 NXC = " + this.lastPrice.get("price").toString();
        }
        context.drawString(this.font, "⛏️  NexCoin", x + 10, y + 12, 0xFFFFD700, false);
        context.drawString(this.font, priceLine, x + W - 150, y + 12, 0xFFAAAAAA, false);

        // контент по вкладке
        int contentY = y + 40;
        switch (this.currentTab) {
            case 0: this.drawSend(context, x, contentY); break;
            case 1: this.drawBounties(context, x, contentY); break;
            case 2: this.drawMining(context, x, contentY); break;
            case 3: this.drawExchange(context, x, contentY); break;
            case 4: this.drawWallet(context, x, contentY); break;
        }

        // статус
        String statusLine = (this.status == null || this.status.isEmpty())
            ? (this.loading ? "Загрузка…" : "Готов")
            : this.status;
        context.drawString(this.font, statusLine, x + 10, y + H - 14, 0xFF888888, false);
    }

    private void drawSend(GuiGraphics context, int x, int y) {
        context.drawString(this.font, "Отправка монет другому игроку — через API Ядра.", x + 20, y + 8, 0xFFFFFFFF, false);
        context.drawString(this.font, "→ /api/wallets  (баланс кошелька)", x + 20, y + 26, 0xFFAAAAAA, false);
        context.drawString(this.font, "→ /api/order    (bid / ask — покупка/продажа)", x + 20, y + 40, 0xFFAAAAAA, false);
        context.drawString(this.font, "Трансфер монеты → Ядро (net transfer с капчей и эскроу).", x + 20, y + 62, 0xFF888888, false);
    }

    private void drawBounties(GuiGraphics context, int x, int y) {
        context.drawString(this.font, "Баунти (задания за монеты):", x + 20, y + 4, 0xFFFFFFFF, false);
        if (this.lastBounties == null) {
            context.drawString(this.font, "  загрузка…", x + 20, y + 24, 0xFFAAAAAA, false);
            return;
        }
        JsonArray bounties = this.lastBounties.has("bounties") ? this.lastBounties.get("bounties").getAsJsonArray() : new JsonArray();
        if (bounties.size() == 0) {
            context.drawString(this.font, "  баунти нет", x + 20, y + 24, 0xFFAAAAAA, false);
            return;
        }
        int yy = y + 22;
        int max = Math.min(bounties.size(), 6);
        for (int i = 0; i < max; i++) {
            JsonObject b = bounties.get(i).getAsJsonObject();
            String title = b.has("title") ? b.get("title").getAsString() : "?";
            int reward = b.has("reward") ? b.get("reward").getAsInt() : 0;
            int prog = b.has("progress") ? b.get("progress").getAsInt() : 0;
            int req = b.has("required") ? b.get("required").getAsInt() : 1;
            String stat = b.has("status") ? b.get("status").getAsString() : "?";
            String srv = b.has("target_server_id") ? b.get("target_server_id").getAsString() : "ANY";
            context.drawString(this.font, "  " + title + " — " + reward + " NXC", x + 20, yy, 0xFFFFD700, false);
            context.drawString(this.font, "    " + prog + "/" + req + " • " + stat + " • " + srv, x + 20, yy + 12, 0xFFAAAAAA, false);
            yy += 30;
        }
        if (bounties.size() > max) {
            context.drawString(this.font, "  + " + (bounties.size() - max) + " ещё…", x + 20, yy, 0xFF888888, false);
        }
    }

    private void drawMining(GuiGraphics context, int x, int y) {
        context.drawString(this.font, "Майнинг — кликер (10 осколков = 1 NXC):", x + 20, y + 4, 0xFFFFFFFF, false);
        context.drawString(this.font, "  лимит 6 кликов/сек • 10 осколков = 1 NXC", x + 20, y + 22, 0xFFAAAAAA, false);
        context.drawString(this.font, "  капча каждые 50 кликов (мягкая)", x + 20, y + 36, 0xFFAAAAAA, false);
        if (this.lastMining != null && this.lastMining.has("captcha") && this.lastMining.get("captcha").getAsBoolean()) {
            context.drawString(this.font, "  ⚠️ Капча: кликни по алмазу за 3 сек!", x + 20, y + 54, 0xFFFF5555, false);
        } else if (this.lastMining != null && this.lastMining.has("balance") && !this.lastMining.get("balance").isJsonNull()) {
            int shards = this.lastMining.has("shards") ? this.lastMining.get("shards").getAsInt() : 0;
            int bal = this.lastMining.has("balance") ? this.lastMining.get("balance").getAsInt() : 0;
            context.drawString(this.font, "  последний клик: shards " + shards + ", баланс " + bal, x + 20, y + 54, 0xFF55FF55, false);
        }
    }

    private void drawExchange(GuiGraphics context, int x, int y) {
        context.drawString(this.font, "Обмен вещей (через Ядро):", x + 20, y + 4, 0xFFFFFFFF, false);
        context.drawString(this.font, "  1. Создать эскроу (POST /api/exchange/escrow)", x + 20, y + 22, 0xFFAAAAAA, false);
        context.drawString(this.font, "  2. Обе стороны подтверждают (POST /confirm)", x + 20, y + 36, 0xFFAAAAAA, false);
        context.drawString(this.font, "  3. Предмет не дропается, пока обе стороны не согласны", x + 20, y + 50, 0xFFAAAAAA, false);
        context.drawString(this.font, "  безопасность — чек <2s, бот наводит по нику", x + 20, y + 66, 0xFF888888, false);
    }

    private void drawWallet(GuiGraphics context, int x, int y) {
        context.drawString(this.font, "Кошелёк:", x + 20, y + 4, 0xFFFFFFFF, false);
        if (this.lastWallet == null) {
            context.drawString(this.font, "  загрузка…", x + 20, y + 24, 0xFFAAAAAA, false);
            return;
        }
        JsonObject w = this.lastWallet.has("wallet") ? this.lastWallet.get("wallet").getAsJsonObject() : null;
        if (w == null) {
            context.drawString(this.font, "  кошелёк не найден — поиграй в майнинг", x + 20, y + 24, 0xFFAAAAAA, false);
            return;
        }
        if (w.has("balance")) {
            context.drawString(this.font, "  баланс: " + w.get("balance").getAsInt() + " NXC", x + 20, y + 24, 0xFFFFD700, false);
        }
        if (w.has("shards")) {
            context.drawString(this.font, "  shards: " + w.get("shards").getAsInt() + "  (10 = 1 NXC)", x + 20, y + 40, 0xFFAAAAAA, false);
        }
        if (w.has("address")) {
            context.drawString(this.font, "  " + w.get("address").getAsString(), x + 20, y + 56, 0xFF888888, false);
        }
    }

    // кнопка «Перейти на сервер» для первого найденного баунти
    private void jumpToFirstBounty() {
        if (this.lastBounties == null) { this.status = "Загрузка…"; return; }
        JsonArray bounties = this.lastBounties.has("bounties") ? this.lastBounties.get("bounties").getAsJsonArray() : new JsonArray();
        if (bounties.size() == 0) { this.status = "Баунти нет"; return; }
        JsonObject b = bounties.get(0).getAsJsonObject();
        String id = b.has("id") ? b.get("id").getAsString() : "";
        if (id.isEmpty()) { this.status = "Баунти без id"; return; }
        this.jumpToServer(id);
    }

    private void jumpToServer(String bountyId) {
        if (transferFuture != null) return; // уже в полёте
        this.status = "Перехват…";
        this.transferFuture = this.api.requestTransferAsync(bountyId, this.deviceId);
    }

    private void handleMine() {
        if (miningFuture != null) return; // уже в полёте
        this.status = "Клик…";
        this.miningFuture = this.api.mineAsync(this.deviceId);
    }

    @Override
    public void onClose() {
        this.minecraft.setScreen(null);
    }
}
