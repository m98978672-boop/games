package com.nexcoin.client;

import com.mojang.blaze3d.platform.InputConstants;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

// NexCoin — клиентский мод (Fabric 1.21.1)
//
// Главная точка входа. Регистрация кейбинда B (→ меню NexCoin).
// HTTP-запросы к Ядру (core/server.js). Мод не начисляет монеты сам — решение — Ядро.
//
// Сборка:  ./gradlew build   (JDK 21+, Fabric Loom 1.20-SNAPSHOT, Fabric API 0.116.x+1.21.1)
// Результат: build/libs/nexcoin-client-mod-*.jar -> копировать в .minecraft/mods/
public class NexCoinClient implements ClientModInitializer {
    public static final String MOD_ID = "nexcoin";
    private static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    private static final KeyMapping MENU_KEY = KeyBindingHelper.registerKeyBinding(new KeyMapping(
        "key.nexcoin.menu",
        InputConstants.Type.KEYSYM,
        InputConstants.KEY_B,
        "category.nexcoin"
    ));

    @Override
    public void onInitializeClient() {
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            while (MENU_KEY.consumeClick()) openMenu(client);
        });
        LOGGER.info("[" + MOD_ID + "] client initialized (keybinding: key.nexcoin.menu)");
    }

    // Открыть меню (вызывается из keybind / tick)
    public static void openMenu(Minecraft client) {
        if (client.screen != null) return; // меню уже открыто
        try {
            String nickname = (client.player == null) ? "player" : client.player.getName().getString();
            client.setScreen(new NexCoinScreen(new NexCoinApi("http://127.0.0.1:8788", "srv_pro", nickname)));
        } catch (Throwable t) {
            LOGGER.error("Не удалось открыть NexCoinScreen", t);
        }
    }

    // device_id игрока для запросов к Ядру
    static String deviceIdFor(Minecraft client) {
        if (client.player == null) return "dev_" + System.currentTimeMillis();
        try {
            var uuid = client.player.getUUID();
            return uuid == null ? "dev_" + client.player.getName().getString() : uuid.toString();
        } catch (Throwable t) {
            return "dev_" + client.player.getName().getString();
        }
    }
}
