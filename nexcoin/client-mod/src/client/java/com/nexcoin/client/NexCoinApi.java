package com.nexcoin.client;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Duration;
import java.util.concurrent.CompletableFuture;

// HTTP-слой NexCoin к Ядру. Ядро и сайт на одном хосте.
// ВСЕ решения принимает Ядро — мод только шлёт запросы и показывает ответ.
public class NexCoinApi {
    public String coreUrl;
    public String serverId;
    private final String nickname;
    private final java.net.http.HttpClient http;
    static final Logger LOGGER = LoggerFactory.getLogger("nexcoin");

    public NexCoinApi(String coreUrl, String serverId, String nickname) {
        this.coreUrl = coreUrl == null || coreUrl.isEmpty() ? "http://127.0.0.1:8788" : coreUrl;
        this.serverId = serverId == null ? "" : serverId;
        this.nickname = nickname == null ? "player" : nickname;
        this.http = java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(8)).build();
    }

    // ---------- GET ----------
    public JsonObject get(String path) {
        try {
            var req = java.net.http.HttpRequest.newBuilder(java.net.URI.create(coreUrl + path))
                .timeout(java.time.Duration.ofSeconds(10)).GET().build();
            var res = http.send(req, java.net.http.HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                LOGGER.warn("GET {} -> {}", path, res.statusCode());
                return null;
            }
            return JsonParser.parseString(res.body()).getAsJsonObject();
        } catch (Exception e) {
            LOGGER.warn("GET {} failed: {}", path, e.getMessage());
            return null;
        }
    }

    // ---------- POST ----------
    public JsonObject post(String path, JsonObject body) {
        try {
            var req = java.net.http.HttpRequest.newBuilder(java.net.URI.create(coreUrl + path))
                .timeout(java.time.Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString(body.toString()))
                .build();
            var res = http.send(req, java.net.http.HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 400) {
                LOGGER.warn("POST {} -> {}", path, res.statusCode());
                return null;
            }
            return JsonParser.parseString(res.body()).getAsJsonObject();
        } catch (Exception e) {
            LOGGER.warn("POST {} failed: {}", path, e.getMessage());
            return null;
        }
    }

    // ---------- Асинхронные (game-thread-safe) вызовы ----------
    // Java HttpClient выполняет sendAsync на фоновом потоке — меню не зависает.
    public CompletableFuture<JsonObject> getAsync(String path) {
        try {
            var req = java.net.http.HttpRequest.newBuilder(java.net.URI.create(coreUrl + path))
                .timeout(Duration.ofSeconds(10)).GET().build();
            return http.sendAsync(req, java.net.http.HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() != 200) { LOGGER.warn("GET {} -> {}", path, res.statusCode()); return null; }
                    try { return JsonParser.parseString(res.body()).getAsJsonObject(); } catch (Exception e) { return null; }
                })
                .exceptionally(e -> { LOGGER.warn("GET {} failed: {}", path, e.getMessage()); return null; });
        } catch (Exception e) {
            return CompletableFuture.completedFuture(null);
        }
    }

    public CompletableFuture<JsonObject> postAsync(String path, JsonObject body) {
        try {
            var req = java.net.http.HttpRequest.newBuilder(java.net.URI.create(coreUrl + path))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString(body.toString()))
                .build();
            return http.sendAsync(req, java.net.http.HttpResponse.BodyHandlers.ofString())
                .thenApply(res -> {
                    if (res.statusCode() >= 400) { LOGGER.warn("POST {} -> {}", path, res.statusCode()); return null; }
                    try { return JsonParser.parseString(res.body()).getAsJsonObject(); } catch (Exception e) { return null; }
                })
                .exceptionally(e -> { LOGGER.warn("POST {} failed: {}", path, e.getMessage()); return null; });
        } catch (Exception e) {
            return CompletableFuture.completedFuture(null);
        }
    }

    // Доменная логика — асинхронно
    public CompletableFuture<JsonObject> mineAsync(String deviceId) {
        JsonObject body = new JsonObject();
        body.addProperty("device_id", deviceId);
        body.addProperty("nickname", nickname);
        return postAsync("/api/mining/click", body);
    }

    public CompletableFuture<JsonObject> walletAsync(String deviceId) {
        return getAsync("/api/wallets/" + deviceId);
    }

    public CompletableFuture<JsonObject> listServersAsync() {
        return getAsync("/api/servers");
    }

    public CompletableFuture<JsonObject> listBountiesAsync(String targetServerId) {
        String path = "/api/bounty";
        if (targetServerId != null && !targetServerId.isEmpty() && !targetServerId.equals("ANY")) {
            path += "?target_server_id=" + java.net.URLEncoder.encode(targetServerId, java.nio.charset.StandardCharsets.UTF_8);
        }
        return getAsync(path);
    }

    public CompletableFuture<JsonObject> requestTransferAsync(String bountyId, String deviceId) {
        return getAsync("/api/bounty/" + bountyId + "/transfer?device_id=" + java.net.URLEncoder.encode(deviceId, java.nio.charset.StandardCharsets.UTF_8));
    }

    // ---------- Доменная логика ----------
    public JsonObject mine(String deviceId) {
        JsonObject body = new JsonObject();
        body.addProperty("device_id", deviceId);
        body.addProperty("nickname", nickname);
        return post("/api/mining/click", body);
    }

    public JsonObject wallet(String deviceId) {
        return get("/api/wallets/" + deviceId);
    }

    public JsonObject listServers() { return get("/api/servers"); }

    public JsonObject listBounties(String targetServerId) {
        String path = "/api/bounty";
        if (targetServerId != null && !targetServerId.isEmpty() && !targetServerId.equals("ANY")) {
            path += "?target_server_id=" + java.net.URLEncoder.encode(targetServerId, java.nio.charset.StandardCharsets.UTF_8);
        }
        return get(path);
    }

    public JsonObject acceptBounty(String bountyId, String deviceId, String currentServerId) {
        JsonObject body = new JsonObject();
        body.addProperty("device_id", deviceId);
        body.addProperty("nickname", nickname);
        if (currentServerId != null && !currentServerId.isEmpty()) {
            body.addProperty("current_server_id", currentServerId);
        }
        return post("/api/bounty/" + bountyId + "/accept", body);
    }

    // Запрос токена перехода (1 клик)
    public JsonObject requestTransfer(String bountyId, String deviceId) {
        return get("/api/bounty/" + bountyId + "/transfer?device_id=" + java.net.URLEncoder.encode(deviceId, java.nio.charset.StandardCharsets.UTF_8));
    }

    // Эскроу для обмена вещей
    public JsonObject createEscrow(String from, String to, String serverId, JsonArray items) {
        JsonObject body = new JsonObject();
        body.addProperty("from_device", from);
        body.addProperty("to_device", to);
        body.addProperty("server_id", serverId);
        if (items != null) body.add("items", items);
        return post("/api/exchange/escrow", body);
    }

    public JsonObject confirmEscrow(String escrowId, String deviceId) {
        JsonObject body = new JsonObject();
        body.addProperty("device_id", deviceId);
        return post("/api/exchange/escrow/" + escrowId + "/confirm", body);
    }

    // Создать и принять баунти
    public JsonObject createBounty(String creatorDevice, String title, String description, int reward, int required, String targetServerId, String type) {
        JsonObject body = new JsonObject();
        body.addProperty("creator_device", creatorDevice);
        body.addProperty("nickname", nickname);
        body.addProperty("title", title);
        body.addProperty("description", description == null ? "" : description);
        body.addProperty("reward", reward);
        body.addProperty("required", required);
        body.addProperty("target_server_id", targetServerId == null ? "ANY" : targetServerId);
        body.addProperty("type", type == null ? "kill" : type);
        return post("/api/bounty", body);
    }
}
