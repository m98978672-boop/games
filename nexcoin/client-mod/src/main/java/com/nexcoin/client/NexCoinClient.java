package com.nexcoin.client;

import net.fabricmc.api.ClientModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

// NexCoin — клиентский мод (Fabric 1.20.1 / 1.21)
//
// Главная точка входа. При запуске клиента:
//   1. Реестрация настраиваемого кейбинда (B по умолчанию, меняется в /nexcoin/settings)
//   2. При нажатии — открывается меню NexCoin: Отправить / Задания / Майнинг / Обмен / Кошелёк
//   3. В меню «Задания» — кнопка «Перейти на сервер» (1 клик) -> GET /api/bounty/{id}/transfer -> chat "/nexcoin join <token>"
//   4. Обмен вещей — эскроу + подтверждение от обоих сторон + safe-place
//   5. Майнинг — 100 осколков = 1 NXC (клик на иконку в меню)
//
// ВАЖНО: выкидывание предмета НЕ жмёт Q вслепую — читает кейбинд дропа из настроек мода или шлёт пакет через сервер.
// Экран и HTTP-вызовы реализуются в классах nexcoin-client.* (см. docs/MOD_FLOW.md). Ядро API — см. shared/PROTOCOL_README.md.
public class NexCoinClient implements ClientModInitializer {
    public static final String MOD_ID = "nexcoin";
    public static final String DEFAULT_KEY = "key.nexcoin.menu"; // B по умолчанию, меняется в настройках
    private static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    @Override
    public void onInitializeClient() {
        // Реальная регистрация кейбинда и экрана выполняется здесь:
        //   KeyBinding menuKey = KeyBinding.registerKeyBinding(new KeyBinding(
        //       DEFAULT_KEY, GLFW.GLFW_KEY_B, "NexCoin", "NexCoin", ""));
        //   и KeyBinding events / ClientTickEvents — открытие NexCoinScreen при нажатии.
        LOGGER.info("NexCoin client module loaded (keybinding: " + DEFAULT_KEY + ")");
    }

    // Хелпер: открыть меню (вызывается из keybind handler)
    public void openMenu() {
        // Fabric API: MinecraftClient.getInstance().setScreen(new NexCoinScreen());
        // NexCoinScreen — вкладки Servers/Tasks/Mining/Exchange/Wallet (см. docs/MOD_FLOW.md)
        LOGGER.debug("Menu opened");
    }

    // === Поток меню «Задания» (1 клик переход на сервер) ===
    // 1. GET /api/servers                      -> выбор сервера
    // 2. GET /api/bounty?target_server_id=...    -> список баунти для сервера
    // 3. POST /api/bounty/{id}/accept {current_server_id} -> только если игрок на нужном сервере
    // 4. GET /api/bounty/{id}/transfer?device_id=... -> { token, direct_command }
    // 5. Мод шлёт chat-команду «/nexcoin join <token>» на текущий сервер -> плагин проверяет токен и переходит
    //
    // === Поток майнинга ===
    // 1. Игрок нажимает ⛏️ в меню
    // 2. POST /api/mining/click { device_id, nickname }
    // 3. Ядро: лимит 5/сек + энергия (1 клик = 1 энергия, реген 1/сек) + капча каждые 50 кликов
    // 4. 100 осколков -> 1 NXC
    //
    // === Поток обмена вещей ===
    // 1. POST /api/exchange/escrow { from_device, to_device, server_id, items }
    // 2. Обе стороны: POST /api/exchange/escrow/{id}/confirm { device_id }
    // 3. Только после двукратного подтверждения игрок бросает вещи
    // 4. Без "вручную Q": кейбинд дропа читается из настроек мода; безопасная точка — место подтверждённое игроками
    //
    // === Идентификация ===
    // device_id = dev_ + sha256(HWID(disk/MAC/motherboard/CPU) + nick + JA3 + version + XUID)
    // Без паролей, без лица, без отпечатков — только сетевые отпечатки.
}
