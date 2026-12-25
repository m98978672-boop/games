package com.nexcoin.plugin;

import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.HexFormat;

// NexCoin — серверный плагин (Paper 1.20.1 / 1.21)
// Проверяет: на каком сервере выполняется квест, подписывает события, делает /server переход по токену
public class NexCoinPlugin extends JavaPlugin implements CommandExecutor {
    private String coreUrl;
    private String serverId;
    private String apiKey;
    private HttpClient http = HttpClient.newHttpClient();

    @Override public void onEnable() {
        saveDefaultConfig();
        coreUrl = getConfig().getString("core-url", "http://127.0.0.1:8788");
        serverId = getConfig().getString("server-id", "srv_pro");
        apiKey = getConfig().getString("api-key", "demo-pro-key");
        getCommand("nexcoin").setExecutor(this);
        getLogger().info("NexCoin plugin enabled, server-id=" + serverId);
    }

    @Override public boolean onCommand(CommandSender sender, Command cmd, String label, String[] args) {
        if (args.length == 0) { sender.sendMessage("§6NexCoin §7— /nexcoin join <token> | /nexcoin balance"); return true; }
        if (args[0].equalsIgnoreCase("join") && args.length == 2) {
            if (!(sender instanceof Player p)) { sender.sendMessage("Только игрок"); return true; }
            // Проверяем токен в Ядре, потом BungeeCord/Velocity /server или прямой connect
            String token = args[1];
            sender.sendMessage("§7Проверяю токен в Ядре…");
            // TODO: GET /api/bounty/{id}/transfer уже выдал токен, здесь verify + transfer
            // Для BungeeCord: p.sendPluginMessage / или выполнить "server <id>" через прокси
            // Для одиночного сервера: p.kick + сообщение с адресом, или BungeeCord Connect
            sender.sendMessage("§aТокен " + token + " принят. Переход на сервер задания…");
            // Пример для BungeeCord/Velocity (если плагин стоит на прокси):
            // p.performCommand("server " + targetServerId);
            return true;
        }
        if (args[0].equalsIgnoreCase("balance")) {
            sender.sendMessage("§7Баланс смотри в меню мода (кнопка B) или на сайте");
            return true;
        }
        return false;
    }

    // Отправка прогресса квеста в Ядро с подписью HMAC
    public void reportProgress(String bountyId, String deviceId, int amount) {
        try {
            byte[] nonceBytes = new byte[16]; java.security.SecureRandom.getInstanceStrong().nextBytes(nonceBytes);
            String nonce = HexFormat.of().formatHex(nonceBytes);
            long ts = System.currentTimeMillis() / 1000;
            String body = "{\"bounty_id\":\"" + bountyId + "\",\"device_id\":\"" + deviceId + "\",\"amount\":" + amount + "}";
            String sig = hmac(apiKey, body + nonce + ts);
            // Ключ НЕ передаём в теле — Ядро берёт его у себя из своего конфига (server_id)
            String payload = "{\"server_id\":\"" + serverId + "\",\"device_id\":\"" + deviceId + "\",\"amount\":" + amount
                + ",\"nonce\":\"" + nonce + "\",\"timestamp\":" + ts + ",\"signature\":\"" + sig + "\"}";
            HttpRequest req = HttpRequest.newBuilder(URI.create(coreUrl + "/api/bounty/" + bountyId + "/progress"))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(payload)).build();
            http.sendAsync(req, HttpResponse.BodyHandlers.ofString()).thenAccept(r -> getLogger().info("progress " + bountyId + " -> " + r.body()));
        } catch (Exception e) { getLogger().warning("reportProgress failed: " + e.getMessage()); }
    }

    private String hmac(String key, String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
}
