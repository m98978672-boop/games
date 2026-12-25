<?php
/**
 * NexCoin — Bedrock / PE плагин (PocketMine-MP)
 *
 * Запуск: PocketMine-MP 5.x + PocketMine-MP Api 5.x
 *
 * Один плагин делает:
 * 1. /nexcoin join <token>   — проверяет одноразовый токен в Ядре, делает TransferPacket на сервер задания
 * 2. /nexcoin balance         — показывает баланс игрока (device_id = XUID + IP)
 * 3. /nexcoin report <bounty-id> <amount> — подпись HMAC события прогресса и отправка в Ядро
 *
 * Идентичность: XUID игрока + IP (вместо HWID на Java).
 * api-key хранится только в config.yml.
 *
 * @package NexCoin
 */
declare(strict_types=1);

namespace NexCoin;

use pocketmine\plugin\PluginBase;
use pocketmine\command\Command;
use pocketmine\command\CommandSender;
use pocketmine\command\ConsoleCommandSender;
use pocketmine\player\Player;
use pocketmine\network\mcpe\protocol\TransferPacket;

class NexCoinBedrock extends PluginBase {
    private string $coreUrl = "http://127.0.0.1:8788";
    private string $serverId = "srv_bedrock";
    private string $apiKey = "";
    private array $lastAction = []; // UniqueId -> timestamp (rate limit)

    private const RATE_LIMIT_MS = 200;
    private const JOIN_RATE_MS = 4000;

    public function onEnable(): void {
        @mkdir($this->getDataFolder());
        if (!file_exists($this->getConfig()->getBasePath(true) . "config.yml")) {
            // create default config from embedded template
            $data = $this->getConfig()->getAll();
            $data["core-url"] = "http://127.0.0.1:8788";
            $data["server-id"] = "srv_bedrock";
            $data["api-key"] = "";
            $this->getConfig()->setAll($data);
            $this->getConfig()->save();
        }
        $this->coreUrl = (string)($this->getConfig()->get("core-url") ?? "http://127.0.0.1:8788");
        $this->serverId = (string)($this->getConfig()->get("server-id") ?? "srv_bedrock");
        $this->apiKey = (string)($this->getConfig()->get("api-key") ?? "");
        $this->getLogger()->info("NexCoin Bedrock enabled — server-id=" . $this->serverId);
    }

    public function onDisable(): void {
        // graceful shutdown — Ядро сохраняется на стороне сервера
    }

    public function onCommand(CommandSender $sender, Command $command, string $label, array $args): bool {
        $sub = strtolower($args[0] ?? "");
        if ($sub === "help" || $sub === "") {
            $sender->sendMessage($this->colorize("§6NexCoin §7— /nexcoin join <token> | /nexcoin balance | /nexcoin report <bounty-id> <amount>"));
            return true;
        }
        if ($sub === "status") {
            $sender->sendMessage($this->colorize("§7server-id: §f" . $this->serverId . " §7core: §f" . $this->coreUrl));
            $sender->sendMessage($this->colorize("§7api-key: §f" . ($this->apiKey === "" ? "НЕ УСТАНОВЛЕН" : "установлен ({$this->apiKeyLength()} байт)")));
            return true;
        }
        if (!$sender instanceof Player) { $sender->sendMessage($this->colorize("Только игрок")); return true; }
        $player = $sender;
        if ($sub === "balance") { $this->fetchWallet($player); return true; }
        if ($sub === "join") {
            if (!isset($args[1])) { $player->sendMessage($this->colorize("§c/nexcoin join <token>")); return true; }
            $this->handleJoin($player, $args[1]);
            return true;
        }
        if ($sub === "report") {
            if (!isset($args[1]) || !isset($args[2])) { $player->sendMessage($this->colorize("§c/nexcoin report <bounty-id> <amount>")); return true; }
            $amount = (int)$args[2];
            if ($amount < 1) { $player->sendMessage($this->colorize("§camount должен быть >= 1")); return true; }
            $this->reportProgress($player, $args[1], $amount);
            return true;
        }
        $player->sendMessage($this->colorize("§cНеизвестная команда: " . $sub));
        return true;
    }

    private function apiGet(string $url): ?string {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_HEADER => 0]);
        $body = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($body === false || $code === 0) return null;
        return $body;
    }

    private function apiPost(string $url, string $payload): ?string {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ["Content-Type: application/json"],
            CURLOPT_POSTFIELDS => $payload,
        ]);
        $body = curl_exec($ch);
        curl_close($ch);
        return $body === false ? null : $body;
    }

    // ---------- Переход из задания по одноразовому токену ----------
    private function handleJoin(Player $player, string $token): void {
        $id = spl_object_id($player);
        $now = microtime(true) * 1000;
        if (isset($this->lastAction[$id]) && ($now - $this->lastAction[$id]) < self::JOIN_RATE_MS) {
            $player->sendMessage($this->colorize("§cСлишком быстро. Подожди немного.")); return;
        }
        $this->lastAction[$id] = $now;

        $deviceId = $player->getUniqueId()->toString();
        $body = $this->apiGet($this->coreUrl . "/api/transfer/verify?token=" . urlencode($token) . "&device_id=" . urlencode($deviceId));
        if ($body === null) { $player->sendMessage($this->colorize("§cНе удалось связаться с Ядром")); return; }
        $json = json_decode($body, true);
        if (!is_array($json)) { $player->sendMessage($this->colorize("§cНекорректный ответ Ядра")); return; }
        if (!empty($json["ok"])) {
            $serverId = (string)($json["server_id"] ?? "");
            $serverName = (string)($json["server_name"] ?? "");
            $address = (string)($json["server_address"] ?? "");
            // Bedrock: TransferPacket на адрес сервера
            $parts = explode(":", $address);
            $host = $parts[0] ?? "localhost";
            $port = (int)($parts[1] ?? 19132);
            $player->getNetworkSession()->sendPacket(new TransferPacket($host, $port));
            $player->sendMessage($this->colorize("§aПерехожу на сервер «" . $serverName . "» (" . $serverId . ")…"));
        } else {
            $player->sendMessage($this->colorize("§cТокен невалиден: " . ($json["error"] ?? "неизвестная ошибка")));
        }
    }

    // ---------- Прогресс подписанным событием ----------
    private function reportProgress(Player $player, string $bountyId, int $amount): void {
        $id = spl_object_id($player);
        $now = microtime(true) * 1000;
        if (isset($this->lastAction[$id]) && ($now - $this->lastAction[$id]) < self::RATE_LIMIT_MS) { $player->sendMessage($this->colorize("§cСлишком быстро")); return; }
        $this->lastAction[$id] = $now;

        $deviceId = $player->getUniqueId()->toString();
        $ts = (int)(microtime(true));
        $nonce = bin2hex(random_bytes(16));
        $bodyJson = '{"bounty_id":"' . $bountyId . '","device_id":"' . $deviceId . '","amount":' . $amount . '}';
        $sig = hash_hmac("sha256", $bodyJson . $nonce . $ts, $this->apiKey);
        $payload = '{"server_id":"' . $this->serverId . '","device_id":"' . $deviceId . '","amount":' . $amount
            . ',"nonce":"' . $nonce . '","timestamp":' . $ts . ',"signature":"' . $sig . '"}';

        $body = $this->apiPost($this->coreUrl . "/api/bounty/" . $bountyId . "/progress", $payload);
        if ($body === null) { $player->sendMessage($this->colorize("§cОшибка связи с Ядром")); return; }
        $json = json_decode($body, true);
        if (is_array($json) && !empty($json["ok"])) {
            $player->sendMessage($this->colorize("§aПрогресс засчитан"));
        } else {
            $player->sendMessage($this->colorize("§cОшибка Ядра: " . ($json["error"] ?? "неизвестная ошибка")));
        }
    }

    // ---------- Кошелёк ----------
    private function fetchWallet(Player $player): void {
        $deviceId = $player->getUniqueId()->toString();
        $body = $this->apiGet($this->coreUrl . "/api/wallets/" . urlencode($deviceId));
        if ($body === null) { $player->sendMessage($this->colorize("§cОшибка связи с Ядром")); return; }
        $json = json_decode($body, true);
        if (is_array($json) && (is_array($json["wallet"] ?? null))) {
            $w = $json["wallet"];
            $player->sendMessage($this->colorize("§6NexCoin: §f" . ($w["balance"] ?? 0) . " NXC §7(" . ($w["address"] ?? "") . ") §7| shards:" . ($w["shards"] ?? 0) . " | energy:" . ($w["energy"] ?? 0)));
        } else {
            $player->sendMessage($this->colorize("§cКошелёк не найден — поиграй в майнинг"));
        }
    }

    private function apiKeyLength(): int { return strlen($this->apiKey); }

    private function colorize(string $input): string {
        // PocketMine рендерит MiniMessage — превращаем § в <color>
        $map = [
            "§0" => "black", "§1" => "dark_blue", "§2" => "dark_green", "§3" => "dark_aqua",
            "§4" => "dark_red", "§5" => "dark_purple", "§6" => "gold", "§7" => "gray",
            "§8" => "dark_gray", "§9" => "blue", "§a" => "green", "§b" => "aqua",
            "§c" => "red", "§d" => "light_purple", "§e" => "yellow", "§f" => "white",
        ];
        foreach ($map as $legacy => $name) $input = str_replace($legacy, "<color:" . $name . ">", $input, $count);
        return $input;
    }
}
