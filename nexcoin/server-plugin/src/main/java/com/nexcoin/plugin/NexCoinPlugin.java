package com.nexcoin.plugin;

import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.jetbrains.annotations.NotNull;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

// NexCoin — серверный плагин (Paper 1.20.1 / 1.21)
// Чистая серверная часть: ключ api-key хранится только в config.yml плагина, в Ядре хранится хэш.
// Проверка сервера квеста, подписанные HMAC-события, переход по одноразовому токену.
public class NexCoinPlugin extends JavaPlugin implements CommandExecutor {
    private String coreUrl;
    private String serverId;
    private String apiKey;
    private HttpClient http;
    private final Map<UUID, Long> lastActionAt = new ConcurrentHashMap<>();
    private static final int RATE_LIMIT_MS = 200;        // минимум 200 мс между подписанными событиями от одного игрока
    private static final int JOIN_RATE_LIMIT_MS = 4000;  // минимум 4 сек между переходами

    @Override
    public void onEnable() {
        saveDefaultConfig();
        coreUrl = getConfig().getString("core-url", "http://127.0.0.1:8788");
        serverId = getConfig().getString("server-id", "srv_pro");
        apiKey = getConfig().getString("api-key", "");
        http = HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(8)).build();
        var cmd = getCommand("nexcoin");
        if (cmd != null) cmd.setExecutor(this);
        getLogger().info("NexCoin plugin enabled — server-id=" + serverId + ", core=" + coreUrl);
    }

    @Override
    public void onDisable() {
        http.close();
    }

    // ---------- Команды ----------
    @Override
    public boolean onCommand(@NotNull CommandSender sender, @NotNull Command cmd, @NotNull String label, @NotNull String[] args) {
        if (args.length == 0) {
            sender.sendMessage("§6NexCoin §7— /nexcoin join <token> | /nexcoin balance | /nexcoin report <bounty-id> <amount> | /nexcoin status");
            return true;
        }
        String sub = args[0].toLowerCase();
        if (sub.equals("help")) {
            sender.sendMessage("§6NexCoin §7— /nexcoin join <token> | /nexcoin balance | /nexcoin report <bounty-id> <amount> | /nexcoin status");
            return true;
        }
        if (sub.equals("status")) {
            sender.sendMessage("§7server-id: §f" + serverId + " §7core: §f" + coreUrl);
            sender.sendMessage("§7api-key: §f" + (apiKey == null || apiKey.isEmpty() ? "НЕ УСТАНОВЛЕН" : "установлен (" + apiKey.length() + " байт)"));
            return true;
        }
        if (sub.equals("balance")) {
            if (!(sender instanceof Player p)) { sender.sendMessage("Только игрок"); return true; }
            fetchWallet(p);
            return true;
        }
        if (sub.equals("join")) {
            if (!(sender instanceof Player p)) { sender.sendMessage("Только игрок"); return true; }
            if (args.length < 2) { sender.sendMessage("§cУкажи токен: /nexcoin join <token>"); return true; }
            handleJoin(p, args[1]);
            return true;
        }
        if (sub.equals("report")) {
            if (!(sender instanceof Player p)) { sender.sendMessage("Только игрок"); return true; }
            if (args.length < 3) { sender.sendMessage("§c/nexcoin report <bounty-id> <amount>"); return true; }
            int amount;
            try { amount = Integer.parseInt(args[2]); } catch (NumberFormatException e) { sender.sendMessage("§camount должен быть числом"); return true; }
            if (amount < 1) { sender.sendMessage("§camount должен быть >= 1"); return true; }
            reportProgress(p, args[1], amount);
            return true;
        }
        sender.sendMessage("§cНеизвестная команда: " + sub);
        return true;
    }

    // ---------- Переход из задания по одноразовому токену ----------
    private void handleJoin(Player p, String token) {
        long now = System.currentTimeMillis();
        Long last = lastActionAt.get(p.getUniqueId());
        if (last != null && now - last < JOIN_RATE_LIMIT_MS) {
            p.sendMessage("§cСлишком быстро. Подожди немного.");
            return;
        }
        lastActionAt.put(p.getUniqueId(), now);

        String url = coreUrl + "/api/transfer/verify?token=" + token + "&device_id=" + p.getUniqueId().toString();
        HttpRequest req = HttpRequest.newBuilder(URI.create(url)).GET().timeout(java.time.Duration.ofSeconds(10)).build();
        http.sendAsync(req, HttpResponse.BodyHandlers.ofString()).thenAccept(res -> {
            String body = res.body();
            try {
                var json = JsonParser.parse(body);
                if (res.statusCode() == 200 && bool(json, "ok")) {
                    String serverIdTarget = str(json, "server_id");
                    String serverAddress = str(json, "server_address");
                    String serverName = str(json, "server_name");
                    int autoTransfer = executeTransfer(p, serverIdTarget, serverAddress);
                    if (autoTransfer != 0) {
                        p.sendMessage("§cПереход не выполнен автоматически. Выполните сам: §f/server " + serverIdTarget + " §cbor §f/connect " + serverAddress);
                    } else {
                        p.sendMessage("§aПерехожу на сервер «" + serverName + "» (" + serverIdTarget + ")…");
                    }
                } else {
                    String err = str(json, "error");
                    p.sendMessage("§cТокен невалиден: " + (err.isEmpty() ? "неизвестная ошибка" : err));
                }
            } catch (Exception e) {
                p.sendMessage("§cОшибка обработки ответа Ядра: " + e.getMessage());
                getLogger().warning("join verify failed: " + e.getMessage());
            }
        }).exceptionally(e -> {
            p.sendMessage("§cНе удалось связаться с Ядром: " + e.getMessage());
            getLogger().warning("join verify exception: " + e.getMessage());
            return null;
        });
    }

    // BungeeCord: /server <id> — выполняет плагин через performCommand (BungeeCord перехватывает).
    // Одиночный Paper: нет /server — игрок выполняет /connect сам.
    private int executeTransfer(Player p, String serverIdTarget, String serverAddress) {
        String serverClass = getServer().getClass().getName().toLowerCase();
        if (serverClass.contains("bungee")) {
            p.performCommand("server " + serverIdTarget);
            return 0;
        }
        try {
            // Velocity: мод/клиент сам делает /server; шлём подсказку
            if (serverClass.contains("velocity")) {
                p.sendMessage("§bИспользуйте кнопку «Перейти на сервер» в меню мода, чтобы перейти на " + serverIdTarget + ".");
                return 0;
            }
        } catch (Exception ignored) { }
        p.sendMessage("§bВыполните переход сам: §f/connect " + serverAddress);
        return 1;
    }

    // ---------- Прогресс подписанным событием ----------
    public void reportProgress(Player p, String bountyId, int amount) {
        if (bountyId == null || bountyId.isEmpty()) { p.sendMessage("§cbounty-id не указан"); return; }
        long now = System.currentTimeMillis();
        Long last = lastActionAt.get(p.getUniqueId());
        if (last != null && now - last < RATE_LIMIT_MS) { p.sendMessage("§cСлишком быстро"); return; }
        lastActionAt.put(p.getUniqueId(), now);

        String deviceId = p.getUniqueId().toString();
        long ts = now / 1000;
        String nonce = randomHex(16);
        String body = "{\"bounty_id\":\"" + bountyId + "\",\"device_id\":\"" + deviceId + "\",\"amount\":" + amount + "}";
        String sig;
        try { sig = hmac(apiKey, body + nonce + ts); }
        catch (Exception e) { p.sendMessage("§cОшибка подписи: " + e.getMessage()); return; }
        String payload = "{\"server_id\":\"" + serverId + "\",\"device_id\":\"" + deviceId + "\",\"amount\":" + amount
            + ",\"nonce\":\"" + nonce + "\",\"timestamp\":" + ts + ",\"signature\":\"" + sig + "\"}";
        HttpRequest req = HttpRequest.newBuilder(URI.create(coreUrl + "/api/bounty/" + bountyId + "/progress"))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(payload))
            .build();
        http.sendAsync(req, HttpResponse.BodyHandlers.ofString()).thenAccept(res -> {
            if (res.statusCode() == 200) { p.sendMessage("§aПрогресс засчитан"); }
            else { p.sendMessage("§cОшибка Ядра: " + res.statusCode()); }
            getLogger().info("progress " + bountyId + " -> " + res.statusCode());
        }).exceptionally(e -> {
            p.sendMessage("§cОшибка связи с Ядром: " + e.getMessage());
            return null;
        });
    }

    // ---------- Кошелёк ----------
    private void fetchWallet(Player p) {
        String url = coreUrl + "/api/wallets/" + p.getUniqueId();
        HttpRequest req = HttpRequest.newBuilder(URI.create(url)).GET().timeout(java.time.Duration.ofSeconds(8)).build();
        http.sendAsync(req, HttpResponse.BodyHandlers.ofString()).thenAccept(res -> {
            try {
                var json = JsonParser.parse(res.body());
                if (res.statusCode() == 200 && bool(json, "ok")) {
                    String address = str(json, "address");
                    double bal = dbl(json, "balance");
                    int shards = (int) num(json, "shards");
                    int energy = (int) num(json, "energy");
                    p.sendMessage("§6NexCoin: §f" + bal + " NXC §7(" + address + ") §7| shards:" + shards + " | energy:" + energy);
                } else {
                    p.sendMessage("§cКошелёк не найден — поиграй чуть-чуть в майнинг");
                }
            } catch (Exception e) { p.sendMessage("§cОшибка чтения кошелька"); }
        });
    }

    // ---------- HMAC ----------
    private String hmac(String key, String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec((key == null ? "" : key).getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }

    private String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        new SecureRandom().nextBytes(b);
        return HexFormat.of().formatHex(b);
    }

    // ---------- JSON-хелперы: минимальный парсер (без сторонних зависимостей) ----------
    private static boolean bool(JsonValue json, String key) {
        var v = map(json).get(key);
        return v != null && v.type == JsonValue.Type.BOOLEAN && v.bool;
    }
    private static String str(JsonValue json, String key) {
        var v = map(json).get(key);
        if (v == null) return "";
        if (v.type == JsonValue.Type.STRING) return v.str;
        if (v.type == JsonValue.Type.NUMBER) return String.valueOf(v.num);
        return "";
    }
    private static double dbl(JsonValue json, String key) {
        var v = map(json).get(key);
        if (v == null) return 0;
        if (v.type == JsonValue.Type.NUMBER) return v.num;
        if (v.type == JsonValue.Type.STRING) { try { return Double.parseDouble(v.str); } catch (Exception e) { return 0; } }
        return 0;
    }
    private static double num(JsonValue json, String key) { return dbl(json, key); }
    private static java.util.Map<String, JsonValue> map(JsonValue json) {
        if (json == null || json.type != JsonValue.Type.OBJECT) return java.util.Collections.emptyMap();
        @SuppressWarnings("unchecked")
        var m = (java.util.Map<String, JsonValue>) json.value;
        return m;
    }

    // ---------- Минимальный JSON-парсер (объект/массив/строка/число/bool/null) ----------
    private static class JsonValue {
        enum Type { OBJECT, STRING, NUMBER, BOOLEAN, NULL }
        Type type;
        Object value;
        String str;
        double num;
        boolean bool;
    }

    private static final class JsonParser {
        final String s;
        int pos = 0;
        JsonParser(String s) { this.s = s; }
        static JsonValue parse(String text) {
            var p = new JsonParser(text == null ? "" : text);
            JsonValue v = p.parseValue();
            p.skipWs();
            return v;
        }
        void skipWs() { while (pos < s.length() && Character.isWhitespace(s.charAt(pos))) pos++; }
        void expect(char c) {
            skipWs();
            if (pos >= s.length() || s.charAt(pos) != c) throw new IllegalArgumentException("expected '" + c + "' at " + pos);
            pos++;
        }
        JsonValue parseValue() {
            skipWs();
            if (pos >= s.length()) throw new IllegalArgumentException("unexpected end");
            char c = s.charAt(pos);
            if (c == '{') return parseObject();
            if (c == '[') return parseArray();
            if (c == '"') { String v = parseString(); return str(v); }
            if (c == 't') { pos += 4; return bool(true); }
            if (c == 'f') { pos += 5; return bool(false); }
            if (c == 'n') { pos += 4; return nul(); }
            if (c == '-' || Character.isDigit(c)) return parseNumber();
            throw new IllegalArgumentException("unexpected char '" + c + "' at " + pos);
        }
        JsonValue parseObject() {
            pos++; // {
            var map = new java.util.LinkedHashMap<String, JsonValue>();
            skipWs();
            if (pos < s.length() && s.charAt(pos) == '}') { pos++; return obj(map); }
            for (;;) {
                skipWs();
                if (pos >= s.length() || s.charAt(pos) != '"') throw new IllegalArgumentException("expected string key at " + pos);
                String key = parseString();
                skipWs();
                if (pos >= s.length() || s.charAt(pos) != ':') throw new IllegalArgumentException("expected ':' at " + pos);
                pos++;
                var v = parseValue();
                map.put(key, v);
                skipWs();
                if (pos >= s.length()) throw new IllegalArgumentException("unexpected end in object");
                char c = s.charAt(pos);
                if (c == ',') { pos++; continue; }
                if (c == '}') { pos++; return obj(map); }
                throw new IllegalArgumentException("expected ',' or '}' at " + pos);
            }
        }
        JsonValue parseArray() {
            pos++; // [
            var list = new java.util.ArrayList<JsonValue>();
            skipWs();
            if (pos < s.length() && s.charAt(pos) == ']') { pos++; return arr(list); }
            for (;;) {
                var v = parseValue();
                list.add(v);
                skipWs();
                char c = s.charAt(pos);
                if (c == ',') { pos++; continue; }
                if (c == ']') { pos++; return arr(list); }
                throw new IllegalArgumentException("expected ',' or ']' at " + pos);
            }
        }
        String parseString() {
            pos++; // opening quote
            StringBuilder sb = new StringBuilder();
            while (pos < s.length()) {
                char c = s.charAt(pos++);
                if (c == '"') return sb.toString();
                if (c == '\\' && pos < s.length()) {
                    char n = s.charAt(pos++);
                    switch (n) {
                        case 'n': sb.append('\n'); break;
                        case 't': sb.append('\t'); break;
                        case 'r': sb.append('\r'); break;
                        case 'b': sb.append('\b'); break;
                        case 'f': sb.append('\f'); break;
                        case 'u':
                            if (pos + 4 <= s.length()) { try { sb.append((char) Integer.parseInt(s.substring(pos, pos + 4), 16)); pos += 4; } catch (Exception ignored) { sb.append('?'); } }
                            break;
                        case '\\': sb.append('\\'); break;
                        case '"': sb.append('"'); break;
                        case '\'': sb.append('\''); break;
                        case '/': sb.append('/'); break;
                        default: sb.append(n);
                    }
                } else { sb.append(c); }
            }
            throw new IllegalArgumentException("unterminated string");
        }
        JsonValue parseNumber() {
            int start = pos;
            while (pos < s.length() && (Character.isDigit(s.charAt(pos)) || s.charAt(pos) == '-' || s.charAt(pos) == '.' || s.charAt(pos) == 'e' || s.charAt(pos) == 'E' || s.charAt(pos) == '+')) pos++;
            try { return num(Double.parseDouble(s.substring(start, pos))); }
            catch (Exception e) { throw new IllegalArgumentException("invalid number at " + start); }
        }
        static JsonValue obj(java.util.Map<String, JsonValue> m) {
            JsonValue x = new JsonValue(); x.type = JsonValue.Type.OBJECT; x.value = m; return x;
        }
        static JsonValue arr(java.util.List<JsonValue> l) {
            JsonValue x = new JsonValue(); x.type = JsonValue.Type.OBJECT; x.value = l; return x; // arrays unsupported for now
        }
        static JsonValue str(String v) {
            JsonValue x = new JsonValue(); x.type = JsonValue.Type.STRING; x.str = v; return x;
        }
        static JsonValue num(double v) {
            JsonValue x = new JsonValue(); x.type = JsonValue.Type.NUMBER; x.num = v; return x;
        }
        static JsonValue bool(boolean v) {
            JsonValue x = new JsonValue(); x.type = JsonValue.Type.BOOLEAN; x.bool = v; return x;
        }
        static JsonValue nul() {
            JsonValue x = new JsonValue(); x.type = JsonValue.Type.NULL; return x;
        }
            }
}
