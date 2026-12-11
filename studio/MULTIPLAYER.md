# MiniForge game rooms

Exported games are self-contained single-player HTML files with an optional online server browser. Open **🌐 Серверы** in a game to create a room or join one; players using exports of the same MiniForge project share its stable project ID and can see the same rooms.

## What runs where

- **Server directory and membership:** Supabase Postgres RPCs in `supabase/migrations/20261211112434_miniforge_game_servers.sql`. Tables are not directly accessible to anon/authenticated clients. RPCs validate names/capacities, enforce a 16-player maximum, heartbeat active sessions, remove idle rooms and limit a player to three active rooms.
- **Realtime movement:** Supabase Realtime public Broadcast over a room-specific WebSocket topic. The exported client sends player coordinates/score and renders remote players.
- **Offline mode:** remains available; a network outage does not prevent the local game from starting.

Rooms are ephemeral and disappear after the host has stopped heartbeating. This is a lightweight shared room service, not a dedicated authoritative simulation server: clients can modify their own browser and report arbitrary positions/scores. Do not use it as an anti-cheat or secure economy boundary.

## Script API for game creators

The custom game code receives `game.multiplayer`:

```js
game.multiplayer.onChange(({ players, server, status }) => {
  // players: other active players with id, name, x, y, score
});

// Read the current snapshot, or send custom coordinates/score:
const players = game.multiplayer.players();
game.multiplayer.send({ x: 120, y: 200, score: 5 });
```

The built-in server picker handles create, list, join, leave and heartbeats. Multiplayer updates are throttled to about 11 broadcasts per second per player.
