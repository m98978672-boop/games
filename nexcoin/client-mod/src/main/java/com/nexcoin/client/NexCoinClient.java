package com.nexcoin.client;

// NexCoin — клиентский мод (Fabric 1.20.1 / 1.21)
// Кнопка B (настраиваемая) -> меню: Отправить / Задания / Майнинг / Обмен вещей / Кошелёк
// В задании кнопка "Перейти на сервер" -> /nexcoin join <token>
// ВАЖНО: выкидывание предмета НЕ жмёт Q вслепую — читает кейбинд из настроек или шлёт пакет через сервер
public class NexCoinClient {
    public static final String MOD_ID = "nexcoin";
    public static final String DEFAULT_KEY = "key.nexcoin.menu"; // B по умолчанию, меняется в настройках

    // Псевдокод меню (реализация на Fabric API):
    // - KeyBinding.registerKeyBinding(new KeyBinding(DEFAULT_KEY, GLFW.GLFW_KEY_B, "NexCoin"))
    // - При нажатии: MinecraftClient.getInstance().setScreen(new NexCoinScreen())
    // - NexCoinScreen: вкладки, список серверов из /api/servers, баунти из /api/bounty
    // - Кнопка в баунти: GET /api/bounty/{id}/transfer -> chat "/nexcoin join <token>"
    // - Обмен: POST /api/exchange/escrow -> инструкции 1..5 -> бот наводит по нику, читает keybind drop
    // - Майнинг: POST /api/mining/click (сервер считает клики, капча каждые 50)
}
