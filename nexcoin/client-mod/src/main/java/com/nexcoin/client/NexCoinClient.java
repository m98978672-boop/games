package com.nexcoin.client;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.text.Text;
import org.lwjgl.glfw.GLFW;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

// NexCoin — клиентский мод (Fabric 1.20.1 / 1.21)
//
// Главная точка входа. Регистрация кейбинда B -> меню NexCoin (5 вкладок).
// HTTP-запросы к Ядру (core/server.js). Мод не начисляет монеты сам — решение — Ядро.
//
// Сборка:  ./gradlew build   (JDK 17+, Fabric Loom 1.7.0, Fabric API)
// Результат: build/libs/nexcoin-client-mod-*.jar -> копия в .minecraft/mods/
public class NexCoinClient implements ClientModInitializer {
    public static final String MOD_ID = "nexcoin";
    public static final String DEFAULT_KEY = "key.nexcoin.menu";
    static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    public static final KeyBinding MENU_KEY = new KeyBinding(
        DEFAULT_KEY,
        GLFW.GLFW_KEY_B,
        "key.nexcoin.menu.category"
    );

    @Override
    public void onInitializeClient() {
        KeyBindingHelper.registerKeyBinding(MENU_KEY);
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            while (MENU_KEY.wasPressed()) openMenu(client);
        });
        LOGGER.info("[" + MOD_ID + "] client initialized (keybinding: " + DEFAULT_KEY + ")");
    }

    // Открыть меню (вызывается из keybind / tick)
    public static void openMenu(MinecraftClient client) {
        if (client.currentScreen != null) return; // меню уже открыто
        try {
            String nickname = client.player == null ? "player" : client.player.getName().getString();
            client.setScreen(new NexCoinScreen(new NexCoinApi("http://127.0.0.1:8788", "srv_pro", nickname)));
        } catch (Throwable t) {
            LOGGER.error("Не удалось открыть NexCoinScreen", t);
        }
    }

    // device_id игрока для запросов к Ядру
    static String deviceIdFor(MinecraftClient client) {
        if (client.player == null) return "dev_" + System.currentTimeMillis();
        var uuid = client.player.getUuid();
        return uuid == null ? "dev_" + client.player.getName() : uuid.toString();
    }
}
