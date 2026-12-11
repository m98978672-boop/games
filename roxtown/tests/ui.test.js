'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const gameClientSource = fs.readFileSync(path.join(root, 'public/client.js'), 'utf8');
const gameServerSource = fs.readFileSync(path.join(root, 'shared/game.js'), 'utf8');
assert.doesNotMatch(gameClientSource, /txt\(game\.md === 'free-roam' \? `FRAGS \$\{me\.fr\}`/,
  'the old frag-count row should not sit below the wallet counter');
assert.match(gameClientSource, /case 'k': \{/, 'the client should keep handling player-kill events');
assert.match(gameClientSource, /case 'pk': \{/, 'the client should keep handling NPC-kill events');
assert.match(gameServerSource, /function killPlayer\(q, atk, cause\)/, 'player and bot kill mechanics must remain enabled');
assert.match(gameServerSource, /function killNpc\(n, atk, cause\)/, 'NPC kill mechanics must remain enabled');
assert.match(gameClientSource, /cc_player_identity/, 'a persistent anonymous player key should be saved separately from the typed display name');
assert.match(gameClientSource, /hiddenStolenVehicleMarkers\.add/, 'players should be able to dismiss a stolen-car pointer with its hide control');
const rootHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
for (const page of [rootHtml, html]) {
  assert.match(page, /id="stolen-car-pointer"/, 'both served pages should provide the private lost-vehicle pointer');
  assert.match(page, /id="stolen-car-pointer-hide"[^>]*>×/, 'both lost-vehicle pointers should expose the requested × hide button');
}
const transferContext = {};
vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/world-transfer.js'), 'utf8'), transferContext);
assert.equal(typeof transferContext.WorldTransfer.decodeWallDamage, 'function', 'the browser-loaded transfer codec should expose its API without CommonJS');
const errors = [];
const saved = new Map();
const textNode = { nodeValue: 'JOIN THE CITY', parentElement: { closest: () => null } };
const nameField = { dataset: { i18nPlaceholder: 'Your name' }, placeholder: '' };
const document = {
  documentElement: { lang: '' },
  getElementById: () => null,
  querySelectorAll: (selector) => selector === '[data-i18n-placeholder]' ? [nameField] : [],
  createTreeWalker: () => {
    let visited = false;
    return { nextNode: () => { if (visited) return null; visited = true; return textNode; } };
  },
};
const window = { dispatchEvent() {} };
const context = {
  document,
  NodeFilter: { SHOW_TEXT: 4 },
  window,
  localStorage: {
    getItem: (key) => saved.get(key) || null,
    setItem: (key, value) => saved.set(key, String(value)),
  },
  location: { search: '' },
  navigator: { languages: ['uk-UA'], language: 'uk-UA' },
  URLSearchParams,
  CustomEvent: function CustomEvent() {},
  console: {
    error: (...args) => errors.push(args.join(' ')),
    warn() {},
    log() {},
  },
};

vm.runInNewContext(fs.readFileSync(path.join(root, 'public/i18n.js'), 'utf8'), context, {
  filename: 'public/i18n.js',
});
const i18n = window.CC_I18N;
assert.ok(i18n, 'localization API should be installed');
assert.equal(i18n.language(), 'uk', 'browser locale should select the supported base language');
assert.equal(document.documentElement.lang, 'uk');
assert.equal(textNode.nodeValue, 'УВІЙТИ ДО МІСТА', 'DOM text nodes should be translated on load');
assert.equal(nameField.placeholder, 'Ваше ім’я', 'input placeholders should be translated on load');
assert.equal(i18n.languages.length, 20, 'all supported Slavic locale IDs should be selectable');
assert.deepEqual(
  Array.from(i18n.languages, (language) => language.id),
  ['en', 'ru', 'uk', 'be', 'pl', 'cs', 'sk', 'bg', 'mk', 'sr-Cyrl', 'sr-Latn', 'hr', 'bs', 'sl', 'cnr', 'hsb', 'dsb', 'rue', 'csb', 'szl'],
);
assert.deepEqual(errors, [], 'translation packs must align exactly with their source keys');

const critical = [
  'YOUR NAME',
  'JOIN THE CITY',
  'ANNOUNCER: OFF',
  'FULL SCREEN',
  'Copy invite link',
  'Street-fighter brawls',
  'RESPAWN IN 4',
  'NOBODY FINISHED: RACE OFF',
  'A PUNCH · Z KICK · S BLOCK · X THROW · STAND STILL TO FACE THEM',
  'THE POLICE LOST YOUR DESCRIPTION',
  'GAME UPDATED',
  'ROOKIE',
  'EASY',
  'STREETWISE',
  'HARD',
  'PSYCHO',
  'A PLACE TO START',
  'Find the safehouse marker.',
  'SAFEHOUSE',
  'FRESH PAINT',
  'Drive slowly through any chop shop.',
  'CALL IN A FAVOR',
  'Honk beside a gang member to recruit them.',
  'SHARED STORY PROGRESSION',
  'CITY MAP',
  'CLOSE MAP',
  'MAP',
  'NEARBY PLAYERS',
  'CITY MAP SECTIONS',
  'CURRENT WEAPON',
  'SELECT WEAPON',
  'Tap a weapon or press its key to equip it.',
  'ON FOOT',
  'VEHICLE WEAPONS',
  'NO AMMO',
  'IN CAR',
  'READY',
  'CLOSE',
  'CLOSE CHAT',
  'SEND',
  'Enter to send · Esc to close',
  'No other players nearby.',
  'DISTANCE',
  'FISTS',
  'PISTOL',
  'DUAL PISTOL',
  'MACHINE GUN',
  'SHOTGUN',
  'ELECTRO GUN',
  'FLAMETHROWER',
  'ROCKET LAUNCHER',
  'GRENADES',
  'MOLOTOVS',
  'VEHICLE GUN',
  'OIL SLICK',
  'CAR MINES',
  'CAR JUMP',
  'MISSILES',
  'TANK CANNON',
  'WATER CANNON',
  'CASH',
  'STOLEN CAR POINTER',
  'SHOW STOLEN CAR ON CITY MAP',
  'HIDE CAR POINTER',
  'YOUR CAR WAS STOLEN',
  '{distance} BLOCKS AWAY',
  'YOUR STOLEN CAR',
  'STORE',
  'LEAVE',
  'BUY',
  'REST',
  'FREE',
  'PURCHASE COMPLETE',
  'NOT ENOUGH CASH',
  'ITEM UNAVAILABLE',
  'SAFEHOUSE ALREADY OWNED',
  'NO CLEAR DELIVERY SPOT',
  'MARKET',
  'CLINIC',
  'GUN SHOP',
  'CAR DEALER',
  'SAFEHOUSE',
  'SNACK',
  'MEDKIT',
  'ARMOUR PLATE',
  'FIRST AID KIT',
  'PISTOL AMMO',
  'DUAL PISTOLS',
  'COUPE',
  'SPEEDSTER',
  'APARTMENT',
  'PRESS ENTER TO ENTER',
  'TAP CAR TO ENTER',
  'PRESS 1-4 TO BUY · ENTER OR ESC TO LEAVE',
  'PRESS 1-9 TO BUY · ENTER OR ESC TO LEAVE',
  '160 CHARGES',
  'FUEL',
  '200 FUEL',
  '8 ROCKETS',
  '8 GRENADES',
  '8 MOLOTOVS',
  'ARMY BASE',
  'ARMY GUARD',
  'ZOOM IN',
  'ZOOM OUT',
  'YOU',
  'FRIENDS',
  'MISSION TARGET',
  'CHOP SHOP',
  'GANG MEMBER',
  'NEXT STORY MISSION',
  'City map',
  'Camera zoom',
  'G / ESC TO CLOSE THE MAP',
  'START STORY MISSION',
  'FREE ROAM · NO TIME LIMIT',
  'CITY JOBS',
  'MAKE CASH WITH OTHER PLAYERS',
  'COURIER RUN',
  'TAXI DRIVER',
  'ROADSIDE MECHANIC',
  'COURIER RUN · ₽350',
  'TAXI DRIVER · ₽500',
  'ROADSIDE MECHANIC · ₽600',
  'Choose a shift to earn cash. Taxi and roadside jobs need a car.',
  'City jobs are available in free roam.',
  'CANCEL ACTIVE SHIFT',
  'END SHIFT',
  'CITY JOB',
  'WAITING FOR A PASSENGER',
  'DELIVER THE PACKAGE',
  'RIDE TO THE DROP-OFF',
  'DRIVE YOUR PASSENGER TO THE DROP-OFF',
  'REACH THE SERVICE POINT',
  'ACTIVE SHIFT',
  'TAXI SHIFT ACTIVE · FIND A PASSENGER',
  'SHIFT STARTED · FOLLOW THE CITY MAP TARGET',
  'PASSENGER JOINED · DRIVE TO THE DROP-OFF',
  'SHIFT COMPLETE · +₽{amount}',
  'SHIFT CANCELLED',
  'CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS',
  'COURIER TARGET',
  'TAXI DROP-OFF',
  'MECHANIC CALL-OUT',
  'WAVE',
  'HIGH-FIVE',
  'RIDE',
  'REQUEST SENT',
  'CHALLENGE',
  'INTERACT',
  'Someone is asking to ride with you.',
  'ACCEPT RIDE',
  'DECLINE',
  'A player',
  '{name} is asking to ride with you.',
  'RIDE REQUEST SENT · WAIT FOR THE DRIVER',
  'RIDE ACCEPTED · HOP IN',
  'RIDE REQUEST DECLINED',
  'RIDE REQUEST EXPIRED OR UNAVAILABLE',
  '{name} is riding with you',
  '{name} declined the ride',
  'PLAYER IS TOO FAR AWAY OR BUSY',
  'HIGH-FIVE WITH {name} · +₽25',
  '{name} HIGH-FIVED YOU · +₽25',
  'YOU WAVED AT {name}',
  '{name} WAVED AT YOU',
  'ASSIST',
  'DRIVING ASSIST: centre on roads and auto-brake',
];
for (const language of i18n.languages) {
  i18n.setLanguage(language.id);
  if (language.id !== 'en') {
    for (const source of critical) {
      assert.notEqual(i18n.text(source), source, `${language.id} should translate ${source}`);
    }
  }
}
i18n.setLanguage('en');
assert.equal(textNode.nodeValue, 'JOIN THE CITY', 'language switching should restore the source text');
assert.equal(nameField.placeholder, 'Your name');
assert.equal(i18n.text('unknown future label'), 'unknown future label', 'unknown strings should safely fall back to English');
assert.equal(i18n.setLanguage('zz'), 'en', 'unsupported locale requests should not corrupt the current selection');
assert.equal(saved.get('cc_ui_lang'), 'en', 'language choice should persist locally');

i18n.setLanguage('ru');
assert.equal(i18n.text('BOT'), 'БОТ');
assert.equal(i18n.text('EASY'), 'ЛЁГКИЙ');
assert.equal(i18n.text('CURRENT WEAPON'), 'ТЕКУЩЕЕ ОРУЖИЕ');
assert.equal(i18n.text('NEARBY PLAYERS'), 'ИГРОКИ РЯДОМ');
assert.equal(i18n.text('SELECT WEAPON'), 'ВЫБРАТЬ ОРУЖИЕ');
assert.equal(i18n.text('MENU'), 'МЕНЮ');
assert.equal(i18n.text('CHAT'), 'ЧАТ');
assert.equal(i18n.text('MINIGUN'), 'МИНИГАН');
assert.equal(textNode.nodeValue, 'ВОЙТИ В ГОРОД');
assert.equal(nameField.placeholder, 'Ваше имя');
assert.equal(i18n.text('RESPAWN IN 4'), 'ВОЗРОЖДЕНИЕ ЧЕРЕЗ 4');
assert.equal(i18n.text('RADIO: Rox FM'), 'РАДИО: Rox FM');
assert.equal(i18n.text('running at 72% resolution to keep it smooth'), 'разрешение 72%, чтобы игра не тормозила');
assert.equal(i18n.text('3:21 LEFT · FIRST TO 20 FRAGS'), '3:21 ОСТАЛОСЬ · ДО 20 ФРАГОВ');
assert.equal(i18n.text('BOTS 3 · SKILL EASY'), 'БОТЫ 3 · СЛОЖНОСТЬ EASY');
assert.equal(i18n.text('REX WANTS A FIGHT'), 'REX ВЫЗЫВАЕТ ВАС НА ДРАКУ');
assert.equal(i18n.t('{n} playing now', { n: 2 }), 'ИГРОКОВ СЕЙЧАС: 2');
assert.equal(i18n.t('DISCONNECTED ({code})', { code: 1006 }), 'ОТКЛЮЧЕНО (1006)');
assert.equal(i18n.t('CONNECTION LOST'), 'СОЕДИНЕНИЕ ПОТЕРЯНО', 'the room reconnect fallback should be localized in Russian');
assert.equal(i18n.t('{reason} · RECONNECTING…', { reason: i18n.t('CONNECTION LOST') }),
  'СОЕДИНЕНИЕ ПОТЕРЯНО · ПОВТОРНОЕ ПОДКЛЮЧЕНИЕ…', 'the non-blocking room reconnect notice should remain localized end to end');
assert.equal(i18n.t('IN CUSTODY'), 'ПОД СТРАЖЕЙ', 'custody headings should follow the selected interface language');
assert.equal(i18n.t('POST BAIL · ₽{amount}', { amount: 600 }), 'ЗАПЛАТИТЬ ЗАЛОГ · ₽600', 'the bail control should retain translated text and dynamic price');
assert.equal(i18n.t('SENTENCE · {time} SEC', { time: 12 }), 'СРОК · 12 СЕК', 'the jail countdown should translate while interpolating the timer');
assert.equal(i18n.t('ROB A NEARBY PLAYER'), 'ОГРАБЬТЕ ИГРОКА РЯДОМ', 'the new hold-up control should be localized');
assert.equal(i18n.t('YOUR WALLET IS FULL'), 'ВАШ КОШЕЛЁК ПОЛОН', 'robbery failures should explain a capped wallet instead of blaming the target');
assert.equal(i18n.t('ASSIST'), 'АССИСТЕНТ', 'the mobile driving-assist control should be localized');
assert.equal(i18n.t('DRIVING ASSIST: centre on roads and auto-brake'),
  'ПОМОЩЬ В УПРАВЛЕНИИ: держитесь дороги и тормозите перед препятствиями', 'the new keyboard hint should be localized');

const mainHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const publicHtml = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const roomSource = fs.readFileSync(path.join(root, 'public/room.js'), 'utf8');
const realtimeRoomSource = fs.readFileSync(path.join(root, 'public/realtime-room.js'), 'utf8');
const realtimeSdkEntry = fs.readFileSync(path.join(root, 'public/realtime-sdk-entry.js'), 'utf8');
const serverConfigSource = fs.readFileSync(path.join(root, 'public/server-config.js'), 'utf8');
const clientSource = fs.readFileSync(path.join(root, 'public/client.js'), 'utf8');
const gameSource = fs.readFileSync(path.join(root, 'shared/game.js'), 'utf8');
const mapSource = fs.readFileSync(path.join(root, 'shared/shared.js'), 'utf8');
const engineBootstrapSource = fs.readFileSync(path.join(root, '..', 'shared/engine-bootstrap.js'), 'utf8');
assert.match(clientSource, /ShiftLeft:\s*K\.ASSIST,\s*ShiftRight:\s*K\.ASSIST/, 'both Shift keys should send the shared driving-assist bit');
assert.match(clientSource, /function syncTouchDriveControl\([\s\S]*?S\.canDriveAssist\(pred\.c\)/, 'the touch control should label itself from the current vehicle capability');
assert.match(mapSource, /S\.canDriveAssist = function \(c\)/, 'the shared simulation should identify eligible road vehicles');
assert.match(mapSource, /const assist = drive && !!\(k & K\.ASSIST\) && S\.canDriveAssist\(c\)/, 'Shift assist should affect only supported road vehicles');
for (const kind of ['rally', 'hyper', 'classic', 'offroad']) {
  assert.match(clientSource, new RegExp(`k === '${kind}'`), `the top-down car renderer should give ${kind} a distinct body treatment`);
}
const artifactBuildSource = fs.readFileSync(path.join(root, 'build-artifact.js'), 'utf8');
const between = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
assert.match(roomSource, /window\.CC_TRANSPORT_READY = new Promise/, 'Play should wait for room discovery when the artifact transport is present');
assert.match(roomSource, /if \(!r\) \{ roomState = 'none'; finishTransportDiscovery\(false\)/, 'a missing room capability should resolve matchmaking to solo mode');
assert.match(roomSource, /finishTransportDiscovery\(true\)/, 'a connected artifact room should release Play after its listeners are registered');
assert.match(roomSource, /finishTransportDiscovery\(false\); lobbyRefresh\(\);/,
  'room discovery failures should release Play so it can fall back to solo');
assert.match(clientSource, /await window\.CC_TRANSPORT_READY/, 'the Play click should not race asynchronous room discovery');
assert.match(roomSource, /o\.onClose\('CONNECTION LOST'\)/, 'room disconnect copy should use a localized catalog key');
assert.match(clientSource, /const onStatus = \(status\) => \{[\s\S]*?RECONNECTING…[\s\S]*?status === 'failed'[\s\S]*?tr\('CONNECTION LOST'\)[\s\S]*?status === 'connected'[\s\S]*?msgEl\.classList\.remove\('soft', 'room-offline'\)/,
  'temporary Realtime interruptions should remain recoverable, show a localized long-outage warning, and clear after recovery');
const reconnectSource = clientSource.slice(clientSource.indexOf('let ws = null, tries = 0, everOpen = false, retryTimer = null, stopped = false;'), clientSource.indexOf('  const sendNet = '));
assert.match(reconnectSource, /retryTimer = setTimeout\(open, wait\)/, 'a dropped WebSocket should retain its scheduled reconnect handle');
assert.match(reconnectSource, /if \(retryTimer\) \{ clearTimeout\(retryTimer\); retryTimer = null; \}/, 'leaving should cancel a pending reconnect timer');
assert.match(reconnectSource, /stopped = true/, 'an intentional leave should mark the reconnect loop as stopped');
assert.match(reconnectSource, /const open = \(\) => \{\s*if \(stopped\) return;/, 'a queued retry must not open a socket after leaving');
const joinSource = between(clientSource, '  async function join() {', '  const sendNet = ');
const fullscreenRequestAtJoin = joinSource.indexOf("if (fsMode === 'full') goFullscreen();");
const transportWaitAtJoin = joinSource.indexOf('await window.CC_TRANSPORT_READY');
assert.ok(fullscreenRequestAtJoin >= 0 && transportWaitAtJoin > fullscreenRequestAtJoin, 'fullscreen must be requested during the Play gesture, before asynchronous room setup');
assert.match(clientSource, /defaultCity: true/, 'the single Play button should use the server-configured defaults instead of stale map-selector values');
assert.doesNotMatch(roomSource, /lobbyMode|\bsegs\b/, 'the old online/solo selector should be fully removed from room startup');
assert.equal(between(mainHtml, '  #city-map-overlay', '  #story-cinema'), between(publicHtml, '  #city-map-overlay', '  #story-cinema'), 'map styling should stay in sync between root and public pages');
assert.equal(between(mainHtml, '  #jail-interior {', '  #store-interior {'), between(publicHtml, '  #jail-interior {', '  #store-interior {'), 'custody styling should stay in sync between root and public pages');
assert.equal(between(mainHtml, '<section id="jail-interior"', '<section id="store-interior"'), between(publicHtml, '<section id="jail-interior"', '<section id="store-interior"'), 'custody markup should stay in sync between root and public pages');
assert.equal(between(mainHtml, '<div id="city-map-overlay"', '<div id="story-cinema"'), between(publicHtml, '<div id="city-map-overlay"', '<div id="story-cinema"'), 'map markup should stay in sync while surrounding asset/transport differences remain');
assert.equal(between(mainHtml, '  .city-work {', '  @media (max-width:600px)'), between(publicHtml, '  .city-work {', '  @media (max-width:600px)'), 'city-job and interaction styling should stay in sync between pages');
assert.equal(between(mainHtml, '<section class="city-work"', '<div class="mbots">'), between(publicHtml, '<section class="city-work"', '<div class="mbots">'), 'city-job menu markup should stay in sync between pages');
assert.match(gameSource, /function enterJail\(/, 'free-roam arrests should use the dedicated custody state');
assert.match(gameSource, /function payBail\(/, 'a jailed player should be able to pay a server-validated release fee');
assert.match(gameSource, /function robPlayer\(/, 'robbery should be resolved authoritatively by the simulation');
assert.match(roomSource, /me\.jail \? Math\.ceil\(\(me\.jail\.left \|\| 0\) \* 10\)/, 'room personal snapshots should preserve jail timer state');
assert.match(roomSource, /row\.length > 11 && row\[10\] > 0 \? \{ left: row\[10\] \/ 10, bail: row\[11\] \|\| 0 \}/, 'room handoffs should carry both sentence time and bail');
assert.match(clientSource, /function syncJailUI\(/, 'the client should show an interactive custody dialog from authoritative state');
assert.match(clientSource, /case 'rb'/, 'the client should report robbery outcomes to both players');
assert.match(mainHtml, /public\/i18n\.js/);
assert.match(publicHtml, /i18n\.js/);
assert.match(mainHtml, /shared\/story\.js/);
assert.match(publicHtml, /shared\/story\.js/);
assert.match(mainHtml, /id="story-cinema"/);
assert.match(publicHtml, /id="story-cinema"/);
for (const html of [mainHtml, publicHtml]) {
  assert.equal((html.match(/id="go"/g) || []).length, 1, 'the start screen should expose exactly one Play button');
  assert.match(html, /id="go"[^>]*aria-busy="false"/, 'Play should report its connection-pending state accessibly');
  assert.match(html, /id="joinsub"/, 'the single Play button should explain automatic matchmaking');
  assert.match(html, /id="roomst"[^>]*aria-live="polite"/, 'matchmaking status should be announced to assistive technology');
  assert.doesNotMatch(html, /id="joincur"|id="artopts"|id="cityopts"|id="netmode"|id="botsel"|id="msize"|id="islsel"/, 'obsolete lobby choice controls should be removed');
  assert.match(html, /2026\.12\.11a/, 'cache-busted game assets and the visible version should match S.VERSION');
  assert.doesNotMatch(html, /2026\.12\.10a/, 'the prior page and asset cache key should be fully retired');
  const assetVersions = [...html.matchAll(/(?:src|href)="[^"]+\?v=([^"]+)"/g)].map((match) => match[1]);
  assert.ok(assetVersions.length >= 9 && assetVersions.every((version) => version === '2026.12.11a'),
    'every versioned game asset should use the current cache-busting version');
  assert.match(html, /<kbd>Shift<\/kbd><\/dt><dd>DRIVING ASSIST: centre on roads and auto-brake<\/dd>/,
    'the full controls menu should explain the new keyboard assist');
  assert.match(html, /<div id="game-tools" hidden>/, 'map/zoom controls stay out of the start screen');
  assert.match(html, /#game-tools\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  assert.match(html, /id="city-map-open"/);
  assert.match(html, /id="city-map-overlay"/);
  assert.match(html, /id="store-interior" hidden role="dialog" aria-modal="true" aria-labelledby="store-title"/, 'the city should include an accessible store interior overlay');
  assert.match(html, /id="store-items" class="store-items" role="list"/, 'store products should have a dedicated accessible list');
  assert.match(html, /id="store-cash"/, 'the store panel should display the spendable balance');
  assert.match(html, /#engine-badge-host\s*\{\s*display:\s*none\s*!important;\s*\}/, 'the RatCore badge must not cover game controls');
  assert.match(html, /id="engine-badge-host"[^>]*data-engine-badge/, 'the engine host remains available for the shared engine integration');
  assert.match(html, /id="engine-badge-host"[^>]*data-engine-badge-disabled/, 'RoxTown disables the RatCore badge at the host element');
  assert.doesNotMatch(html, /aria-label="RatCore game engine"/, 'the disabled badge should not remain exposed in the accessibility tree');
  assert.match(html, /id="city-map-canvas-frame"/);
  assert.match(html, /id="city-map-canvas"/);
  assert.match(clientSource, /function fitCityMapCanvasFrame\(/, 'the map viewport should tightly fit the rendered canvas on wide landscape screens');
  assert.match(clientSource, /cityMapZoomControls\.style\.right =/, 'map zoom controls should stay anchored to the actual canvas bounds');
  assert.match(html, /id="city-map-zoom-out"/);
  assert.match(html, /id="city-map-zoom-in"/);
  assert.match(html, /id="city-map-zoom-value"/);
  assert.match(html, /role="group" aria-label="ZOOM" data-i18n-aria="ZOOM"/);
  assert.match(html, /\.city-map-canvas-frame\s*\{[^}]*overflow:hidden/);
  assert.match(html, /#city-map-canvas\s*\{[^}]*touch-action:none/);
  assert.match(html, /\.city-map-canvas-frame\s*\{[^}]*height:min\(58dvh/);
  assert.match(html, /#city-map-canvas\s*\{[^}]*width:auto; height:100%; max-width:none/);
  assert.match(html, /@media \(max-height:520px\)[\s\S]*?\.city-map-canvas-frame\s*\{[^}]*flex:1 1 0; align-self:center; width:fit-content; max-width:100%; min-height:0; height:auto/,
    'short landscape Telegram views should size the frame to the measured canvas instead of leaving a full-width blank band');
  assert.match(html, /@media \(max-height:520px\)[\s\S]*?#city-map-tip,#city-map-hint \{ display:none; \}/, 'short map views should hide nonessential instructions to preserve map area');
  assert.match(html, /id="zoom-in"/);
  assert.match(html, /id="zoom-out"/);
  assert.doesNotMatch(html, /id="mMap"/, 'the map tab replaces the standalone menu map shortcut');
  for (const tab of ['map', 'menu', 'players']) assert.match(html, new RegExp(`data-map-tab="${tab}"`));
  assert.match(html, /id="city-map-menu-slot"/);
  assert.match(html, /id="nearby-table-slot"/);
  assert.match(html, /id="nearby-players-table"/);
  assert.match(html, /<th>INTERACT<\/th>/, 'nearby players should have an interaction column');
  assert.match(html, /<title>GT Rating<\/title>/, 'the page title should use the new GT Rating name');
  assert.match(html, /class="logo"><span class="a">GT<\/span><span class="b">Rating<\/span>/, 'the start screen should show the renamed GT Rating logo');
  assert.match(html, /id="city-job-hud" hidden aria-live="polite"/);
  assert.match(html, /data-city-job="1"/);
  assert.match(html, /data-city-job="2"/);
  assert.match(html, /data-city-job="3"/);
  assert.match(html, /id="ride-offer" hidden role="dialog"/);
  assert.match(html, /id="weapon-button"/);
  assert.match(html, /id="weapon-picker-list"/);
  assert.match(html, /id="chat-panel"/);
  assert.match(html, /id="chat-log"/);
  assert.match(html, /id="chat-form"/);
  assert.match(html, /<div id="menu" hidden>[\s\S]*id="mplayers"/, 'the full scoreboard stays with the existing menu');
  assert.match(html, /id="city-map-tab-menu"/);
  assert.match(html, /<kbd>G<\/kbd><\/dt><dd>City map<\/dd>/);
}
assert.match(clientSource, /syncStoryUI\(\)/);
assert.match(clientSource, /gameTools\.hidden\s*=\s*false/, 'game map/zoom controls appear after joining');
assert.match(clientSource, /CAM_ZOOM_DEFAULT\s*=\s*1\.15/, 'camera starts noticeably closer than the old default');
assert.match(clientSource, /cameraZoomOffset = \(\) => touchDisplay\(\) && cameraLandscape\(\) \? 0\.2 : 0/, 'touch landscape mode should use an orientation-aware camera scale');
assert.match(clientSource, /targetH\s*=\s*\(inHeli[\s\S]*?\/ cameraZoom/);
assert.match(clientSource, /cameraViewportChanged\(\)/, 'orientation and viewport changes should re-evaluate the active camera scale');
assert.match(clientSource, /if \(cameraZoomSnap\) \{ cam\.h = targetH; cameraZoomSnap = false; \}/, 'the camera should snap to the new framing after rotating the display');
assert.match(clientSource, /function drawProjectedBarrier\(/, 'base fences and bridge parapets should use elevated projected geometry');
assert.match(clientSource, /kind: 'barrier', style: 'bridge'/, 'every bridge edge bordering water should gain a raised rail');
assert.match(clientSource, /function drawProjectedHangar\(/, 'military hangars should be rendered as full sloped-roof buildings');
assert.match(clientSource, /b\.use === 'hangar'/, 'hangars should use their specialized roof/wall renderer inside the city building pipeline');
assert.match(clientSource, /for \(const \[name, \[col, row\]\] of Object\.entries\(cells\)\) place/, 'touch controls should be rebuilt from the rotated viewport dimensions');
assert.match(clientSource, /addEventListener\('orientationchange', \(\) => requestAnimationFrame\(layout\)/, 'touch buttons should relayout after screen rotation');
assert.match(gameSource, /r3\(c\.steer \|\| 0\)/, 'authoritative snapshots should publish the smoothed steering value');
assert.match(roomSource, /steer = raw\[16\] === undefined \? 0 : dec\(raw\[16\]\) \/ 1000/, 'room clients should preserve steering while remaining compatible with older peers');
assert.match(roomSource, /Math\.round\(steer \* 1000\)/, 'room snapshots should encode normalized steering on the wire');
assert.match(clientSource, /lerp\(o\[16\] \|\| 0, r\[16\] \|\| 0, t\)/, 'remote car steering should interpolate with the rest of the vehicle state');
assert.match(clientSource, /function buildCityMapBase\(/);
assert.match(clientSource, /drawCityMap\(\)/);
assert.match(clientSource, /function cityMapViewport\(/, 'mobile map crops should be measured so off-screen marker arrows stay on the visible map');
assert.match(clientSource, /function cityMapProject\(/);
assert.match(clientSource, /function cityMapUnproject\(/, 'taps must still map to world coordinates after zooming and panning');
assert.match(clientSource, /function drawCityMapCallouts\(/, 'important markers should have readable labels and arrows pointing down to them');
assert.match(clientSource, /function drawCityMapEdgeArrow\(/, 'markers outside the zoomed mobile view should still have directional arrows');
assert.match(clientSource, /function cityMapIsCompact\(\)[\s\S]*?max-height: 520px/, 'short landscape viewports should receive the same map layout as phones');
assert.match(clientSource, /cityMapZoom = cityMapIsCompact\(\) \? 1\.5 : 1;/, 'compact screens should open the map closer to the player');
assert.match(clientSource, /cityMapFocusPending = cityMapIsCompact\(\)/, 'the compact map should open centered on the player');
assert.match(clientSource, /function setCityMapZoom\(/, 'mobile and desktop players should be able to zoom the map');
assert.match(clientSource, /pointerdown/);
assert.match(clientSource, /cityMapCanvas\.classList\.add\('dragging'\)/, 'the zoomed map should be draggable on touch screens');
assert.match(clientSource, /cityMapUnproject\(px, py\)/, 'custom markers should be placed correctly on the zoomed or panned map');
assert.match(clientSource, /function setCityMapTab\(/, 'the city map should own menu and nearby-player tabs');
assert.match(clientSource, /appendChild\(menuEl\)/, 'the existing settings menu should move into the map overlay');
assert.match(clientSource, /function refreshScoreboard\(/, 'the original full scoreboard remains available in the menu tab');
assert.match(clientSource, /function refreshNearbyPlayers\(/, 'nearby players should be listed by distance');
assert.match(clientSource, /function appendChatMessage\(/, 'network chat should populate the new chat panel');
assert.match(clientSource, /function renderWeaponPicker\(/, 'the quick weapon picker should reflect the current inventory');
assert.match(clientSource, /enabled: canSelect && !!me\.al/, 'picker entries should be disabled during a fist fight or street brawl');
assert.match(clientSource, /if \(inFight\(\) \|\| inBrawl\(\)\) \{ renderWeaponPicker\(\); return; \}/, 'clicks cannot quick-select a weapon during a fight');
assert.match(clientSource, /weapon-choice-key/, 'the picker should display each keyboard quick-select key');
assert.match(clientSource, /function syncWeaponButton\(/, 'the HUD weapon button should update from authoritative snapshots');
assert.match(clientSource, /function syncStoreInteriorUI\(/, 'store panels should update from authoritative player snapshots');
assert.match(clientSource, /function nearbyStoreForPrompt\(/, 'players should get a prompt at a nearby store entrance');
assert.match(clientSource, /function drawStoreSign\(/, 'store types should be identifiable on their city buildings');
assert.match(clientSource, /for \(const shop of map\.shops \|\| \[\]\) \{\s*marker\(shop\.x, shop\.y, '#ff9255', 8\)/, 'every chop shop should have a permanent city-map marker, not only a mission target');
assert.match(clientSource, /label: tr\('CHOP SHOP'\), color: '#ff9255'/, 'chop-shop markers should have readable map callouts');
assert.match(clientSource, /txt\(`\$\{tr\('FUEL'\)\} \$\{Math\.ceil\(fuel\)\}%`/, 'drivers should see their vehicle fuel level in the HUD');
assert.match(clientSource, /const fuel = Number\.isFinite\(me\.car\[13\]\) \? me\.car\[13\] : S\.CAR_FUEL_MAX/, 'local car prediction should carry server fuel state');
assert.match(clientSource, /spin, oil, fuel, steer, hp, dmgParts, drv: true/, 'prediction should use the received fuel, health, wheel damage, and steering');
assert.match(roomSource, /fuel = raw\[15\] === undefined \? S\.CAR_FUEL_MAX : dec\(raw\[15\]\) \/ 10/, 'room clients should decode vehicle fuel while older hosts default to full tanks');
assert.match(roomSource, /if \(raw\.length > 15\) me\.car\[15\] = v\[15\] \/ 1000/, 'room clients should preserve actual vehicle health for damage-aware prediction');
assert.match(roomSource, /if \(raw\.length > 16\) me\.car\[16\] = decodeCarDamage\(raw\[16\]\)/, 'room clients should preserve wheel damage for damage-aware prediction');
assert.match(roomSource, /encodeCarDamage\(me\.car\[16\]\)/, 'room snapshots should pack personal damage without enlarging the text format excessively');
assert.match(roomSource, /Math\.round\(\(me\.car\[13\] == null \? S\.CAR_FUEL_MAX : me\.car\[13\]\) \* 10\)/, 'room personal snapshots should preserve fuel across host handoffs');
assert.match(clientSource, /case 'bu'/, 'server purchase results should be shown in the store panel');
assert.match(clientSource, /e\.code === 'Tab'[\s\S]*storeOverlay\.querySelectorAll/, 'keyboard focus should remain trapped inside the store dialog');
assert.match(clientSource, /carws/);
assert.match(clientSource, /cityMapOpenButton\) cityMapOpenButton\.onclick = \(\) => setCityMap\(true, 'map'\)/, 'the existing touch/desktop map tool should open the shared map hub');
assert.doesNotMatch(clientSource, /mk\('(MENU|MAP)'/, 'there should be no extra floating touch menu or map button');
assert.match(clientSource, /function quickSelectCode\(/);
assert.match(clientSource, /quickSelect && !inFight\(\) && !inBrawl\(\)/, 'weapon shortcuts should never shadow fight or brawl attacks');
assert.match(clientSource, /weaponPickerOpen && !inFight\(\) && !inBrawl\(\)/, 'an open picker should not suppress fight controls');
assert.match(clientSource, /addEventListener\('resize', layout/, 'touch controls should adapt when the viewport changes');
assert.match(clientSource, /function setTouchFight\(/, 'touch controls should relayout when fist-fight mode starts or ends');
assert.match(clientSource, /txt\(tr\('CASH'\)/, 'the HUD wallet should have an explicit cash label');
assert.match(clientSource, /txt\(`\$\{tr\('SCORE'\)\}/, 'spendable cash should remain distinct from the score counter');
assert.match(clientSource, /const cash = Math\.max\(0, Number\(me\.cash\)/, 'the wallet should use the authoritative spendable balance');
assert.doesNotMatch(clientSource, /hud\.score/, 'cash should never be presented as match score');
assert.match(clientSource, /function drawCityMapRegionLabels\(g\)[\s\S]*?cityMapZoom > 1\.15[\s\S]*?city\.name/, 'Port Meridian should be named only when the player zooms out to a readable overview');
assert.match(clientSource, /showAllLabels = cityMapZoom <= 1\.15/, 'dense store and district callouts should be hidden at close zoom');
assert.match(clientSource, /function drawRoadDetail\(/, 'roads should have small deterministic surface details');
assert.match(clientSource, /S\.roadDetailAt\(map, tx, ty\)/, 'street dressing should be generated from the seeded tile without changing the world');
assert.match(mapSource, /S\.roadSurfaceAt = /, 'street corridors should receive deterministic cosmetic road surfaces');
assert.match(mapSource, /S\.MAP_VERSION = '2026\.12\.10b'/, 'structural map-generation changes should invalidate saves made from the prior layout');
assert.match(clientSource, /S\.roadSurfaceAt\(map, tx, ty\)/, 'the renderer should distinguish asphalt, worn streets, concrete, and bridge decks');
assert.match(clientSource, /function buildVisibleChunks\(/, 'visible map chunks should rasterize progressively instead of blocking on first use');
assert.match(clientSource, /MAP_BUILD_BUDGET_MS/, 'map chunk rasterization should be limited to a small per-frame budget');
assert.match(clientSource, /function viewportSize\(/, 'canvas sizing should follow the dynamic mobile viewport');
assert.match(clientSource, /function safeInsets\(/, 'the HUD and touch controls should account for display cutouts');
assert.match(clientSource, /Math\.round\(hud\.cash\)\)\.toLocaleString\(\)/, 'the wallet should group the spendable balance clearly');
assert.match(clientSource, /fillText\('₽'/, 'the wallet should show the ruble sign');
assert.match(clientSource, /touchControlsTopCss \* DPR - cardH - 8 \* u/, 'the story toast should keep clear of touch controls');
assert.match(clientSource, /const statusX = touchUi \? W \/ 2 : W - pad/, 'mobile connection status should remain visible between HUD and touch control edges');
assert.match(clientSource, /buckled = impact && level >= 3/, 'severe vehicle impacts should render visibly distinct buckled-panel damage');
assert.match(clientSource, /chipped = variant >= 7 && variant <= 8/, 'vehicle hits should render visibly distinct chipped-paint damage');
assert.match(gameSource, /\? \[3, 4\]/, 'impact damage should select distinct dent variants');
for (const html of [mainHtml, publicHtml]) {
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /--safe-top:env\(safe-area-inset-top/);
  assert.match(html, /min-height:100dvh/);
  assert.match(html, /#game-tools \{ position:fixed; z-index:4; top:calc\(max\(112px,22vh\)/, 'map controls should stay below the upper-left score HUD on touch screens');
  assert.match(html, /safe-area-inset-bottom/);
}
assert.match(artifactBuildSource, /name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"/, 'the self-contained artifact should preserve the mobile viewport and safe-area metadata');
assert.match(clientSource, /function drawPavementDetail\(/, 'sidewalks should include small deterministic litter details');
assert.match(clientSource, /S\.pavementDetailAt\(map, tx, ty\)/, 'sidewalk details should use the same stable tile lookup');
assert.match(clientSource, /cc_roxtown_markers_/, 'custom map markers should be saved per generated city');
for (const html of [mainHtml, publicHtml]) {
  assert.match(html, /\.city-map-markers\s*\{/);
  assert.match(html, /id="city-map-label"/);
  assert.match(html, /id="city-map-place"/);
  assert.match(html, /id="city-map-tip"/);
  assert.match(html, /CUSTOM MARKER/);
}
assert.match(clientSource, /role === 'announcer'[\s\S]*createWaveShaper/);
assert.match(clientSource, /Audio\.announce\('victory'\)/, 'shared story mission completion should reuse existing announcer clips');
assert.match(gameSource, /function progressStory\(/);
assert.match(gameSource, /storyRun/);
assert.match(gameSource, /function stepRepairServices\(/, 'tow and building repair crews should use authoritative service AI');
assert.match(gameSource, /damageBuildingAt\(/, 'hits and blasts should leave repairable wall damage');
assert.match(mapSource, /S\.TOW = 13/);
assert.match(mapSource, /S\.REPAIR = 14/);
assert.match(clientSource, /function spawnVehicleDamageFx\(/, 'vehicle damage should throw detachable parts');
assert.match(clientSource, /function drawCarPartDamage\(/, 'zone damage should remain visible on the damaged vehicle');
assert.match(clientSource, /case 'ci'/, 'clients should render authoritative zone-impact events');
assert.match(clientSource, /Array\.isArray\(r\[14\]\)/, 'car damage state should survive snapshot interpolation');
assert.match(gameSource, /contactPoint\(A, nx, ny\)/, 'vehicle rams should record their actual contact points');
assert.match(gameSource, /dmgParts = new Array\(CAR_DAMAGE_PART_COUNT\)\.fill\(0\)/, 'vehicle repairs should reset all persistent damage zones');
assert.match(roomSource, /encodeCarDamage/);
assert.match(roomSource, /decodeCarDamage/);
assert.match(roomSource, /carws \? carws\.split\('\.'\)\.map\(dec\) : null/, 'vehicle weapon ammo should be present in the room snapshot');
assert.match(roomSource, /\|\$\{carws\}`/, 'room presence should serialize vehicle weapon ammo');
assert.match(gameSource, /function selectWeapon\(p, code\)/, 'the server should validate direct weapon-selection actions');
assert.match(gameSource, /\^\[0-9A-E\]\$/, 'quick-select actions should only accept the documented weapon codes');
assert.match(clientSource, /function spawnWallDamageFx\(/, 'building hits should throw masonry and rooftop details');
assert.match(clientSource, /ROX FIX/, 'repair vans should be visibly branded');
assert.match(roomSource, /wd: WorldTransfer\.decodeWallDamage\(h\.WD \|\| \[\]\)/, 'room clients should receive the host wall-damage table');
assert.match(roomSource, /if \(snap\.wd && snap\.wd\.length\) h\.WD = WorldTransfer\.encodeWallDamage\(snap\.wd\)/, 'room hosts should serialize authoritative wall state compactly');
assert.match(roomSource, /wallDamage: WorldTransfer\.decodeWallDamage\(h\.WD \|\| \[\]\)/, 'room clients should retain wall state in the handoff snapshot');
assert.match(roomSource, /wallDamage: cr \? cr\.wallDamage : \[\]/, 'a new room host should restore wall damage before simulation starts');
assert.match(roomSource, /row\.length > 9 \? \{ cash: row\[8\], home: row\[9\] \}/, 'host migration carries both the wallet and owned safehouse');
assert.match(roomSource, /me\.cash \|\| 0, me\.interior == null \? -1 : me\.interior, me\.home == null \? -1 : me\.home/, 'room snapshots serialize the wallet, current interior, and home ownership');
assert.match(roomSource, /me\.job \? me\.job\.type \|\| 0 : 0, me\.job \? \(me\.job\.x \|\| 0\) \* 8/, 'room snapshots serialize the active city job for host-migrated players');
assert.match(roomSource, /if \(b\.length > 33 && b\[33\] > 0\) me\.job = \{ type: b\[33\]/, 'room clients decode the active job and its objective');
assert.match(roomSource, /extendedActions\.push\(\{ seq: \+\+xseq, command: encodeURIComponent\(action\) \}\)/, 'the room relay transports multi-character job and ride actions');
assert.match(roomSource, /decodeURIComponent\(commands\[j\]\)/, 'the room host restores the original extended action command');
assert.match(clientSource, /case 'jw':[\s\S]*case 'ri':[\s\S]*case 'hi':/, 'the client handles job, ride-request, and social-action event streams');
assert.match(roomSource, /if \(b\.length > 28\) me\.cash = b\[28\]/, 'room clients decode the transferred wallet');
assert.match(roomSource, /if \(b\.length > 29\) me\.interior = b\[29\]/, 'room clients decode interior state');
assert.match(engineBootstrapSource, /host\.hasAttribute\('data-engine-badge-disabled'\)\) continue/, 'the shared bootstrap must not mount a disabled RatCore badge');
assert.match(mapSource, /riverEndAt: new Map\(riverEnds/);
assert.match(roomSource, /carry: H\.carryOf\(myPeer\)/, 'host handoffs must retain the existing serialized story carry-over');
assert.match(clientSource, /map\.storySafehouse/);
assert.match(clientSource, /riverEndAt/);
assert.match(roomSource, /me\.story =/, 'the online room must restore story state from its existing wire snapshot');
assert.match(roomSource, /S\.STORY\.statusFromCode/);
assert.match(mainHtml, /id="mAnnouncer"/);
assert.match(publicHtml, /id="mAnnouncer"/);
assert.doesNotMatch([mainHtml, publicHtml].join('\n'), /telegram-web-app[.]js/, 'Mini App launch must not load a remote Telegram SDK');
assert.doesNotMatch(clientSource, /telegramApp|telegramUser|initDataUnsafe/, 'the client must not depend on Telegram profile metadata');
assert.match(clientSource, /telegramLaunchParams\.has\('tgWebAppData'\)/, 'Telegram launch context should only tune fullscreen preference');
assert.match(clientSource, /inTelegramWebApp \? 'win' : 'full'/, 'Telegram Mini Apps should not request a second fullscreen transition');
assert.match(serverConfigSource, /window\.CC_GAME_SERVER_URL = ''/, 'static frontends should have an explicit, empty-by-default shared WSS endpoint');
assert.match(serverConfigSource, /window\.CC_GAME_SERVER_HTTP_URL = ''/, 'the optional cross-origin lobby HTTP endpoint should remain separate from secrets');
assert.ok(mainHtml.indexOf('public/server-config.js') < mainHtml.indexOf('!window.CC_SERVER_TRANSPORT && !window.CC_GAME_SERVER_URL'),
  'the root page should load its shared-server config before choosing its transport');
assert.ok(publicHtml.indexOf('server-config.js') < publicHtml.indexOf('if (!window.CC_GAME_SERVER_URL)'),
  'the public page should load its shared-server config before choosing its transport');
assert.match(clientSource, /const configuredUrl = String\(window\.CC_GAME_SERVER_URL \|\| ''\)\.trim\(\)/,
  'all remote frontends should be able to connect to one canonical WebSocket authority');
assert.match(clientSource, /window\.CC_GAME_SERVER_HTTP_URL/,
  'the lobby status should be polled from the same shared server when frontends are hosted elsewhere');
assert.match(serverConfigSource, /window\.CC_SUPABASE_REALTIME_URL = 'https:\/\/cuhfnzgytndyntpbnbda\.supabase\.co'/,
  'static frontends should use the already-connected shared Realtime project');
assert.match(serverConfigSource, /window\.CC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_[A-Za-z0-9_-]+'/,
  'the browser should receive only a publishable Realtime key, never a privileged secret');
assert.match(serverConfigSource, /window\.CC_SUPABASE_ROOM_TOPIC = 'roxtown-public-city-v1'/,
  'all frontend origins should join one stable shared city room');
assert.match(realtimeRoomSource, /if \(window\.CC_SERVER_TRANSPORT \|\| String\(window\.CC_GAME_SERVER_URL \|\| ''\)\.trim\(\)\) return;/,
  'an explicitly configured authoritative Node server must take precedence over the browser room');
assert.match(realtimeRoomSource, /private: false/,
  'the anonymous shared room should use public Realtime presence without database policies or leaked service keys');
assert.match(realtimeRoomSource, /UPDATE_INTERVAL_MS = 150/,
  'presence snapshots should be coalesced to keep Realtime writes below seven per second per player');
assert.match(realtimeRoomSource, /MAX_TRACK_RETRY_MS = 15_000/,
  'presence failures should use bounded exponential backoff instead of retrying at the normal game rate');
assert.match(realtimeRoomSource, /if \(target !== channel\)[\s\S]*?trackRetryMs = 0/,
  'in-flight writes from an obsolete channel should not overwrite the replacement channel state');
assert.match(realtimeRoomSource, /reconnectAfterMs:/, 'the shared browser room should reconnect after a temporary transport drop');
assert.match(realtimeRoomSource, /RECONNECT_GRACE_MS = 120_000/, 'mobile background pauses should show a persistent warning only after two minutes');
assert.match(realtimeRoomSource, /window\.addEventListener\('online'[\s\S]*?window\.addEventListener\('pageshow'/,
  'network and page resumes should prompt a socket reconnect without waiting for the full backoff');
assert.match(realtimeRoomSource, /document\.addEventListener\('visibilitychange'/,
  'returning to the foreground should immediately resync room presence');
assert.match(realtimeRoomSource, /if \(!closed && !connected\) reportStatus\('failed'\)/,
  'a prolonged outage should warn without disposing the SDK client that can still recover');
assert.match(realtimeRoomSource, /status === 'CLOSED'[\s\S]*?scheduleChannelRejoin\(\)/,
  'a server-closed channel should be replaced without reloading the entire game');
assert.match(realtimeSdkEntry, /@supabase\/realtime-js/, 'the public room must use the official Supabase Realtime client');
assert.match(roomSource, /window\.claude\.use\('room'\)/, 'artifact rooms should preserve the existing room transport interface');
for (const html of [mainHtml, publicHtml]) {
  assert.ok(html.indexOf('realtime-sdk.js') < html.indexOf('realtime-room.js') && html.indexOf('realtime-room.js') < html.indexOf('room.js'),
    'static pages should load the official Realtime client, its room adapter, and then the shared transport in order');
}
assert.ok(fs.existsSync(path.join(root, 'public/realtime-sdk.js')), 'the browser Realtime SDK bundle should be built and publishable');
assert.match(mainHtml, /shared\/world-transfer\.js/);
assert.match(publicHtml, /shared\/world-transfer\.js/);
assert.match(fs.readFileSync(path.join(root, 'build-artifact.js'), 'utf8'), /shared\/world-transfer\.js/);
assert.doesNotMatch(roomSource, /CC_SUPABASE_ROOM/);
assert.match(clientSource, /cc_announcer/);
assert.doesNotMatch(clientSource, /SpeechSynthesisUtterance|speechSynthesis/, 'voice audio must not fall back to browser-generated speech');
assert.match(clientSource, /function playVoiceBuffer\(/, 'recorded voice lines should use the shared non-overlapping playback gate');
assert.match(clientSource, /voiceIsBusy\(\)/, 'voice clips should not layer over another active line');
for (const clip of ['voices.js.gz', 'ru-01-race-start.mp3', 'ru-02-victory.mp3', 'ru-03-police-warning.mp3', 'ru-04-killstreak.mp3', 'ru-05-carjacking.mp3', 'ru-06-panic.mp3', 'ru-07-taunt.mp3', 'ru-08-calm.mp3']) {
  assert.ok(fs.existsSync(path.join(root, 'public', clip)), `existing voice clip ${clip} should remain available`);
}
assert.match(clientSource, /ambientChatter/);
assert.match(clientSource, /r\[4\], r\[5\], r\[6\]/, 'NPC snapshot interpolation should preserve the owner field');
assert.match(clientSource, /esc\(tr\('BOT'\)\)/, 'the HTML scoreboard bot label should be localized');
assert.match(clientSource, /s = localizedText\(s\)/, 'canvas HUD strings should use the localization catalog');
assert.match(clientSource, /requestFullscreen/);
assert.match(clientSource, /const fsPreferenceKey = 'cc_fs_v2'/, 'the fullscreen fix should reset stale window-mode values from older failed requests');
const fullscreenFailureSource = between(clientSource, '  function goFullscreen() {', '  if (fsEl) {');
assert.doesNotMatch(fullscreenFailureSource, /store\.set\(fsPreferenceKey/, 'a denied fullscreen request must not be saved as a player preference');
assert.match(fs.readFileSync(path.join(root, 'build-artifact.js'), 'utf8'), /public\/i18n\.js/);
assert.doesNotMatch(fs.readFileSync(path.join(root, 'build-artifact.js'), 'utf8'), /telegram-web-app[.]js/, 'the self-contained artifact must not load the Telegram SDK remotely');

console.log(`RoxTown UI smoke test passed (${i18n.languages.length} locales, shared WSS authority and public Realtime room fallback).`);
