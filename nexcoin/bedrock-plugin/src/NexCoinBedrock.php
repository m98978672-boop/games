<?php
// NexCoin — Bedrock / PE плагин (PocketMine-MP / Nukkit)
// Заготовка под Bedrock: тот же API к Ядру, что и Java-плагин.
// Идентификация: XUID + Device ID + IP (вместо HWID на Java).
// Переход из задания: /nexcoin join <token> -> TransferPlayerPacket на адрес сервера задания.

declare(strict_types=1);
namespace NexCoin;

use pocketmine\plugin\PluginBase;
use pocketmine\command\Command;
use pocketmine\command\CommandSender;
use pocketmine\player\Player;
use pocketmine\network\mcpe\protocol\TransferPacket;

class NexCoinBedrock extends PluginBase {
    private string $coreUrl = "http://127.0.0.1:8788";
    private string $serverId = "srv_bedrock";
    private string $apiKey = "demo-bedrock-key";

    public function onEnable(): void { $this->getLogger()->info("NexCoin Bedrock enabled, server-id=" . $this->serverId); }

    public function onCommand(CommandSender $sender, Command $command, string $label, array $args): bool {
        if ($args[0] ?? "" === "join" && isset($args[1])) {
            if (!$sender instanceof Player) return true;
            // TODO: проверить токен в Ядре GET /api/bounty/.../transfer, потом:
            // $sender->getNetworkSession()->send(new TransferPacket("pe.nexcoin.ru", 19132));
            $sender->sendMessage("NexCoin: переход по токену " . $args[1]);
            return true;
        }
        return false;
    }
}
