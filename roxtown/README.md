# RoxTown Carnage

> **Games-site port (2026-12-07):** this folder contains the complete MIT-licensed game from [roxproductions/roxtown-carnage](https://github.com/roxproductions/roxtown-carnage), including its browser client, simulation, voice data and Node.js/WebSocket server. The original MIT notice is preserved in [`LICENSE`](LICENSE). Local integration adds the Games/RatCore badge, a static-host shared-room fallback, and routes for the site's shared engine; the live Node preview can use the game's original authoritative multiplayer server. Voice clips are preserved losslessly in `public/voices.js.gz` and loaded through `public/voices.js` to keep the download small. The site build also includes a Russian voice option with eight expressive generated callouts; the original English audio remains selectable. No GTA2 assets are included.

## Latest browser update

- The start screen now has one **PLAY** button: it automatically joins an active city or creates a default medium city with no islands or bots; if a multiplayer transport is unavailable, it falls back to solo play.
- The procedural army base now has two full hangars, a utility-truck pad, and four guard posts with patrol waypoints restricted to clear paved yard cells. Cars use eased steering, and steering state is included in network snapshots; the camera and touch controls also relayout for screen-orientation changes, while bridge parapets and base fences use raised projected geometry.
- Nearby civilian pedestrians now occasionally murmur at low volume; chatter is spatialized, skips cops, panicked people, gangs, armed NPCs and swimmers, and pauses during menus and fights.
- The pause menu has a persistent **ANNOUNCER: ON/OFF** setting. A brief first-match notice points to it. Story starts and mission completions now use the existing announcer clips, with a restrained radio-style filter and soft saturation; recorded English and existing Russian clips are serialized so lines do not overlap. There is no browser text-to-speech fallback, and the Russian voice pack described below is existing work.
- Fullscreen is requested synchronously from the player's Play/menu gesture before asynchronous room discovery. If a mobile browser blocks it, open the in-game menu and tap **FULL SCREEN**; browser keyboard locking remains best-effort and Escape can leave fullscreen.
- The UI language picker offers English, Russian and 18 other Slavic-script/variety IDs. English and 12 locale packs have direct interface strings, including core race/fight notices, host/network status, bot skill labels and scoreboard labels; Serbian Latin, Montenegrin, Upper/Lower Sorbian, Rusyn, Kashubian and Silesian currently use the closest available base pack and still need native-speaker review. The choice is remembered in local storage.
- The default game is **free roam** with no match timer; the existing frag/time deathmatch is retained and can be enabled on the Node server with `MODE=deathmatch`. Story is an optional, room-wide three-mission co-op chain—find the safehouse, get a fresh paint job at a chop shop, then recruit a gang member. Either online player can advance or complete the shared objective; mission state is carried with the existing room handoff. A short cinematic leads into it: use **START STORY** or **FREE ROAM**, or press Esc to skip the intro.
- Press **G** or use **CITY MAP** for an overview of streets, waterways, the co-op players and active mission targets; **G** or Esc closes it. On phones and short landscape screens the map opens centered on you at 150% and uses the available height; use **+ / −** and drag to zoom/pan. The map frame now fits the actual canvas in wide Telegram views, keeping the zoom controls attached to the map instead of marooned at the far edge of a blank panel. To reduce visual clutter, close zoom keeps labels for you, mission targets and your own markers; zoom out to reveal store and friend names plus the Port Meridian overview label. The camera starts 15% closer than before; camera zoom can be changed with **+ / −**, the mouse wheel, or on-screen controls and is remembered in this browser. The mobile MENU control has moved slightly.
- The city keeps its forest and marsh outskirts with tree collisions and terrain handling. Waterfront road ends now read as designed termini, with stop bars and reflective barricade caps; bridge crossings and optional jump ramps remain. On two-river maps, the side channel now joins the main canal between streets, leaving a real bridge on the nearest crossing instead of an exposed road end. Weapon pickups—including vehicle-weapon crates—no longer spawn on city streets; health, armour and power-up pickups remain. Guns are bought at the GUN SHOP, while chop shops remain special points for vehicle weapons. Spawn/safehouse placement is restricted to the walkable connected city.
- The GTR extension adds a seeded eastern annex of fields, marsh, forest and villages. A second, separate island now holds **Port Meridian**: a dense procedural street grid and city blocks connected to the annex by a long, marked causeway. The original RoxTown footprint and city RNG stream remain stable; shoreline lots are replaced without reshuffling unrelated city features, and AI traffic stays on asphalt except while passing.
- A deterministic street-detail pass adds manhole covers, curb drains and patched asphalt to straight road segments plus scraps and crushed cans on sidewalks, avoiding bridges, intersections, ramps and waterfront termini without consuming the city RNG stream.
- City Map now offers courier runs, taxi shifts and roadside-mechanic call-outs. Nearby players can request/accept shared rides; waves and high-fives are available in the player list, with high-fives rewarding both players. The artifact relay carries job and passenger snapshots. During host handoff the courier destination/timer is restored; taxi/mechanic work and passenger seats are cleared because the fresh world rebuilds cars and player IDs.
- **RALLY, GT COUPE, ROADSTER and OFF-ROADER** (car indices 15–18) have dedicated top-down silhouettes and detail passes matching the existing vehicle renderer; stable indices and handling/physics are preserved.
- GitHub Pages and other static frontends now join the same public Supabase Realtime room by default. One elected player's browser runs the city, and Realtime relays presence/snapshots across frontend origins; the Node/WSS transport remains available as a server-authoritative alternative.
- `npm test` checks the 20 UI locales, the shared co-op mission chain, both game modes, pickup scope, connected maps and road-end markers, deterministic road surfaces and street details, smooth road-only vehicle routing, world-save/reload, mocked cross-origin Realtime-room presence and host snapshots, an artifact-room relay with extended jobs/shared rides/social actions, courier-job carry and passenger cleanup on host handover, the Telegram bot adapter (mocked API), plus real WebSocket clients covering actions, snapshots, disconnect and return against a local RoxTown server. `npm run build:artifact` builds the self-contained artifact including the story module and existing English/Russian voice assets; `npm run build:realtime` rebuilds the small browser Realtime SDK bundle.

### Multiplayer transport and static hosting

RoxTown supports three transports:

- **Static shared room (default for GitHub Pages):** `public/server-config.js` supplies a public Supabase project URL, publishable key and fixed `roxtown-public-city-v1` topic. All static copies using that config join the same room even when their page origins differ. One elected player's browser runs the simulation; Supabase Realtime relays presence, inputs and compact snapshots, and the existing handoff logic elects a replacement host if that page leaves. Temporary mobile/background disconnects keep the SDK reconnect loop alive; returning online or foreground prompts an immediate retry. Presence writes are coalesced to about six or seven per second per player, serialized to avoid stacking slow requests, and backed off after errors. A closed channel is replaced automatically. The game shows a localized non-blocking reconnect notice, then a persistent warning after two minutes, but leaves recovery running so a late reconnect can restore the match and clear the warning. No service-role key, bot token or private credential is shipped to the browser. This is peer-hosted casual multiplayer, not an anti-cheat boundary: the elected browser is trusted with the simulation and a malicious host can cheat. If Realtime cannot connect initially, Play falls back to solo.
- **Node/WSS authority:** a Node-hosted page uses its local server by default. Static frontend mirrors can set the same public `window.CC_GAME_SERVER_URL = 'wss://…'` to connect to one shared Node authority instead of the browser room. This keeps simulation and validation on the server and is the preferred option for larger groups or lower latency; see [Hosting it for friends over the internet](#hosting-it-for-friends-over-the-internet).
- **Artifact room:** the published artifact can keep using its built-in `claude.use('room')` capability; that adapter is unchanged.

A static page without the Realtime settings, an artifact room, or a Node WebSocket server still runs solo. Multiple frontend domains can share one configured WSS authority, but separate `node server.js` processes still simulate separate cities; neither the public Realtime browser room nor a load balancer makes independent Node simulations into a distributed cluster.

A top-down multiplayer crime sandbox for the browser, in the spirit of GTA2's deathmatch: overhead camera with leaning buildings, car-jacking, crates, frags and a lot of explosions. Play it with friends over a small Node.js server, or alone against bots. All art and sound effects are generated in code; the only external runtime assets are the generated voice clips. The optional Telegram bot opens the HTTPS game through Telegram's Web App button without loading a third-party client script.

![RoxTown Carnage: a bus with a mounted gun downtown, bots fighting in the street](docs/screenshot.png)

**Features at a glance:** free roam by default, with an optional three-mission co-op story and legacy deathmatch mode · city map and adjustable camera zoom · bots (five skill levels) · car-jacking, even mid-jump · cars with mounted guns, oil and mines; deliberate waterfront road ends and ramps · helicopters, a tank, speedboats with miniguns and fire trucks · police with a wanted level · a two-lap race mode · car fist fights that spill into street brawls for up to six · a public leaderboard · secret chop shops · gang members you pick up with the horn · a car radio · original English voices plus the existing Russian callout pack · day and night. Everything is listed under [What's in it](#whats-in-it).

## Run it

You need Node.js 18 or newer.

```bash
npm install
npm start
```

Open `http://localhost:8080`. Friends on your network join via `http://<your-ip>:8080`. To play over the internet, forward TCP port 8080 on your router or run it on a VPS. It works behind any HTTPS reverse proxy too (the client switches to `wss://` automatically).

### Hosting it for friends over the internet

The Node server version is generally snappier and more authoritative than the public browser room: everyone talks straight to one Node process over WebSocket, instead of relaying each player's state through Supabase Realtime to the elected player's page. Three ways to host that mode:

- **From your own computer, no router setup:** run `npm start`, then in a second terminal `npx cloudflared tunnel --url http://localhost:8080` (or `brew install cloudflared` / the Windows installer first). It prints a public `https://….trycloudflare.com` link to send to friends. Lag is lowest for you and anyone near you.
- **A small cloud server** (Hetzner, DigitalOcean, Fly.io, Render, Railway…): any Node 18+ host with WebSockets. Copy the folder, `npm install`, `npm start` (it listens on `PORT`, default 8080). Pick a region close to the players: for Sweden, Stockholm or Frankfurt.
- **cPanel web hosting with "Setup Node.js App":** upload and extract the folder outside `public_html`, create a Node.js app (Node 18+, startup file `server.js`, application root = that folder, URL = a subdomain or a path like `/roxtown`), press *Run NPM Install*, then *Restart*. The game works at the site root or under a sub-folder. On hosts that run Node apps through CloudLinux Passenger (DirectAdmin, many cPanel hosts), the panel writes an `.htaccess` into the app folder; it's lost if the folder is deleted or replaced, and the game URL then answers 403 Forbidden. `.htaccess.example` shows what it looks like: copy it to `.htaccess` with your own paths (the panel shows them). To update, copy the new files over the old ones (keep `.htaccess`) and click *Restart*. The start screen shows the version number, so you can see the update arrived. If the page stays on CONNECTING…, the host isn't passing WebSockets through: ask them to enable WebSockets for Node.js apps.
- **Same network (LAN party):** `http://<your-ip>:8080`, near-zero lag.

### Persistent map saves and server migration

The Node server writes `world-save.json` atomically. It keeps the current map seed, size, island count, up to 28 chunk-grouped damaged-wall marks, up to 3,000 non-AI vehicles (including purchased-car ownership, position, upgrades and damage), up to 5,000 player profiles, and shared story progress. A save is restored after restart only when its map version, seed and dimensions still match. By default the file lives beside `server.js`; set `WORLD_SAVE_PATH` to a mounted persistent-volume path if the host's application directory is ephemeral. For a one-time move to another machine, stop the old server and copy this file to the new server (or set both to the same mounted file path with only one server process writing it).

Profiles use a cryptographically random 128-bit anonymous browser ID stored in that site's `localStorage`, not the player's display name, transient game ID or room peer. This keeps cash, stats, inventory, weapon selection, safehouse, last position and jail state across reconnects and server restarts in the same browser profile. It is not an account or an identity-verification service: clearing site storage, changing browsers/devices, or using a browser that blocks local storage creates a new profile; there is no account recovery. The server validates the ID format, and players should not share their browser storage.

This is world persistence, not a distributed simulation: one Node process remains authoritative. Parked vehicles and player-owned vehicles are restored at their saved positions; transient AI traffic, NPCs and live connections are rebuilt. Purchased cars are protected from abandoned-car cleanup. Another player can still hotwire one by pressing Enter four times; the owner gets a private map pointer to a stolen car and can dismiss it with ×. The separate artifact-room host handoff still carries scores, cash, story progress, home/jail state, courier destinations and wall damage, but it rebuilds cars and NPCs; taxi/mechanic jobs and shared-ride passenger seats are cleared there.

## Play it as a claude.ai artifact (no server)

`node build-artifact.js` builds `dist/crosstown-artifact.html`, a single self-contained page. Published as an artifact with the `room` capability, it runs the whole game in the browser:

- **Online room:** everyone with the artifact open shares one city. The first player's page runs the game (the host). The others send their inputs through room presence and draw the host's snapshots, compressed to fit the 4 KiB presence limit. If the host leaves or hides their tab, another player takes over, keeping scores, cash, story progress, map seed/options and damaged-wall state. Courier destinations survive; vehicle-bound jobs and passenger seats are cleared while moving cars and NPCs are rebuilt.
- **Solo:** you against bots, entirely in your page. Used automatically when online play isn't available, for example through a public link.

The start screen has one **PLAY** button and no map/settings selectors. It automatically joins a running city; when none is active, the first elected room host creates a medium city with no islands or bots (bot skill defaults to 3). A static page with the Realtime config joins the shared public room; if that service is unavailable, it falls back to solo play. On a Node server, set `MAP_SIZE`, `ISLANDS` and `BOTS` in the server environment when you want different startup defaults; players can change bot count from the in-game Esc menu. If a room host leaves, another player starts a fresh instance of the same seeded city; scores, story, courier task and damaged-wall state carry over, but players respawn and moving vehicles/NPCs are rebuilt.

The server version is still the better choice for larger groups or players far apart, because each artifact player's moves have to go through the host's page. To keep it smooth anyway, your own movement and gunfire react instantly on your screen; every update you send carries your last two seconds of keys (run-length encoded), so a slow relay loses none; while your keys are on their way the host keeps doing what you were doing and then catches up without running ahead of your screen; and each player's page measures how evenly the host's updates arrive and buffers just enough to draw everyone else without stutter. On top of that the host lag-compensates people on foot: each page measures how old the cars on its screen are compared to the moment the host plays its keys, and the host checks that player against where the cars were on their screen (each car remembers its last second). So a jump timed to what you see clears the car, even if your screen is half a second behind the host. Gunfire works the same way: the host checks your bullets against where the other players, people and cars were on your screen (up to 0.7 s back), and everyone else's muzzle flashes, tracers, hits and explosions are played at the moment the world on your screen reaches them, so they come out of the gun as it's drawn.

## Server options (environment variables)

The start screen has one **PLAY** button. It joins an active city, or starts an empty server's configured city when nobody is playing; the default is a medium map, no islands and no bots. The current client no longer exposes map or bot selectors, but the server environment variables below still configure startup defaults. A static host with the shared Realtime config uses the browser room; if no room transport is configured, Play starts solo mode.


| Variable | Default | What it does |
|---|---|---|
| `PORT` | `8080` | HTTP/WebSocket port |
| `WORLD_SAVE_PATH` | `world-save.json` beside `server.js` | Optional persistent save-file path; use a writable mounted volume when the app directory is ephemeral |
| `MODE` | `free-roam` | `free-roam` (default, un-timed) or `deathmatch` (legacy frag/time match) |
| `BOTS` | `0` | How many bots play while at least one person is in (`0` = no bots; change it in the game from the Esc menu) |
| `FRAGS` | `10` | Frag limit when `MODE=deathmatch` |
| `MINUTES` | `10` | Time limit when `MODE=deathmatch` |
| `SEED` | random | City layout seed (same seed = same city) |
| `MAP_SIZE` | `medium` | `small`, `medium` or `large` city |
| `ISLANDS` | `0` | `1` or `2` parts of the city cut off by rivers, reachable only over bridges |
| `TRAFFIC` | by map size | Number of moving traffic cars around the players (7 / 11 / 16; `0` = none) |
| `POLICE` | on | `0` starts matches with the police switched off |
| `ARSENAL` | off | `1` = everyone spawns with every weapon |
| `IDLE` | `60` | Seconds without touching anything before a player is sent back to the start page; `0` never |
| `LAG` | `0` | Simulated one-way latency in ms, for testing netcode |
| `ALERTS` | on | `0` turns off phone alerts (see below) |
| `ALERT_URL` | Worms Rox! relay | Where to send the "someone is playing" ping (`?game=gta&name=…` is added) |

Example: `BOTS=6 FRAGS=30 SEED=4242 MAP_SIZE=large ISLANDS=2 npm start`

**Phone alerts:** when someone joins an empty city, the server pings the Worms Rox! relay, which sends a push notification through [ntfy](https://ntfy.sh) to everyone subscribed to the topic `roxtown-carnage` (Worms Rox! uses `worms-rox`) in the free ntfy app. The start screen tells players the topic names. To test, open the game with `?testntfy` on the address (e.g. `…/games/roxtown/?testntfy`): joining then sends an alert straight away, skipping the 15-minute wait (the relay still allows only one test alert every 20 seconds). There's at most one alert every 15 minutes. Only the Node server sends alerts, not the claude.ai artifact.

**Telegram Mini App and in-chat info buttons:** the live bot `@GrandTheftRat_bot` is connected to the Supabase Edge Function `gtr-bot` and opens RoxTown at `https://m98978672-boop.github.io/games/roxtown/`. Its webhook is authenticated with the Telegram secret-token header; the private-chat `/start` and `/play` menu contains **Play RoxTown**, **About**, **How to play**, and **Controls** buttons. `/info`, `/controls`, and `/help` open the same English/Russian help pages directly in chat. The function source is in `supabase/functions/gtr-bot/`; the Telegram token and `ROXTOWN_WEBHOOK_SECRET` stay in Supabase secrets, not in Git. Its `setup` route is POST-only and requires that secret in the `x-roxtown-setup-secret` header. When redeploying, keep `verify_jwt=false` for Telegram delivery; the handler validates Telegram's secret header itself. The setup uses `drop_pending_updates: false`.

To redeploy from the Supabase CLI and reapply the safe, authenticated Bot API setup, keep the `ROXTOWN_WEBHOOK_SECRET` in a protected shell environment variable (never in the URL or Git):

```bash
supabase functions deploy gtr-bot --project-ref cuhfnzgytndyntpbnbda --no-verify-jwt
curl --fail --silent --show-error -X POST \
  'https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/gtr-bot?action=setup' \
  -H "x-roxtown-setup-secret: ${ROXTOWN_WEBHOOK_SECRET}" \
  -H 'content-type: application/json' -d '{}'
```

The bot currently opens `https://m98978672-boop.github.io/games/roxtown/`, which now joins the shared Supabase Realtime browser room by default; no Telegram menu or webhook change is needed for that mode. For a server-authoritative city shared by several frontend domains, set `window.CC_GAME_SERVER_URL` in `public/server-config.js` to one always-on Node authority's public `wss://` URL and use that same endpoint in every frontend. The optional `CC_GAME_SERVER_HTTP_URL` can point at its HTTPS origin if the lobby endpoint is exposed separately; otherwise it is inferred from the WSS host. This keeps the game assets on GitHub Pages while Telegram/browser clients join the same Node process. Changing only this WSS setting does not require changing the Telegram menu or Supabase secrets. Independent Node processes still do not share one simulation. If instead the bot should open the Node-hosted page directly, set `ROXTOWN_GAME_URL` to its public HTTPS URL and reapply the protected setup; BotFather's Mini App domain must match that page's host. Do not run the polling bot below with this webhook bot or use the same token for a second poller.

**Scaling and cross-server visibility:** `server.js` owns one in-memory authoritative city per Node process. Multiple frontend domains can share players by connecting to the same WSS endpoint, but starting several independent `node server.js` processes creates separate cities; a load balancer alone will not make those simulations share players. For this codebase, one always-on authoritative Node process plus any number of static frontend mirrors is the safest working design. A true multi-process game cluster would need WebSocket gateways plus a shared broker such as Redis/Valkey or NATS and one authoritative simulation coordinator per shared world; that distributed game-server layer is not implemented yet.

**Optional Node.js poller for a separate bot token:** if you deliberately want an independent bot instead, set its Mini App domain with @BotFather (`/setdomain`; for GitHub Pages use `m98978672-boop.github.io`), then run this poller on an always-on Node.js 18+ host. Configure `TELEGRAM_BOT_TOKEN` as a host secret and `TELEGRAM_GAME_URL` as the public HTTPS game URL:

```bash
TELEGRAM_BOT_TOKEN='set-this-in-your-host-secret-store' TELEGRAM_GAME_URL='https://m98978672-boop.github.io/games/roxtown/' npm run telegram:bot
```

The game page does not load Telegram-hosted JavaScript or use Telegram profile data as an account identity. Store bot tokens only in a secret store or process environment—never in chat, client files, or Git. The poller checks for an existing webhook and fails closed rather than deleting it; it only launches the Mini App, while the game's configured Realtime room or Node transport carries multiplayer.

## Controls

GTA2-style layout:

| Key | Action |
|---|---|
| Arrow keys | Move (Left/Right turn, Up walks forward) / drive |
| Ctrl | Fire (on a Mac, Option also fires, because Ctrl+arrows switches desktops) |
| Space | Jump on foot (over cars, onto their roofs; not while you're being shot) / handbrake in a car |
| Y / Q | Accept / turn down a fist fight when you're offered one |
| Tab | On foot, or in a car without a turret: a burp, a fart or a taunt, for everyone nearby to hear |
| Enter | Get in or out of a car. Occupied cars get car-jacked, even in the middle of a jump |
| H | Horn. Next to gang members, it picks them up for your crew |
| Z / X | Previous / next weapon. In a car with mounted weapons, one list: the car's weapons first, then your own (Ctrl does nothing while one of your own is picked; it's the gun in your hand when you get out) |
| N | Time of day: day, night, or day + night cycle |
| G | Open or close the city map (Esc also closes it) |
| + / − | Zoom camera in / out (mouse wheel and on-screen buttons work too) |
| R | Next radio station (in a car) |
| K | Radio on/off |
| Tab + ← → | Turn the turret on the tank, boat, or fire truck: hold Tab and the arrows swing the gun round instead of steering |
| Shift | Road-centering and automatic braking in supported road cars; the same control is available on touch screens |
| Esc | Menu: players and frags, sound, radio, time of day, police on/off, full screen, restart match, quit, FIST FIGHT and STREET BRAWL buttons (challenge the nearest player, wherever they are), Graphics (Auto / Sharp / Fast), volume sliders (master, effects, voices, radio), and a list of all keys including the fist fight moves (Tab or Esc closes it) |
| T | Chat |
| M | Mute |

On phones and tablets, touch controls appear automatically: a joystick bottom left (on foot you walk the way you push it; in a vehicle you push towards where you want to go and it steers and drives there, pull it back to reverse), buttons for FIRE, JUMP, CAR, the horn and weapons, plus on-screen CITY MAP and zoom controls. In a supported road car, the context-sensitive TURRET/ASSIST button enables lane-centering and collision braking; in the tank, boat, or fire truck it switches the joystick to turret aiming.

## What's in it

- **Co-op story:** one shared mission state across the online room, with three connected objectives and progress preserved on a room host handoff; either player can start the next objective or complete it for the team
- **City map and camera zoom:** open the generated street map with G, see friends and current story targets, and zoom in or out with + / −, the mouse wheel or touch buttons
- **Weapons:** pistol (one shot per press of Ctrl: tap it for each shot), dual pistols, machine gun, shotgun, electro gun (chains between targets), flamethrower (sets people and cars alight), rocket launcher, grenades and molotovs. Free-roam players start with fists and buy all nine guns for cash at the GUN SHOP; the legacy deathmatch keeps its starting pistol.
- **Fists:** when you're out of ammo (or pick them with Z/X) you fight with your bare fists: one punch per tap (a slower one every 0.6 s if you hold Ctrl). A pedestrian takes 4 punches, a player 12
- **Car-jacking** throws the driver out next to their car without running them over
- **Vehicle weapons:** vehicle machine gun, oil slicks (gone after 30 seconds) and car mines (both drop as fast as you press fire). They no longer appear in road crates: get them at the secret chop shops, special points around the city. The ramps at some waterfront dead ends remain and launch a car automatically when hit at speed. Land on another car and it's nearly wrecked, but still drives
- **Hidden helicopters:** two or three (by map size) sit on helipads on top of 7-storey buildings, taller than anything else in town, so no amount of roof-jumping gets you there (other roofs have decoy helipads). Somewhere at the foot of each one, usually round the back, is a trampoline: walk onto it facing the building and it throws you up onto the roof (no fall damage if you miss). Get in and it takes off: fly anywhere over the city, Ctrl fires missiles that streak down onto the street ahead. After the 10th missile it goes down in a spin onto the nearest street and you crawl out of the wreck. A minute later a new one is back on its pad. Enter while flying lands it (on a roof or the street) and lets you out A rocket that flies through a helicopter in the air (where you see it on your screen, or right under it) brings it down in flames and kills the pilot.
- **Fullscreen:** on by default (SCREEN on the start page). In fullscreen the game locks the keyboard, so Chrome and Edge pass their own shortcuts (Ctrl/Cmd+W, T, N, Esc and so on) to the game instead of closing tabs; hold Esc to leave fullscreen. Ctrl, Cmd and Alt combinations that reach the page are blocked in a window too. Shortcuts of the operating system itself (on a Mac, Ctrl+arrows switches desktops) can't be blocked by a web page: turn those off in System Settings, Keyboard Shortcuts, Mission Control.
- **Police on the water:** cops who follow you into the water swim (slowly, and they can't shoot while swimming). Wanted and out in a boat, and a police boat comes out from the open sea with its lights flashing: it follows you over the water and opens up with its turret minigun in short bursts when it's close. Lose your wanted level, or get back on land, and it heads off. You can steal it, too.
- **Start page:** just a name (your colour is picked at random each time), fullscreen or window, and the city options when you're the first one in. If a game is already going, a JOIN CURRENT GAME button sits right under the name instead. The controls are under INFO.
- **Idle players:** a minute without touching a key or the screen and you're sent back to the start page (with a note saying why), so a forgotten tab doesn't hold a city open or keep the bots busy.
- **Race mode:** every city has one chequered race flag on a road somewhere. Touch it (on foot or driving) and everyone is in a race: all racers are put on foot on the start line, with a fast car for each parked just behind, held there through 3-2-1-GO, then two laps through 10 to 14 checkpoints around the city, in order (two of them are buoy gates out at sea and only count in a boat: there's a pit of race boats moored at the nearest shore, so ditch the car, grab a boat, round both buoys, then back to the landing and into a car again), with a chequered start/finish line under a gantry. A big arrow over you points to your next checkpoint, with the distance; the race panel shows your lap, checkpoints and place. The fighting doesn't stop. First home wins 2500 points, the chequered flag and a champagne shower, then it's back to normal and the flag returns 45 seconds later (a race nobody finishes in 7 minutes is called off). Bots race too: on GO they run for a car and drive the course, following the streets from checkpoint to checkpoint (and swapping to a boat at the pit for the one at sea); the higher their skill, the harder they push through the corners. A standings table on the left shows every racer in order, with their lap and checkpoints, and the result once someone wins. Bots driving (racing or hunting) look ahead for walls and cars and slow down for them; the lower their skill, the earlier and more carefully. The race is two laps; the winner gets 2500 points and a frag for every other racer.
- **Health boosts:** points for taking out people on the street add up (10 a pedestrian, 20 for a splat, 30 a cop), and every 100 gives you +25 health (never past 100). Frags, car-jackings and fist-fight wins don't count towards it
- **River jumps:** where a road dead-ends at a river there's sometimes a ramp. Hit it at speed and you fly across; too slow and you're swimming
- **Gang members and your crew** (like GTA2, where gang members climb in when you pull up next to them and sound the horn): a few gang members in green jackets and red bandanas hang around on the pavements. Stop next to them in a car and honk (**H**, or the HORN button on touch screens) and they jump in, as many as the car has seats (up to three; two-seaters take one). While they ride with you they lean out of the windows and shoot at anyone after you: other players, bots, other players' crews and cops on your tail. Get out and they get out too, follow you on foot in a spread-out group and fight beside you; get back in and they climb back in. You can't hurt your crew and they can't hurt you; a ring in your colour marks them, and the HUD shows your crew. If you die, your crew dies with you in the car, or splits up and goes back to the street. Your crew are better shots than the gang members on the street. Shoot a gang member who isn't yours and he shoots back
- **Secret chop shops** (two per city, three in a large one): an unmarked roller door with a graffiti tag in the wall of a low building, oil stains and paint overspray on the pavement in front. Drive in slowly and you come out with a fresh paint job, a random car weapon (vehicle gun, oil slick or car mines, with 50% more ammo than a crate gives) and no wanted level, because the police lost your description. Each shop serves you once a minute
- **GUN SHOP:** buy each on-foot weapon for cash; the listed round/charge count comes with the weapon. Weapons are not lying around the streets. Weapon and pickup icons are shaded side views (steel, wood, glass, polymer), drawn once at high resolution and reused so they stay sharp in the HUD.
- **Power-ups:** health, armour, double damage, invisibility
- **Vehicles:** coupe, speedster, sedan, cab, pickup, box van, city bus, muscle car. Each has its own speed, grip and toughness. Damaged cars smoke, then burn, then explode (chain reactions included). Cars are fairly tough, and once one catches fire you have about five seconds to get out or clear off. Drive into the harbour and you drown, though the first car-width of water along the shore is a grace band where you can still back out
- Jumping (clear a car if you time it, but not while you're being shot: a hit pins you down for a moment; land on roofs and ride along), fists when you run out of ammo, GTA2-style voice callouts for pickups and WASTED
- Car radio: every car has its own station. The server version streams real internet radio (radio-browser.info, SomaFM as backup); the artifact generates its stations in the page because artifacts can't load outside audio
- A sun that moves across the sky during each match, with building, tree, car and player shadows and warm evening light
- Health, armour and power-up pickups can be grabbed while driving; weapon pickups are no longer placed on ordinary city streets
- About one car in five comes with a handling or defence upgrade, shown as a badge over an empty car: Turbo (T), Armour (A) or Sport grip (G). Mounted vehicle weapons come from specialist locations, not random street cars.
- Pedestrians on the pavements: they scatter and scream at gunfire and splat when you hit them (+10 points, +20 for a splat)
- Pedestrians (and cops and gang members) watch out for cars: about half the time they see one coming and sidestep out of its way, and a car crawling along only shoves them aside
- Police, as in GTA2 (switch them off in the Esc menu): killing pedestrians or hurting cops raises your wanted level (up to 4 stars). At one star the cops try to arrest you (BUSTED), at two or more they shoot. A cop who reaches your car while it's slow pulls you out: you then have two seconds to run before you're BUSTED, or get back into your car and you fight the cop for it, fist fight style (win and you keep the car, lose and you're busted). Invisibility hides you from them: they go to where they last saw you and lose interest. Police response scales to as many as four increasingly fast-response cops, each arriving in a police car with lights and siren (which you can steal). Stay out of sight long enough and they lose interest. They still stop for breath now and then, but react quickly, lead a moving target and hit fairly often
- **The tank:** every city has one, parked somewhere in the streets. It's slow but very tough (about eight cars' worth), Ctrl fires a cannon shell (one a second) wherever the turret points (hold Tab and use ← → to turn it) that explodes on whatever it hits, and driving into a car crushes it. Once wrecked, a new tank turns up in its spot 45 seconds later, out of sight
- **Speedboats:** two to four (by map size) are moored along the water's edge, and the city has a wide stretch of open sea all round it to take them out on. They only go on water, including under the bridges, and have a minigun on a turret at the bow (Ctrl fires; hold Tab and use ← → to turn it) that never runs out. Get out near the shore and you hop onto land; get out in open water and you swim. A lost boat is back at its mooring 30 seconds later
- **Fire trucks:** when a car catches fire, a fire truck comes with its siren on, from out of sight, up the road. It parks and hoses the car down with its water cannon until the fire is out, then drives off. While a truck is on its way an empty burning car smoulders instead of blowing up (for 25 seconds at most); if someone's still inside, they have the usual five seconds. The jet knocks people over and puts out anyone on fire. Steal the truck and Ctrl fires the water cannon yourself
- **Islands, bridges and waterfront ends:** with one island a river cuts off the east of the city; with two, a second river also cuts off the south-west. The safe crossings are bridges with railings (drive or run across), and every spawn and the story safehouse are placed on the connected walkable city. Waterfront streets end deliberately at the water with stop bars and reflective caps; selected ends have a ramp that launches a car at speed, but there is no car-jump pickup.
- **Car fist fight:** steal the same car back and forth with someone (the third steal between the same two players within 30 seconds) and you're both offered a fight: press **Y** (or FIGHT) to accept, **Q** (or WALK AWAY) to turn it down. Only if you both say yes within 8 seconds do you drop everything for a Mortal Kombat style fist fight over it. Best of three rounds with health bars, a round clock, combos and special moves, then FINISH HIM and a finishing move. The winner drives off in the car and gets the frag; the loser is wasted. Nobody can hurt either fighter while it lasts, and everyone else sees a brawl cloud by the car. Bots join in too: now and then one pulls you out of a slow car and sits in it, and a bot you pull out of a car wants it back
- **Street brawl:** if someone else walks up to a fist fight (a car fight or a fight with a cop), it spills out into the street: a top-down brawl in a chalk ring with a crowd round it, everyone for themselves, and anyone on foot who walks in joins, up to six. Punch (three in a row is a haymaker that floors them), kick, block and grab-and-throw (a thrown body bowls people over and dents the car). Nobody can keep you stunned: three hits in a row and you break free for a moment. Standing still turns you to face the nearest fighter. Last one standing gets the car; knock out a cop and you get the heat. You can also start a fist fight or a brawl any time from the Esc menu
- **Traffic:** civilian cars drive around the players, keep to the right-hand lane, turn at junctions, U-turn at dead ends, go round parked cars, and stop and honk if you stand in the road. Pull the driver out and the car is yours; shoot it up and the driver bails out and runs. Getting hit by traffic doesn't cost you a frag
- **Abandoned cars** fade out a minute after their driver left them (wrecks clear after 30 seconds). Cars still parked where the city put them stay, and a fresh one turns up out of sight to keep the streets full
- Running people over, car-jacking, skid marks, blood and scorch marks that fade away after about 30 seconds, district names as you cross town
- Free-roam by default, with frag-limit/time-limit deathmatch retained as an opt-in mode (`MODE=deathmatch`), plus kill feed, chat and pathfinding bots
- **Bots drive too:** now and then a bot takes a car (an empty one, or it jacks some traffic) and hunts someone down, trying to run them over and using the car's guns, oil and mines when it has them; after half a minute or so, or once the car is wrecked, it gets out. Bots also come back from the dead with a random weapon (machine gun, shotgun, flamethrower, rocket launcher, grenades…) and now and then pick something other than the obvious weapon, so they don't all fight the same way. Higher skill: they go hunting more often. If you drive around near a bot, it's likely to grab a car of its own and chase you, sticking to you while you're in reach
- **Bots:** on the start screen, bots are off (the default) or on (one bot) plus a skill slider: ROOKIE, EASY, STREETWISE, HARD, PSYCHO. Skill sets how fast a bot reacts and rethinks, how well it aims, how far it spots you and how hard its hits land (a bot with a pistol kills a standing target in about 10 s at ROOKIE, 3.5 s at STREETWISE and 2 s at PSYCHO; at every level about half a bot's shots go wide). In the game, the Tab menu has a − / + for how many bots (0 to 8) and the same skill slider; anyone can change them and everyone sees who did When someone is flying a helicopter, bots on foot go and fetch a rocket launcher (the nearest one lying about) and try to shoot it down; keener and better aimed the higher the skill.

## Day, night and animation

Pick DAY, NIGHT or DAY + NIGHT in the lobby (or press N in game). After dark, the city is lit by street lamps (a few flicker), headlight cones and tail lights, lit windows, beacons on tall buildings, muzzle flashes, explosions, fire and electro bolts. Lamps and headlights fade on at sunset instead of switching on.

Animation eases everywhere: cars lean on their suspension and show steering front tyres; doors swing open and shut and people step in and out; walking eases in and out; jumps squash and stretch; bodies fall and blood spreads; crates pop in and out; HUD messages, the score and the weapon icon animate.

The lighting and animation ideas were inspired by [GTA2 RTX Remix (Upgraded)](https://github.com/kirmm3la/gta2-rtx-remix-upgraded) (MIT); RoxTown's code is its own and uses no GTA2 assets.

## Fist fight moves

Directions are relative to the way you face (forward = towards your opponent). On phones, FIRE punches and JUMP kicks.

| Input | Move |
|---|---|
| Ctrl | Punch (a high jab: it goes over a crouching opponent) |
| Space | Kick |
| ↑ / ↓ | Jump (Space in the air for a flying kick) / crouch |
| Hold back | Block (hold back + down to block a sweep) |
| ↓ + Ctrl | Uppercut (knocks down) |
| ↓ + Space | Sweep (knocks down, blocked only crouching) |
| back, forward, Ctrl | Hubcap toss (thrown, duck under it) |
| forward, forward, Space | Flying knee |
| ↓, back, Space | Spin heel |

Hits that land while the other fighter is still reeling count as a combo, and each hit after the second does extra damage. Named combos do extra damage and knock down: **Street combo** (punch, punch, kick), **Carjacker combo** (punch, kick, uppercut) and **Road rage** (kick, kick, spin heel).

The fight reacts instantly for both fighters, online too: each fighter's page runs the fight itself from the game's latest state plus the keys pressed since (`shared/fight.js` is deterministic, so the replay matches the game exactly). The opponent's moves arrive with the network delay and the fight is quickly re-run when they do, rollback-style, like modern fighting games.

Finishing moves, only when FINISH HIM is on screen:

| Input | Fatality |
|---|---|
| back, back, Space | **Car crush** (any distance): the car you were fighting over falls on them |
| ↓, ↑, Ctrl | **Sky high** (up close): an uppercut into orbit |
| forward, back, forward, Ctrl | **Fire starter** (mid range): one molotov |

## Sound and voices

Everyone talks like they're from the American Deep South: a Texas rodeo announcer, a Georgia sheriff and ten people on the street (a Texas rancher, a Georgia belle, an Alabama good ol' boy, a Tennessee granny, a Cajun, a Kentucky moonshiner, a Mississippi preacher, an Arkansas trucker, a South Carolina kid and a Florida fisherman). Half of them blow their top; the other half stay laid-back whatever happens.

Volume sliders for everything, sound effects, voices and the car radio are in the Esc menu; the radio starts at 30%.

The announcer uses existing recorded clips with a restrained band-pass and soft-saturation radio edge. Co-op story starts and completions reuse those clips; the audio gate still allows only one recorded voice at a time.

All sound effects are synthesised in the browser. Gunshots are rendered sample by sample when the page starts (four variants per gun, pitch-varied on playback): a supersonic crack, a muzzle blast through a closing filter, a low boom, soft clipping, slap-back echoes off the street walls and a rolling city echo, plus each gun's mechanics (pistol slide, machine-gun bolt, the heavier car gun, the shotgun's pump) and now and then a spent casing tinkling on the tarmac. The rest is synthesised live: explosions and crashes, a city-street reverb, stereo panning and distance muffling, an engine that shifts through gears, continuous tyre screech and footsteps. The original English voice bank uses the American Southern cast generated by `tools/make_southern_voices.py`: the announcer, police, and people on the street each have distinct voice clips. They are short clips in `public/voices.js.gz`, loaded through `public/voices.js` and regenerated by the scripts in `tools/`. The clip voices were designed with [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) VoiceDesign (Apache 2.0) and spoken by [Chatterbox TTS](https://github.com/resemble-ai/chatterbox) (Resemble AI, MIT); the clips carry Chatterbox's inaudible AI watermark. The complete original generated data is kept byte-for-byte inside the gzip file. The Russian dub is selected by default in the website port: eight generated MP3 callouts cover race starts, wins, police warnings and street reactions with energetic, urgent, angry, frightened, sarcastic and calm delivery. The Russian clips are AI-generated speech, not actor recordings. For lines without a matching Russian recording, the game uses the existing English clip; it never synthesizes speech through the browser. Gameplay voice lines and the Russian preview are serialized to prevent overlap. Press Esc in-game to switch the voice language or preview the eight Russian lines.

## How it works

- `shared/game.js` is the whole simulation, used by the server, the solo page and the room host. `shared/fight.js` is the fist fight, which `game.js` runs.
- `server.js` runs it at 60 Hz, authoritative over physics, damage, pickups and bots, and sends snapshots at 30 Hz, only including cars and projectiles near each player.
- `shared/shared.js` is loaded by both sides. It holds the seeded city generator, tables, and the ped and car physics.
- `public/client.js` predicts your own movement with the same physics code and reconciles with the server, so steering feels instant even with latency. Other players are interpolated.

## If players get disconnected

The game reconnects by itself (up to six tries over about 20 seconds) before it shows the RECONNECT button; you come back into the same city as a new arrival. The server pings every player every 15 seconds, which keeps proxies from closing quiet connections, and drops players whose connection died without closing.

**Updating the server:** under Passenger (cPanel's "Setup Node.js App") the server restarts by itself about 15 seconds after its code changes on disk, so uploading a new zip is enough; players see GAME UPDATED, reconnect, and are told to reload the page. Elsewhere set `AUTO_RESTART=1` with something that starts it again (pm2, systemd), or `AUTO_RESTART=0` to turn it off. If the server and the page ever run different versions, a red bar at the top of the screen says so.

**For the owner:** a few private pages need the key in `log-key.txt` (made up at first start; not in git): `log?k=KEY` lists who played and when, and `errors?k=KEY` shows server problems and JavaScript errors from players' browsers, grouped, with what the player was doing, newer versions first, NEW since you last looked, and restarts squashed into one line. A brand-new kind of error (or a server crash) sends a push to the private ntfy topic in `error-alert-topic.txt`. The server also times its own work: a minute with stutters goes into the error log, and `city` shows the latest numbers. `leaders` is the public leaderboard (kills, deaths, matches, fights, races) shown on the start page.

To find out why a drop happened, look at `errors.log` next to `server.js` on the host: every server start is written there (`server started (pid …)`), and so is any error in the game. A new `server started` line at the time of a drop means the host restarted the app (CloudLinux/Passenger restarts or memory limits); an error line means a bug, and the game now keeps running past it. No new line means the connection itself dropped (Wi-Fi, mobile data, the browser putting a background tab to sleep). `GET city` also reports `up`, the seconds since the server started.

## Project layout

| Path | What it is |
|---|---|
| `server.js` | The Node server: serves the page, runs the game, talks to players over WebSockets (compressed), leaderboard, play log |
| `errlog.js` | The error log: browser error reports, the grouped errors page and the error alerts |
| `shared/shared.js` | The city generator, physics and constants, used by the server and the browser |
| `shared/game.js` | The game itself: players, bots, cars, weapons, police, races, crews (runs on the server, or in the host's browser in the artifact) |
| `shared/fight.js` | The car fist fight (the side-on brawl after a car-jacking); the top-down street brawl is in `game.js` |
| `public/client.js` | The browser side: drawing, sound, prediction, HUD, controls |
| `public/room.js` | The claude.ai artifact version: lobby, host election and the compressed room transport |
| `public/index.html` | The page and start screen |
| `public/voices.js` | Small browser loader for the losslessly compressed voice clips |
| `public/voices.js.gz` | Complete original generated English voice data |
| `public/voices-ru.js` | Russian announcer and character line localization plus the eight-clip map |
| `public/ru-*.mp3` | Eight expressive Russian voiceover clips |
| `tools/` | The scripts that generate the original English voices |
| `build-artifact.js` | Builds the single-file artifact into `dist/` |

## Credits and licenses

The code is MIT licensed (see `LICENSE`).

The voice clips in `public/voices.js.gz` were generated with text-to-speech and are not covered by the MIT license:

- Every character's voice was designed from a written description with [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) VoiceDesign (Apache 2.0), and every line was then spoken in that voice by [Chatterbox TTS](https://github.com/resemble-ai/chatterbox) (Resemble AI, MIT). No real person's voice was used. Chatterbox adds an inaudible watermark marking the audio as AI generated. Made with `tools/make_southern_voices.py` (cast and lines in `tools/southern_lines.py`).

Keep this attribution if you reuse the clips. The server version's car radio streams stations listed by [radio-browser.info](https://www.radio-browser.info/) (SomaFM as a fallback); those streams belong to their stations.

RoxTown Carnage is a fan-made game inspired by Grand Theft Auto 2. It is not affiliated with or endorsed by Rockstar Games or Take-Two Interactive, and it contains none of their code, art or sound.
