#!/usr/bin/env node
// ============================================================
// Собирает каталог открытых игр для сайта: consoles/catalog.json.
// В APK этот каталог больше не кладётся: в приложении только нативные игры
// (android/app/src/main/java/com/pocketone/app/games), без браузера и WebView.
//
// Источники:
//   1. collection/manifest.json — 216 открытых браузерных игр (MIT/Apache-2.0)
//   2. коллекция consoles/ — открытые PC-проекты и эмуляторы
//   3. ручная разметка режимов (1 на 1, все против всех, компания, одиночная)
//
// Запуск: node tools/build-android-catalog.mjs
// Проверка: node tools/build-android-catalog.mjs --check
// ============================================================
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'consoles/catalog.json');

// Режимы, проверенные по коду (см. consoles/open-games.html)
const MODES = {
  'chess-game': 'duel',
  'connect-four-game': 'duel',
  'tennis': 'duel',
  'dice-game': 'duel',
  'dinoffline': 'duel',
  'hityourfriend': 'duel',
  'flame-fighter': 'duel',
  'render-riot': 'duel',
  'persona-quiz': 'duel',
  'tic-tac-toe': 'duel',
  'mancala-game': 'duel',
  'dot-box-game': 'duel',
  'uno-game-with-computer': 'ffa',
  'thirteen': 'ffa',
  'pictionary-game': 'party',
  'bingo-caller': 'party',
  'wheel-of-fortune': 'party',
  'quizify': 'party'
};

const MODE_LABELS = {
  duel: '1 на 1',
  ffa: 'все против всех',
  party: 'компания',
  coop: 'кооп',
  solo: 'одиночная'
};

const TAG_RULES = [
  [/chess|othello|mancala|suduko|puzzle|sliding|jigsaw|crossword|maze|connect|dot|tile|block|merge|match|memory|memorization|sequence|pattern|word|spell|typing|math|quiz|trivia|riddle|geograph|history|logic|brain|dsa/i, 'головоломка'],
  [/snake|flappy|dino|runner|jump|doodle|frogger|pac-man|breakout|arkanoid|brick|bubble|fruit|ball|bounce|catch|drop|flying|bird|sky|neon|orbit|rocket/i, 'аркада'],
  [/car|race|track|road|truck|runner|sprint|drift|taxi/i, 'гонки'],
  [/shooter|shoot|alien|invasion|defender|asteroid|space|ufo|turret|war|fight|combat|ninja|sword/i, 'экшен'],
  [/card|uno|solitaire|blackjack|poker|bingo|roulette|dice|slot|wheel|fortune|thirteen|gofish|mancala/i, 'карты и настолки'],
  [/farm|city|tower|builder|clicker|pet|care|sim|tycoon|island|survival|cooking|science|lab|dna|calculator|todo/i, 'симулятор'],
  [/quiz|trivia|word|spell|typing|math|geo|history|riddle|intellect|brain|karaoke|guitar|audio|color|colour|pixel|draw|etch|paint/i, 'обучение и творчество']
];

const SYSTEM_BY_ID = {
  'chess-game': 'Настольные',
  'connect-four-game': 'Настольные',
  'tic-tac-toe': 'Настольные',
  'mancala-game': 'Настольные',
  'dot-box-game': 'Настольные',
  'othello': 'Настольные',
  'uno-game-with-computer': 'Карточные',
  'thirteen': 'Карточные',
  'gofish': 'Карточные',
  'blackjack': 'Карточные',
  'single-player-solitaire': 'Карточные',
  'pictionary-game': 'Вечеринка',
  'bingo-caller': 'Вечеринка',
  'wheel-of-fortune': 'Вечеринка',
  'quizify': 'Вечеринка'
};

function dirSizeKb(dir) {
  let total = 0;
  const walk = (path) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) total += statSync(full).size;
    }
  };
  try {
    walk(dir);
  } catch (err) {
    return 0;
  }
  return Math.round(total / 1024);
}

function tagsFor(id) {
  const tags = [];
  for (const [re, tag] of TAG_RULES) {
    if (re.test(id) && !tags.includes(tag)) tags.push(tag);
  }
  if (!tags.length) tags.push('мини-игра');
  return tags.slice(0, 3);
}

function modeFor(id) {
  return MODES[id] || 'solo';
}

function collectBrowserGames() {
  const manifestPath = join(ROOT, 'collection/manifest.json');
  if (!existsSync(manifestPath)) return [];
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const items = Array.isArray(manifest) ? manifest : manifest.games || manifest.items || [];
  return items
    .filter((item) => existsSync(join(ROOT, 'collection', item.id, 'index.html')))
    .map((item) => {
      const id = item.id;
      const mode = modeFor(id);
      return {
        id,
        title: (item.title || id).replace(/_/g, ' '),
        kind: 'browser',
        system: SYSTEM_BY_ID[id] || 'Браузер',
        mode,
        modeLabel: MODE_LABELS[mode],
        players: mode === 'duel' ? 2 : mode === 'ffa' ? 4 : mode === 'party' ? 8 : 1,
        license: item.license || 'MIT',
        sizeKb: dirSizeKb(join(ROOT, 'collection', id)),
        tags: tagsFor(id),
        url: `collection/${id}/index.html`
      };
    });
}

const PC_PROJECTS = [
  ['teeworlds', 'Teeworlds', 'zlib', 20000, '1 на 1, 2 на 2, все против всех', 16, 'teeworlds/teeworlds', ['экшен', 'сетевая']],
  ['xonotic', 'Xonotic', 'GPL-2.0+', 1150000, 'дуэль, TDM, CTF', 32, 'xonotic/xonotic', ['шутер', 'сетевая']],
  ['openra', 'OpenRA', 'GPL-3.0', 400000, 'RTS до 4 на 4', 8, 'OpenRA/OpenRA', ['стратегия', 'сетевая']],
  ['0ad', '0 A.D.', 'GPL-2.0+', 1400000, 'RTS командами', 8, '0ad/0ad', ['стратегия', 'сетевая']],
  ['bar', 'Beyond All Reason', 'GPL-2.0', 2000000, 'RTS 8 на 8', 16, 'beyond-all-reason/Beyond-All-Reason', ['стратегия', 'сетевая']],
  ['stk', 'SuperTuxKart', 'GPL-3.0', 700000, 'гонки до 8', 8, 'supertuxkart/stk-code', ['гонки', 'сетевая']],
  ['mindustry', 'Mindustry', 'GPL-3.0', 100000, 'кооп и PvP', 10, 'Anuken/Mindustry', ['стратегия', 'кооп']],
  ['luanti', 'Luanti (Minetest)', 'LGPL-2.1', 40000, 'свой сервер', 10, 'luanti-org/luanti', ['песочница', 'сетевая']],
  ['unvanquished', 'Unvanquished', 'GPL-3.0', 1000000, 'FPS/RTS до 32', 32, 'Unvanquished/Unvanquished', ['шутер', 'сетевая']],
  ['veloren', 'Veloren', 'GPL-3.0', 800000, 'MMO', 40, 'veloren/veloren', ['RPG', 'сетевая']],
  ['openttd', 'OpenTTD', 'GPL-2.0', 50000, 'кооп-сеть до 15', 15, 'OpenTTD/OpenTTD', ['симулятор', 'сетевая']],
  ['lila', 'Lichess', 'AGPL-3.0', 300000, 'шахматы 1 на 1', 2, 'lichess-org/lila', ['настольные', 'сетевая']]
].map(([id, title, license, sizeKb, modeLabel, players, repo, tags]) => ({
  id: `pc-${id}`,
  title,
  kind: 'pc',
  system: 'PC (открытый код)',
  mode: players > 2 ? 'ffa' : 'duel',
  modeLabel,
  players,
  license,
  sizeKb,
  tags,
  url: `https://github.com/${repo}`
}));

const EMULATORS = [
  ['aethersx2', 'AetherSX2 / NetherSX2', 'PlayStation 2', 'xyz.aethersx2.android', 'iso, chd'],
  ['ppsspp', 'PPSSPP', 'PSP', 'org.ppsspp.ppsspp', 'iso, cso, pbp'],
  ['duckstation', 'DuckStation', 'PlayStation 1', 'com.github.stenzek.duckstation', 'cue/bin, chd'],
  ['dolphin', 'Dolphin', 'GameCube / Wii', 'org.dolphinemu.dolphinemu', 'rvz, wbfs'],
  ['melonds', 'melonDS', 'Nintendo DS', 'me.magnum.melonds', 'nds'],
  ['mgba', 'mGBA', 'Game Boy / GBA', 'io.mgba.mgba', 'gba, gbc, gb'],
  ['mupen64', 'Mupen64Plus', 'Nintendo 64', 'org.mupen64plusae.v3.alpha', 'n64, z64'],
  ['retroarch', 'RetroArch', 'Мультисистема', 'com.retroarch', 'nes, md, sfc']
].map(([id, title, system, pkg, formats]) => ({
  id: `emu-${id}`,
  title,
  kind: 'emulator',
  system,
  mode: 'solo',
  modeLabel: 'оболочка',
  players: 1,
  license: 'GPL/BSD',
  sizeKb: 0,
  tags: ['эмулятор', formats],
  url: pkg
}));

function build() {
  const browser = collectBrowserGames();
  const all = [...browser, ...PC_PROJECTS, ...EMULATORS];
  const catalog = {
    version: 2,
    updated: new Date().toISOString().slice(0, 10),
    comment: 'Каталог Pocket One: открытые игры (MIT/Apache-2.0/GPL), эмуляторы и PC-проекты. Собран tools/build-android-catalog.mjs',
    total: all.length,
    modes: Object.entries(MODE_LABELS).map(([id, label]) => ({ id, label })),
    items: all
  };
  return catalog;
}

const catalog = build();
if (process.argv.includes('--check')) {
  const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  const next = JSON.stringify(catalog, null, 1);
  if (current.trim() !== next.trim()) {
    console.error('✗ consoles/catalog.json устарел — пересоберите: node tools/build-android-catalog.mjs');
    process.exit(1);
  }
  console.log(`✓ catalog.json актуален: ${catalog.total} записей`);
} else {
  writeFileSync(OUT, JSON.stringify(catalog, null, 1), 'utf8');
  const byKind = catalog.items.reduce((acc, item) => {
    acc[item.kind] = (acc[item.kind] || 0) + 1;
    return acc;
  }, {});
  console.log(`✓ записано ${catalog.total} записей → ${OUT}`);
  console.log('  ' + Object.entries(byKind).map(([k, n]) => `${k}: ${n}`).join(', '));
  const multiplayer = catalog.items.filter((i) => i.mode !== 'solo').length;
  console.log(`  сетевых/компанейских: ${multiplayer}`);
}
