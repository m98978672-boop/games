package com.pocketone.app.data;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.util.ArrayList;
import java.util.List;

/**
 * Лобби: поиск друзей в одной Wi-Fi, хостинг, подключение и замер пинга до серверов.
 * Игровой трафик идёт напрямую по TCP — чем ближе друг, тем меньше пинг.
 * Список серверов лежит в assets/servers.json (там же точки замера сети).
 */
public final class LanLobby {

    public static final int DISCOVERY_PORT = 45454;
    public static final int GAME_PORT = 45455;
    private static final String MAGIC = "POCKETONE1";

    public static final class Peer {
        public final String name;
        public final String address;

        Peer(String name, String address) {
            this.name = name;
            this.address = address;
        }
    }

    public static final class Server {
        public final String name;
        public final String host;
        public final int port;
        public final String note;

        Server(String name, String host, int port, String note) {
            this.name = name;
            this.host = host;
            this.port = port;
            this.note = note;
        }
    }

    private static volatile boolean announcing;
    private static Thread announceThread;

    private LanLobby() {
    }

    public static List<Server> servers(Context context) {
        List<Server> result = new ArrayList<>();
        try (InputStream stream = context.getAssets().open("servers.json")) {
            StringBuilder raw = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, "UTF-8"))) {
                String line;
                while ((line = reader.readLine()) != null) raw.append(line);
            }
            JSONArray items = new JSONObject(raw.toString()).optJSONArray("servers");
            if (items != null) {
                for (int i = 0; i < items.length(); i++) {
                    JSONObject item = items.getJSONObject(i);
                    result.add(new Server(item.optString("name"), item.optString("host"),
                            item.optInt("port", 80), item.optString("note")));
                }
            }
        } catch (Exception ignored) {
            // нет файла — список будет пустым
        }
        return result;
    }

    /** Пинг по времени TCP-подключения; -1 если сервер недоступен. */
    public static int ping(String host, int port, int timeoutMs) {
        long start = System.nanoTime();
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, port), timeoutMs);
            return (int) ((System.nanoTime() - start) / 1_000_000L);
        } catch (Exception e) {
            return -1;
        }
    }

    /** Ищет хостов в локальной сети (блокирующий вызов — дергать из фонового потока). */
    public static List<Peer> discover(int timeoutMs) {
        List<Peer> peers = new ArrayList<>();
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.setBroadcast(true);
            socket.setSoTimeout(250);
            byte[] probe = (MAGIC + "?").getBytes("UTF-8");
            socket.send(new DatagramPacket(probe, probe.length,
                    InetAddress.getByName("255.255.255.255"), DISCOVERY_PORT));
            long deadline = System.currentTimeMillis() + timeoutMs;
            byte[] buffer = new byte[256];
            while (System.currentTimeMillis() < deadline) {
                DatagramPacket reply = new DatagramPacket(buffer, buffer.length);
                try {
                    socket.receive(reply);
                } catch (SocketTimeoutException timeout) {
                    continue;
                }
                String text = new String(reply.getData(), 0, reply.getLength(), "UTF-8");
                if (!text.startsWith(MAGIC + "|")) continue;
                String name = text.substring(MAGIC.length() + 1);
                String address = reply.getAddress().getHostAddress();
                boolean known = false;
                for (Peer peer : peers) {
                    if (peer.address.equals(address)) known = true;
                }
                if (!known) peers.add(new Peer(name, address));
            }
        } catch (Exception ignored) {
            // нет Wi-Fi или сеть закрыта — вернём пусто
        }
        return peers;
    }

    /** Открывает TCP-порт и начинает отвечать на поиск в сети. */
    public static ServerSocket host(String playerName) throws IOException {
        ServerSocket server = new ServerSocket(GAME_PORT);
        startAnnouncer(playerName);
        return server;
    }

    public static Socket join(String address) throws IOException {
        Socket socket = new Socket();
        socket.connect(new InetSocketAddress(address, GAME_PORT), 4000);
        return socket;
    }

    public static void stopAnnouncer() {
        announcing = false;
        if (announceThread != null) {
            announceThread.interrupt();
            announceThread = null;
        }
    }

    private static void startAnnouncer(String playerName) {
        stopAnnouncer();
        announcing = true;
        announceThread = new Thread(() -> {
            try (DatagramSocket socket = new DatagramSocket(DISCOVERY_PORT)) {
                socket.setSoTimeout(400);
                byte[] buffer = new byte[128];
                while (announcing) {
                    DatagramPacket probe = new DatagramPacket(buffer, buffer.length);
                    try {
                        socket.receive(probe);
                    } catch (SocketTimeoutException timeout) {
                        continue;
                    }
                    byte[] reply = (MAGIC + "|" + playerName).getBytes("UTF-8");
                    socket.send(new DatagramPacket(reply, reply.length,
                            probe.getAddress(), probe.getPort()));
                }
            } catch (Exception ignored) {
                // порт занят — хост всё равно работает по прямому адресу
            }
        }, "pocket-one-announcer");
        announceThread.setDaemon(true);
        announceThread.start();
    }
}
