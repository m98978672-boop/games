package com.nexcoin.client;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import org.lwjgl.glfw.GLFW;
import net.minecraft.text.Text;
import net.minecraft.util.math.MathHelper;

// NexCoin — экран меню (Fabric 1.21)
// Вкладки: Отправить / Задания / Майнинг / Обмен / Кошелёк
// Все действия обрабатываются Ядром; сюда приходит подпись.
public class NexCoinScreen extends Screen {
    private static final int W = 520, H = 300;
    private final NexCoinApi api;
    private final MinecraftClient client;
    private final String deviceId;
    private int tab = 0;               // 0..4
    private long lastFetch = 0;
    private boolean loading = false;
    private String status = "Загрузка…";
    private JsonObject lastWallet = null;
    private JsonObject lastBounties = null;
    private JsonObject lastServers = null;
    private JsonObject lastPrice = null;
    private JsonObject lastMining = null;
    private String lastServer = "";

    // Простые кнопки (рексах)
    private static class Btn {
        final int x, y, w, h; final String label; final String action;
        Btn(int x, int y, int w, int h, String label, String action) {
            this.x = x; this.y = y; this.w = w; this.h = h; this.label = label; this.action = action;
        }
        boolean contains(int mx, int my) { return mx >= x && mx < x + w && my >= y && my < y + h; }
    }
    private Btn[] buttons = new Btn[0];

    public NexCoinScreen(NexCoinApi api) {
        super(Text.literal("NexCoin — крипта"));
        this.api = api;
        this.client = MinecraftClient.getInstance();
        this.deviceId = NexCoinClient.deviceIdFor(client);
    }

    @Override
    protected void init() {
        refresh();
    }

    private void refresh() {
        // Синхронный fetch (screens нельзя блокировать долго, но Ядро локально — 200-500 мс приемлемо)
        loading = true;
        status = "Загрузка…";
        try {
            lastServers = api.listServers();
            lastBounties = api.listBounties(lastServer);
            lastWallet = api.wallet(deviceId);
            lastPrice = api.get("/api/price");
            loading = false;
            status = "";
        } catch (Exception e) {
            loading = false;
            status = "Ошибка: " + e.getMessage();
        }
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        this.renderBackground(context);
        int x = (client.getWindow().getWidth() - W) / 2;
        int y = (client.getWindow().getHeight() - H) / 2;

        // фон
        context.fill(x, y, x + W, y + H, 0xF01E1E1E);
        context.fill(x, y, x + W, y + 34, 0xFF1E1E28);
        context.fill(x, y + 34, x + W, y + 44, 0xFF2A2A38);

        // заголовок
        context.drawText(client.textRenderer, "⛏️  NexCoin", x + 10, y + 10, 0xFFFFD700);

        // вкладки
        String[] tabs = {"Отправить", "Задания", "Майнинг", "Обмен", "Кошелёк"};
        int tx = x + 10;
        for (int i = 0; i < tabs.length; i++) {
            int tw = 92;
            context.fill(tx, y + 42, tx + tw, y + 58, i == tab ? 0xFF4A6CF0 : 0xFF2A2A38);
            context.drawText(client.textRenderer, tabs[i], tx + 10, y + 46, i == tab ? 0xFFFFFFFF : 0xFFAAAAAA);
            tx += tw + 4;
        }

        // контент
        int contentY = y + 70;
        context.fill(x + 10, contentY, x + W - 10, y + H - 40, 0xFF26262E);
        switch (tab) {
            case 0: renderSend(context, x, contentY, mouseX, mouseY); break;
            case 1: renderBounties(context, x, contentY, mouseX, mouseY); break;
            case 2: renderMining(context, x, contentY, mouseX, mouseY); break;
            case 3: renderExchange(context, x, contentY, mouseX, mouseY); break;
            case 4: renderWallet(context, x, contentY); break;
        }

        // статус
        context.drawText(client.textRenderer, status == null || status.isEmpty() ? (loading ? "Загрузка…" : "Готов") : status, x + 10, y + H - 12, 0xFF888888);
    }

    private void renderSend(DrawContext context, int x, int y, int mx, int my) {
        context.drawText(client.textRenderer, "Отправить монеты другому игроку:", x + 20, y + 10, 0xFFFFFFFF);
        context.drawText(client.textRenderer, "   → /api/wallets  (показывает баланс кошелька)", x + 20, y + 26, 0xFFAAAAAA);
        context.drawText(client.textRenderer, "   → /api/order    (bid / ask — покупка/продажа)", x + 20, y + 40, 0xFFAAAAAA);
        context.drawText(client.textRenderer, "Полная отправка монет — через Ядро (net transfer).", x + 20, y + 58, 0xFF888888);
    }

    private void renderBounties(DrawContext context, int x, int y, int mx, int my) {
        context.drawText(client.textRenderer, "Баунти (задания за монеты):", x + 20, y + 10, 0xFFFFFFFF);
        if (lastBounties == null) {
            context.drawText(client.textRenderer, "  загрузка…", x + 20, y + 28, 0xFFAAAAAA);
            return;
        }
        JsonArray bounties = lastBounties.has("bounties") ? lastBounties.get("bounties").getAsJsonArray() : new JsonArray();
        int yy = y + 28;
        if (bounties.size() == 0) {
            context.drawText(client.textRenderer, "  баунти нет", x + 20, yy, 0xFFAAAAAA);
            return;
        }
        int max = Math.min(bounties.size(), 6);
        for (int i = 0; i < max; i++) {
            JsonObject b = bounties.get(i).getAsJsonObject();
            String title = b.has("title") ? b.get("title").getAsString() : "?";
            int reward = b.has("reward") ? b.get("reward").getAsInt() : 0;
            int prog = b.has("progress") ? b.get("progress").getAsInt() : 0;
            int req = b.has("required") ? b.get("required").getAsInt() : 1;
            String status = b.has("status") ? b.get("status").getAsString() : "?";
            String srv = b.has("target_server_id") ? b.get("target_server_id").getAsString() : "ANY";
            context.drawText(client.textRenderer, "  " + title + " — " + reward + " NXC", x + 20, yy, 0xFFFFD700);
            context.drawText(client.textRenderer, "    " + prog + "/" + req + " • " + status + " • " + srv, x + 20, yy + 12, 0xFFAAAAAA);
            yy += 30;
        }
        if (bounties.size() > max) {
            context.drawText(client.textRenderer, "  + " + (bounties.size() - max) + " ещё…", x + 20, yy, 0xFF888888);
        }
        // Кнопка "Перейти на сервер из задания"
        buttons = new Btn[1];
        buttons[0] = new Btn(x + 20, y + 215, W - 40, 26, "➡️  Перейти на сервер из задания", "jump");
        drawButton(context, buttons[0], mx, my);
    }

    private void renderMining(DrawContext context, int x, int y, int mx, int my) {
        context.drawText(client.textRenderer, "Майнинг — кликер (100 осколков = 1 NXC):", x + 20, y + 10, 0xFFFFFFFF);
        context.drawText(client.textRenderer, "  лимит 6 кликов/сек • 10 осколков = 1 NXC", x + 20, y + 28, 0xFFAAAAAA);
        context.drawText(client.textRenderer, "  капча каждые 50 кликов (мягкая)", x + 20, y + 42, 0xFFAAAAAA);
        if (lastMining != null && lastMining.has("captcha") && lastMining.get("captcha").getAsBoolean()) {
            context.drawText(client.textRenderer, "  ⚠️ Капча: кликни по алмазу за 3 сек!", x + 20, y + 60, 0xFFFF5555);
        } else if (lastMining != null && lastMining.has("balance")) {
            int shards = lastMining.has("shards") ? lastMining.get("shards").getAsInt() : 0;
            int bal = lastMining.has("balance") ? lastMining.get("balance").getAsInt() : 0;
            context.drawText(client.textRenderer, "  последний клик: shards " + shards + ", баланс " + bal, x + 20, y + 60, 0xFF55FF55);
        }
        buttons = new Btn[1];
        buttons[0] = new Btn(x + 20, y + 100, W - 40, 40, "⛏️  Клик!", "mine");
        drawButton(context, buttons[0], mx, my);
    }

    private void renderExchange(DrawContext context, int x, int y, int mx, int my) {
        context.drawText(client.textRenderer, "Обмен вещей:", x + 20, y + 10, 0xFFFFFFFF);
        context.drawText(client.textRenderer, "  1. Создать эскроу (POST /api/exchange/escrow)", x + 20, y + 28, 0xFFAAAAAA);
        context.drawText(client.textRenderer, "  2. Обе стороны подтверждают (POST /confirm)", x + 20, y + 42, 0xFFAAAAAA);
        context.drawText(client.textRenderer, "  3. Безопасная точка + предмет не дропается вслепую", x + 20, y + 56, 0xFFAAAAAA);
        context.drawText(client.textRenderer, "  безопасность — чек <2s, бот наводит по нику", x + 20, y + 70, 0xFFAAAAAA);
    }

    private void renderWallet(DrawContext context, int x, int y) {
        context.drawText(client.textRenderer, "Кошелёк:", x + 20, y + 10, 0xFFFFFFFF);
        if (lastWallet == null) {
            context.drawText(client.textRenderer, "  загрузка…", x + 20, y + 28, 0xFFAAAAAA);
            return;
        }
        JsonObject w = lastWallet.has("wallet") ? lastWallet.get("wallet").getAsJsonObject() : null;
        if (w == null) {
            context.drawText(client.textRenderer, "  кошелёк не найден — поиграй в майнинг", x + 20, y + 28, 0xFFAAAAAA);
            return;
        }
        context.drawText(client.textRenderer, "  баланс: " + w.get("balance").getAsInt() + " NXC", x + 20, y + 28, 0xFFFFD700);
        context.drawText(client.textRenderer, "  shards: " + (w.has("shards") ? w.get("shards").getAsInt() : 0) + "  (100 = 1 NXC)", x + 20, y + 42, 0xFFAAAAAA);
        if (w.has("address")) context.drawText(client.textRenderer, "  " + w.get("address").getAsString(), x + 20, y + 56, 0xFF888888);
    }

    private void drawButton(DrawContext context, Btn b, int mx, int my) {
        boolean hover = b.contains(mx, my);
        int color = hover ? 0xFF2266CC : 0xFF1A4A99;
        context.fill(b.x, b.y, b.x + b.w, b.y + b.h, color);
        context.fill(b.x, b.y, b.x + b.w, b.y + 2, 0xFFFFFFFF);
        String text = b.label;
        int tw = client.textRenderer.getWidth(text);
        context.drawText(client.textRenderer, text, b.x + (b.w - tw) / 2, b.y + b.h / 2 - 4, 0xFFFFFFFF);
    }

    private Btn tabButton(int index, int px, int py) {
        return new Btn(px, py, 92, 20, "tab" + index, "tab_" + index);
    }

    private void handleClick(String action) {
        if ("mine".equals(action)) {
            JsonObject r = api.mine(deviceId);
            lastMining = r;
            if (r != null && r.has("balance") && !r.get("balance").isJsonNull()) {
                lastWallet = api.wallet(deviceId);
            }
        } else if ("jump".equals(action)) {
            // Перейти на сервер из задания: берём последний открытый баунти → 1 клик
            if (lastBounties == null) return;
            JsonArray bounties = lastBounties.has("bounties") ? lastBounties.get("bounties").getAsJsonArray() : new JsonArray();
            if (bounties.size() == 0) return;
            JsonObject b = bounties.get(0).getAsJsonObject();
            String id = b.get("id").getAsString();
            JsonObject r = api.requestTransfer(id, deviceId);
            if (r != null && r.has("token") && r.get("token").isJsonPrimitive() && !r.get("token").isJsonNull()) {
                String token = r.get("token").getAsString();
                if (client.player != null) {
                    client.player.sendChatMessage("/nexcoin join " + token);
                }
                status = "Следуй чат-команде (см. консоль логи плагина)";
            }
        }
    }

    @Override
    public boolean shouldPause() { return false; }

    // Клавиатурное управление: I - майнинг, J - переход, R - обновить
    @Override
    protected void keyPressed(int key, int scancode, int modifiers) {
        if (key == GLFW.GLFW_KEY_I) { handleClick("mine"); return; }
        if (key == GLFW.GLFW_KEY_J) { handleClick("jump"); return; }
        if (key == GLFW.GLFW_KEY_R) { refresh(); return; }
        super.keyPressed(key, scancode, modifiers);
    }
}
