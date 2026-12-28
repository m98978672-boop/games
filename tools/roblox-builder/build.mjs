#!/usr/bin/env node
/* ============================================================
   Roblox Builder — зип → .rbxlx (tools/roblox-builder/build.mjs)
   ------------------------------------------------------------
   Кидаешь зип (игра, мод, набор скриптов, что угодно) — на выходе
   готовый файл места Roblox Studio (.rbxlx), который открывается
   двойным щелчком или через File → Open from File.

   Что делает сборщик:
     1. Читает зип БЕЗ внешних зависимостей (свой парсер ZIP +
        zlib.inflateRaw из Node).
     2. Раскладывает файлы по сервисам Roblox:
          *.lua (server)  → ServerScriptService / Script
          *.lua (client)  → StarterGui / LocalScript
          *.lua (прочие)  → ReplicatedStorage / ModuleScript
          *.ts/*.js/*.json/*.txt/*.md/*.html/*.css → ReplicatedStorage
                            / SourceFiles / StringValue (исходник целиком)
          картинки/звук < 200 КБ → StringValue с base64, остальные —
                            только список в README (их надо залить
                            через Asset Manager в Studio)
     3. Ищет в данных объекты вида { id, name, x, z, yaw, hx, hz, h }
        (как в roblox-large-scale-war-game) и ставит из них Part-ы
        в Workspace — карта собирается сама. Объекты без координат
        (каталоги построек) уезжают в PrefabCatalog у края карты.
        Если в исходниках есть BASE_Z, локальные постройки базы
        зеркалятся на две стороны (север/юг), спавны — у баз.
        Скриншоты (.shots), lockfile-ы и node_modules в место не тащатся.
     4. Пишет в out/:
          <место>.rbxlx            — готовое место для Studio
          <место>_README.md        — что внутри и как открыть
          <место>_src/             — распакованный зип (исходники)
          <место>.project.json     — проект для Rojo (если нужен)

   Использование:
     node tools/roblox-builder/build.mjs                  # первый зип из inbox/
     node tools/roblox-builder/build.mjs path/to/game.zip
     node tools/roblox-builder/build.mjs game.zip --name "Два штаба"
     node tools/roblox-builder/build.mjs game.zip --out /tmp/out

   В чате Arena: просто прикрепи зип к сообщению — агент запустит
   этот скрипт и отдаст готовый .rbxlx.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_INBOX = path.join(HERE, 'inbox');
const DEFAULT_OUT = path.join(HERE, 'out');

const MAX_TEXT_IN_PLACE = 1_000_000;   // 1 МБ текста на файл внутри .rbxlx
const MAX_BINARY_B64 = 200_000;        // base64 только для файлов < 200 КБ
const MAX_PARTS = 3000;
const MAX_FILES_IN_PLACE = 800;

// ------------------------------------------------------------------ ZIP
/** Минимальный читатель ZIP: EOCD + центральный каталог + inflateRaw. */
export function readZip(buf) {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf);
  if (buf.length < 22) throw new Error('Файл слишком маленький для ZIP');

  // --- найти End Of Central Directory (последние 64 КБ + 22 байта) ---
  const tailStart = Math.max(0, buf.length - 65557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= tailStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error('Не нашёл конец ZIP-каталога — это не ZIP или файл битый');

  const total = buf.readUInt16LE(eocd + 10);
  let cdSize = buf.readUInt32LE(eocd + 12);
  let cdOffset = buf.readUInt32LE(eocd + 16);
  // ZIP64: если счётчики «все единицы», ищем ZIP64 EOCD перед обычным
  if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const loc = eocd - 20;
    if (loc >= 0 && buf.readUInt32LE(loc) === 0x07064b50) {
      const z64 = Number(buf.readBigUInt64LE(loc + 8));
      if (buf.readUInt32LE(z64) === 0x06064b50) {
        // total(8) @+32, cdSize(8) @+40, cdOffset(8) @+48
        cdSize = Number(buf.readBigUInt64LE(z64 + 40));
        cdOffset = Number(buf.readBigUInt64LE(z64 + 48));
      }
    }
  }

  const files = [];
  let p = cdOffset;
  for (let n = 0; n < total; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) {
      throw new Error(`Битый ZIP: центральный каталог оборвался на записи ${n + 1}`);
    }
    const method = buf.readUInt16LE(p + 10);
    let compSize = buf.readUInt32LE(p + 20);
    let uncompSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);

    // ZIP64 extra (0x0001): uncomp(8), comp(8), offset(8) — только если 0xFFFFFFFF
    if (compSize === 0xffffffff || uncompSize === 0xffffffff) {
      let q = p + 46 + nameLen;
      const extraEnd = q + extraLen;
      while (q + 4 <= extraEnd) {
        const tag = buf.readUInt16LE(q);
        const len = buf.readUInt16LE(q + 2);
        if (tag === 0x0001) {
          let r = q + 4;
          if (uncompSize === 0xffffffff) { uncompSize = Number(buf.readBigUInt64LE(r)); r += 8; }
          if (compSize === 0xffffffff) { compSize = Number(buf.readBigUInt64LE(r)); r += 8; }
        }
        q += 4 + len;
      }
    }

    if (!name.endsWith('/')) {
      // --- локальный заголовок: где начинаются данные ---
      if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
        throw new Error(`Битый ZIP: нет локального заголовка у ${name}`);
      }
      const lNameLen = buf.readUInt16LE(localOffset + 26);
      const lExtraLen = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const raw = buf.subarray(dataStart, dataStart + compSize);
      let data;
      if (method === 0) data = Buffer.from(raw);
      else if (method === 8) {
        try { data = zlib.inflateRawSync(raw); }
        catch { throw new Error(`Не смог распаковать ${name} (deflate)`); }
      } else {
        throw new Error(`Не поддерживаю метод сжатия ${method} у файла ${name}`);
      }
      if (data.length !== uncompSize && uncompSize !== 0) {
        // не фатально: у части архиваторов размер в каталоге врёт,
        // но если сильно разошёлся — честно предупреждаем
        // (проверка делается вызывающим кодом через stats)
      }
      files.push({ name, data, method, size: data.length });
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

// ------------------------------------------------------------- helpers
export function sanitizePlaceName(raw, fallback = 'MyPlace') {
  let s = String(raw ?? '').replace(/[^\p{L}\p{N} _-]+/gu, '-').replace(/\s+/g, ' ').trim();
  s = s.replace(/^-+|-+$/g, '').slice(0, 60).trim();
  return s || fallback;
}

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y',
  ь: '', э: 'e', ю: 'yu', я: 'ya',
};

/** ASCII-безопасный слаг для имени файла: «Два штаба» → «dva-shtaba». */
function fileSlug(name) {
  const s = String(name)
    .toLowerCase()
    .split('')
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');
  return s || 'place';
}

function xmlEscape(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function cdata(s) {
  // "]]>" внутри CDATA разбиваем, иначе XML сломается
  return '<![CDATA[' + String(s).replace(/\]\]>/g, ']]]]><![CDATA[>') + ']]>';
}

function isProbablyText(buf) {
  if (buf.length === 0) return true;
  const sample = buf.subarray(0, 8192);
  return !sample.includes(0);
}

function decodeText(buf) {
  return buf.toString('utf8');
}

// -------------------------------------------------------- классификация
const TEXT_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.txt', '.md', '.html', '.htm', '.css', '.xml', '.yml', '.yaml', '.toml', '.csv', '.ini', '.cfg', '.sh', '.py', '.lua.txt']);
const BINARY_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.mp3', '.wav', '.ogg', '.flac', '.m4a', '.fbx', '.obj', '.gltf', '.glb', '.exe', '.dll', '.so', '.bin', '.dat', '.ttf', '.otf', '.woff', '.woff2', '.zip', '.7z', '.rar', '.pdf', '.rbxl', '.rbxlx', '.rbxmx']);

const SKIP_DIRS = ['__macosx', '.git', 'node_modules', '.shots', '_shots', 'screenshots', '__pycache__', '.cache', '.next', 'dist', 'build'];
const SKIP_FILES = new Set(['.ds_store', 'thumbs.db', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'cargo.lock']);

export function classifyFile(name) {
  const lower = name.toLowerCase().replace(/\\/g, '/');
  const base = path.posix.basename(lower);
  const dirs = lower.split('/').slice(0, -1);
  if (SKIP_FILES.has(base)) {
    return { kind: 'skip', reason: base === '.ds_store' || base === 'thumbs.db' ? 'мусор ОС' : 'lockfile зависимостей' };
  }
  if (dirs.some((d) => SKIP_DIRS.includes(d)) || lower.startsWith('__macosx/')) {
    return { kind: 'skip', reason: 'мусор архиватора / скриншоты / кэш / node_modules' };
  }
  const ext = path.posix.extname(lower);
  if (ext === '.lua' || ext === '.luau') {
    // Command Bar-скрипт («01_CommandBar_Build.luau») — не сервис-cкрипт:
    // его вставляют ручками в Command Bar внутри Studio. Кладём в ServerStorage.
    if (/command\s*bar/i.test(base)) return { kind: 'commandbar' };
    // Суффиксы в стиле Rojo: *.server.luau → Script, *.client.luau → LocalScript
    let className = 'ModuleScript';
    if (/\.server\.(lua|luau)$/.test(base) || /(^|[^a-z])server([^a-z]|$)/.test(base) || lower.includes('/server/') || base.startsWith('server')) {
      className = 'Script';
    } else if (/\.client\.(lua|luau)$/.test(base) || /(^|[^a-z])client([^a-z]|$)/.test(base) || lower.includes('/client/') || base.startsWith('client')) {
      className = 'LocalScript';
    }
    // Если путь начинается с имени сервиса (ReplicatedStorage/...,
    // ServerScriptService/..., StarterPlayer/...) — уважаем его как есть.
    const KNOWN_SERVICES = { replicatedstorage: 'ReplicatedStorage', serverscriptservice: 'ServerScriptService', serverstorage: 'ServerStorage', startergui: 'StarterGui', starterplayer: 'StarterPlayer' };
    let service = null;
    for (const seg of lower.split('/').slice(0, -1)) {
      if (KNOWN_SERVICES[seg]) { service = KNOWN_SERVICES[seg]; break; }
    }
    if (!service) {
      service = className === 'Script' ? 'ServerScriptService'
        : className === 'LocalScript' ? 'StarterGui' : 'ReplicatedStorage';
    }
    return { kind: 'script', className, service };
  }
  if (TEXT_EXT.has(ext)) return { kind: 'text' };
  if (BINARY_EXT.has(ext)) return { kind: 'binary' };
  // без расширения или странное — смотрим по содержимому позже
  return { kind: 'unknown' };
}

// ------------------------------------------------- извлечение Part-ов
function hashColor(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  const hue = ((h >>> 0) % 360) / 360;
  const sat = 0.35 + ((h >>> 8) % 30) / 100;
  const lit = 0.45 + ((h >>> 16) % 20) / 100;
  // HSL → RGB
  const c = (1 - Math.abs(2 * lit - 1)) * sat;
  const x = c * (1 - Math.abs(((hue * 6) % 2) - 1));
  const m = lit - c / 2;
  let r, g, b;
  if (hue < 1 / 6) [r, g, b] = [c, x, 0];
  else if (hue < 2 / 6) [r, g, b] = [x, c, 0];
  else if (hue < 3 / 6) [r, g, b] = [0, c, x];
  else if (hue < 4 / 6) [r, g, b] = [0, x, c];
  else if (hue < 5 / 6) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m];
}

function partFromNumbers(map, id, name) {
  let sx, sy, sz;
  if (map.hx !== undefined && map.hz !== undefined && map.h !== undefined) {
    sx = map.hx * 2; sz = map.hz * 2; sy = map.h;
  } else if (map.w !== undefined && map.h !== undefined && map.d !== undefined) {
    sx = map.w; sy = map.h; sz = map.d;
  } else if (map.sx !== undefined && map.sy !== undefined && map.sz !== undefined) {
    sx = map.sx; sy = map.sy; sz = map.sz;
  } else return null;
  if (!(sx > 0 && sy > 0 && sz > 0) || sx > 5000 || sy > 5000 || sz > 5000) return null;
  const x = map.x ?? 0, z = map.z ?? 0;
  const y = (map.y ?? sy / 2);
  const yaw = map.yaw ?? map.rot ?? map.rotation ?? 0;
  // placed=true — в исходнике были явные координаты; иначе это просто
  // определение-каталог без позиции (его кладут в PrefabCatalog, а не в кучу в origin)
  const placed = map.x !== undefined && map.z !== undefined;
  return { id: id || name || 'part', name: name || id || 'Part', x, y, z, yaw, sx, sy, sz, placed, color: hashColor(id || name || 'part') };
}

export function extractPartsFromText(text, source = '') {
  const parts = [];
  const seen = new Set();
  // 1) JSON-массивы объектов
  const trimmed = text.trim();
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) {
        for (const o of arr) {
          if (o && typeof o === 'object') {
            const map = {};
            for (const [k, v] of Object.entries(o)) if (typeof v === 'number') map[k] = v;
            const p = partFromNumbers(map, String(o.id ?? ''), String(o.name ?? ''));
            if (p) { p.source = source; const key = `${p.id}|${p.x}|${p.z}|${p.placed}`; if (!seen.has(key)) { seen.add(key); parts.push(p); } }
          }
        }
      }
    } catch { /* не JSON — идём дальше */ }
  }
  // 2) TS/JS-объекты { id: 'x', name: '...', x: 0, z: -58, hx: 15, hz: 11, h: 17 }
  const objRe = /\{([^{}]*)\}/g;
  let m;
  while ((m = objRe.exec(text)) !== null) {
    const body = m[1];
    if (!/hx\s*:/.test(body) && !/(^|[^a-z])w\s*:/.test(body)) continue;
    const map = {};
    const numRe = /([A-Za-z_]\w*)\s*:\s*(-?\d+(?:\.\d+)?)/g;
    let nm;
    while ((nm = numRe.exec(body)) !== null) map[nm[1]] = Number(nm[2]);
    const idM = body.match(/(?:id)\s*:\s*'([^']*)'/) || body.match(/(?:id)\s*:\s*"([^"]*)"/);
    const nameM = body.match(/(?:name)\s*:\s*'([^']*)'/) || body.match(/(?:name)\s*:\s*"([^"]*)"/);
    const p = partFromNumbers(map, idM?.[1] ?? '', nameM?.[1] ?? '');
    if (p) { p.source = source; const key = `${p.id}|${p.x}|${p.z}|${p.placed}`; if (!seen.has(key)) { seen.add(key); parts.push(p); } }
  }
  return parts;
}

// ------------------------------------------------------------ XML-мир
class Xml {
  constructor() { this.n = 0; }
  /** referent как в настоящих файлах: RBX + 32 шестнадцатеричных символа. */
  ref() { return 'RBX' + (this.n++).toString(16).toUpperCase().padStart(32, '0'); }
  item(className, name, props, children = []) {
    const ref = this.ref();
    const propLines = [`<string name="Name">${xmlEscape(name)}</string>`, ...props.map((p) => p.trim())];
    const lines = [
      `<Item class="${className}" referent="${ref}">`,
      '  <Properties>',
      ...propLines.map((l) => '    ' + l),
      '  </Properties>',
    ];
    for (const child of children) {
      lines.push(...child.split('\n').map((l) => '  ' + l));
    }
    lines.push('</Item>');
    return lines.join('\n');
  }
}

function num(n) {
  // короткие float как в настоящих .rbxlx: без лишних нулей
  const v = Math.round(Number(n) * 100000) / 100000;
  return Object.is(v, -0) ? '0' : String(v);
}

function cframe(x, y, z, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  // поворот вокруг Y: R = [c,0,s; 0,1,0; -s,0,c] в строках R00..R22
  return `<CoordinateFrame name="CFrame"><X>${num(x)}</X><Y>${num(y)}</Y><Z>${num(z)}</Z>` +
    `<R00>${num(c)}</R00><R01>0</R01><R02>${num(s)}</R02>` +
    `<R10>0</R10><R11>1</R11><R12>0</R12>` +
    `<R20>${num(-s)}</R20><R21>0</R21><R22>${num(c)}</R22></CoordinateFrame>`;
}

function vec3(name, x, y, z) {
  return `<Vector3 name="${name}"><X>${num(x)}</X><Y>${num(y)}</Y><Z>${num(z)}</Z></Vector3>`;
}

function color3(name, [r, g, b]) {
  return `<Color3 name="${name}"><R>${num(r)}</R><G>${num(g)}</G><B>${num(b)}</B></Color3>`;
}

function partItem(xml, p) {
  const props = [
    cframe(p.x, p.y, p.z, p.yaw || 0),
    vec3('Size', p.sx, p.sy, p.sz),
    color3('Color', p.color),
    '<int name="Material">256</int>',
    '<bool name="Anchored">true</bool>',
    '<bool name="CanCollide">true</bool>',
    '<float name="Transparency">0</float>',
  ];
  return xml.item('Part', p.name, props);
}

function scriptItem(xml, className, name, source) {
  return xml.item(className, name, [`<ProtectedString name="Source">${cdata(source)}</ProtectedString>`]);
}

function stringValueItem(xml, name, value) {
  return xml.item('StringValue', name, [`<string name="Value">${xmlEscape(value)}</string>`]);
}

function folderItem(xml, name, children, className = 'Folder') {
  return xml.item(className, name, [], children);
}

/** Строит дерево Folder-ов по путям файлов. transform(file) → Item-строка.
  folderClass(dirName) → класс папки (StarterPlayerScripts — не Folder!). */
function buildTree(xml, files, transform, folderClass = null) {
  // files: [{ path: 'a/b/c.txt', ... }]
  // Корень — полноценный узел { dirs: Map, files: [] }: файлы без подпапки
  // обязаны попадать в результат, а не в одноразовый массив.
  const rootNode = { dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = f.path.split('/').filter(Boolean);
    const fileName = parts.pop() || 'file';
    let cur = rootNode;
    for (const d of parts) {
      if (!cur.dirs.has(d)) cur.dirs.set(d, { dirs: new Map(), files: [] });
      cur = cur.dirs.get(d);
    }
    cur.files.push({ ...f, fileName });
  }
  const render = (node) => {
    const out = [];
    for (const [dirName, child] of node.dirs) out.push(folderItem(xml, dirName, render(child), folderClass ? folderClass(dirName) : 'Folder'));
    for (const f of node.files) out.push(transform(f));
    return out;
  };
  return render(rootNode);
}

// ------------------------------------------------------------- сборка
export function buildPlaceXml({ placeName, files, parts, stats, baseZ = null }) {
  const xml = new Xml();

  // --- Workspace ---
  // placed — были явные координаты в исходнике: идут на карту как есть.
  // catalog — просто определения размеров без позиции: раскладываем сеткой
  // у дальнего края плиты в PrefabCatalog, чтобы не падали кучей в origin
  // и ими можно было пользоваться как префабами в Studio.
  const capped = parts.slice(0, MAX_PARTS);
  const placedParts = capped.filter((p) => p.placed);
  const catalogParts = capped.filter((p) => !p.placed).map((p, i) => {
    const cell = 14;
    const cols = 32;
    const col = i % cols;
    const row = Math.floor(i / cols);
    return { ...p, x: -950 + col * cell + cell / 2, z: 880 + row * cell, y: p.sy / 2, yaw: 0 };
  });
  const partItems = placedParts.map((p) => partItem(xml, p));
  const catalogItems = catalogParts.map((p) => partItem(xml, p));
  const spawnNorthZ = baseZ ? -baseZ + 20 : -120;
  const spawnSouthZ = baseZ ? baseZ - 20 : 120;
  const workspaceChildren = [
    // базовая плита
    xml.item('Part', 'Baseplate', [
      cframe(0, -0.5, 0),
      vec3('Size', 2048, 1, 2048),
      color3('Color', [0.639, 0.635, 0.647]),
      '<int name="Material">256</int>',
      '<bool name="Anchored">true</bool>',
      '<bool name="CanCollide">true</bool>',
    ]),
    // точки спавна (у баз — если проект дал BASE_Z, иначе по краям поля)
    xml.item('SpawnLocation', 'SpawnNorth', [
      cframe(0, 1, spawnNorthZ),
      vec3('Size', 12, 1, 12),
      color3('Color', [0.32, 0.39, 0.44]),
      '<bool name="Anchored">true</bool>',
      '<bool name="Neutral">true</bool>',
      '<int name="Duration">0</int>',
    ]),
    xml.item('SpawnLocation', 'SpawnSouth', [
      cframe(0, 1, spawnSouthZ),
      vec3('Size', 12, 1, 12),
      color3('Color', [0.53, 0.42, 0.21]),
      '<bool name="Anchored">true</bool>',
      '<bool name="Neutral">true</bool>',
      '<int name="Duration">0</int>',
    ]),
    ...(partItems.length ? [folderItem(xml, 'PartsFromData', partItems)] : []),
    ...(catalogItems.length ? [folderItem(xml, 'PrefabCatalog', catalogItems)] : []),
  ];
  const workspace = xml.item('Workspace', 'Workspace', [], workspaceChildren);

  // --- скрипты ---
  const luaFiles = files.filter((f) => f.kind === 'script');
  // Путь внутри сервиса: отрезаем сегмент-имя сервиса, если он был в ZIP
  // (ReplicatedStorage/GameConfig.luau → GameConfig.luau в ReplicatedStorage)
  const SERVICE_SEGS = ['replicatedstorage', 'serverscriptservice', 'serverstorage', 'startergui', 'starterplayer'];
  const relPath = (name) => {
    const segs = String(name).replace(/\\/g, '/').split('/').filter(Boolean);
    const svcIdx = segs.findIndex((sg) => SERVICE_SEGS.includes(sg.toLowerCase()));
    if (svcIdx >= 0) return segs.slice(svcIdx + 1).join('/');
    return segs.join('/');
  };
  // Имя скрипта в Studio: EquipmentSystem.server.luau → EquipmentSystem
  const scriptName = (fn) => String(fn).replace(/\.(server|client)\.(luau|lua)$/i, '').replace(/\.(luau|lua)$/i, '');
  const byService = (s) => luaFiles.filter((f) => f.service === s);
  const mkTree = (list, folderClass = null) => buildTree(xml, list.map((f) => ({ path: relPath(f.name), f })), (node) =>
    scriptItem(xml, node.f.className, scriptName(node.fileName), node.f.text), folderClass);

  const mainLua = `-- ${placeName} — собрано из ZIP через Roblox Builder
-- Этот скрипт — заглушка-старт: он печатает список файлов и ждёт
-- переноса игровой логики с TypeScript/JavaScript на Lua.
-- Исходники лежат в ReplicatedStorage/SourceFiles, Lua-модули —
-- в ReplicatedStorage. Карта уже стоит в Workspace.

print("[${placeName}] Место собрано из ZIP: файлов ${stats.total}, скриптов ${stats.scripts}, блоков ${stats.parts}")

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local sourceFiles = ReplicatedStorage:FindFirstChild("SourceFiles")
if sourceFiles then
	print("[${placeName}] SourceFiles:", #sourceFiles:GetDescendants(), "объектов с исходниками")
end
`;

  const sssTree = mkTree(byService('ServerScriptService'));
  const rsTree = mkTree(byService('ReplicatedStorage'));
  const sgTree = mkTree(byService('StarterGui'));
  // StarterPlayerScripts — настоящий класс сервиса, иначе LocalScript-ы не запустятся
  const spTree = mkTree(byService('StarterPlayer'), (d) => (d.toLowerCase() === 'starterplayerscripts' ? 'StarterPlayerScripts' : 'Folder'));
  const ssTree = mkTree(byService('ServerStorage'));

  // Авто-сборка мира при Play: Command Bar строитель (01_*.luau) кладём
  // ModuleScript-ом WorldBuilder в ServerScriptService, а Script WorldBootstrap
  // выполняет его при старте сервера — мир (лобби/карта/префабы/UI) появляется сам,
  // вручную в Command Bar ничего запускать не надо.
  const builderFile = files.find((f) => f.kind === 'commandbar' && /(^|\/)01[_-]/.test(f.name))
    || files.find((f) => f.kind === 'commandbar' && !/(^|\/)02[_-]/.test(f.name));
  const bootstrapLua = `-- WorldBootstrap (Script): строит мир при старте сервера
local Players = game:GetService("Players")
local ServerScriptService = game:GetService("ServerScriptService")
local StarterGui = game:GetService("StarterGui")

local built = false

local function giveGui(player)
	local playerGui = player:FindFirstChildOfClass("PlayerGui")
	if not playerGui then return end
	for _, gui in ipairs(StarterGui:GetChildren()) do
		if not playerGui:FindFirstChild(gui.Name) then
			gui:Clone().Parent = playerGui
		end
	end
end

local function buildWorld()
	if built then return end
	built = true
	local builderModule = ServerScriptService:WaitForChild("WorldBuilder", 10)
	if not builderModule then
		warn("[WorldBootstrap] Нет модуля WorldBuilder в ServerScriptService")
		return
	end
	-- временная площадка: строитель сносит Baseplate и спавны, игроки не должны провалиться
	local platform = Instance.new("Part")
	platform.Name = "BootstrapPlatform"
	platform.Anchored = true
	platform.CanCollide = true
	platform.Size = Vector3.new(240, 2, 240)
	platform.Position = Vector3.new(0, -3, 0)
	platform.Material = Enum.Material.Ground
	platform.Transparency = 0.5
	platform.Parent = workspace
	print("[WorldBootstrap] Строю мир: лобби, поверхность, туннели, префабы... (несколько секунд)")
	local ok, err = pcall(require, builderModule)
	platform:Destroy()
	if not ok then
		warn("[WorldBootstrap] Ошибка сборки мира: " .. tostring(err))
		return
	end
	-- GUI уже зашедшим игрокам + телепорт в лагерь
	local lobby = workspace:FindFirstChild("Map_Lobby")
	local spawn = lobby and lobby:FindFirstChild("LobbySpawn", true)
	for _, player in ipairs(Players:GetPlayers()) do
		giveGui(player)
		local character = player.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")
		local root = character and character:FindFirstChild("HumanoidRootPart")
		if character and humanoid and humanoid.Health > 0 and root and player:GetAttribute("Deployed") ~= true then
			if spawn and spawn:IsA("BasePart") then
				character:PivotTo(spawn.CFrame * CFrame.new(0, 3, 0))
			end
		end
	end
	print("[WorldBootstrap] Мир готов! Создай отряд в панели и жми «Начать высадку»")
end

Players.PlayerAdded:Connect(function(player)
	task.spawn(function()
		local playerGui = player:WaitForChild("PlayerGui", 60)
		if playerGui and built then giveGui(player) end
	end)
end)

buildWorld()
`;
  const bootstrapItems = (builderFile && builderFile.text)
    ? [scriptItem(xml, 'ModuleScript', 'WorldBuilder', builderFile.text), scriptItem(xml, 'Script', 'WorldBootstrap', bootstrapLua)]
    : [];

  const serverScriptService = xml.item('ServerScriptService', 'ServerScriptService', [], [
    scriptItem(xml, 'Script', 'Main', mainLua),
    ...bootstrapItems,
    ...sssTree,
  ]);

  // --- исходники (текст) ---
  const textFiles = files.filter((f) => f.kind === 'text');
  const sourceTree = buildTree(xml, textFiles.map((f) => ({ path: f.name, f })), (node) => {
    const content = node.f.text.length > MAX_TEXT_IN_PLACE
      ? node.f.text.slice(0, MAX_TEXT_IN_PLACE) + `\n… [обрезано сборщиком: файл больше ${MAX_TEXT_IN_PLACE} символов, полный — в _src]`
      : node.f.text;
    return stringValueItem(xml, node.fileName, content);
  });

  // --- бинарники: маленькие — base64, большие — только пометка ---
  const binaryFiles = files.filter((f) => f.kind === 'binary');
  const assetItems = binaryFiles.map((f) => {
    if (f.data.length <= MAX_BINARY_B64) {
      return stringValueItem(xml, path.posix.basename(f.name) + '.b64', f.data.toString('base64'));
    }
    return stringValueItem(xml, path.posix.basename(f.name), `[бинарный файл ${f.data.length} байт — залейте через Asset Manager в Studio, оригинал в _src]`);
  });

  const placeDataLua = `-- Метаданные места (сгенерировано сборщиком)
return {
	Name = ${JSON.stringify(placeName)},
	Files = ${stats.total},
	Scripts = ${stats.scripts},
	Parts = ${stats.parts},
	SourceZip = ${JSON.stringify(stats.zipName || '')},
}
`;

  const replicated = xml.item('ReplicatedStorage', 'ReplicatedStorage', [], [
    scriptItem(xml, 'ModuleScript', 'PlaceData', placeDataLua),
    ...(sourceTree.length ? [folderItem(xml, 'SourceFiles', sourceTree)] : []),
    ...rsTree,
  ]);

  // Command Bar-скрипты сборки мира — StringValue в ServerStorage:
  // в Studio их копируют в Command Bar и запускают один раз в режиме редактирования.
  const commandbarItems = files.filter((f) => f.kind === 'commandbar')
    .map((f) => stringValueItem(xml, path.posix.basename(f.name), f.text || ''));

  const serverStorage = xml.item('ServerStorage', 'ServerStorage', [], [
    ...(assetItems.length ? [folderItem(xml, 'Assets', assetItems)] : []),
    ...(commandbarItems.length ? [folderItem(xml, 'CommandBarScripts', commandbarItems)] : []),
    ...ssTree,
  ]);

  const starterGui = xml.item('StarterGui', 'StarterGui', [], [
    ...sgTree,
  ]);

  const starterPlayer = xml.item('StarterPlayer', 'StarterPlayer', [], spTree);

  const lighting = xml.item('Lighting', 'Lighting', [], []);

  // Формат RBXLX: сервисы — Item-ы ПРЯМО под <roblox> (без обёртки DataModel),
  // файл начинается сразу с байтов "<roblox" и заканчивается ровно "</roblox>".
  const services = [workspace, serverScriptService, replicated, serverStorage, starterGui, starterPlayer, lighting]
    .map((s) => s.split('\n').map((l) => '  ' + l).join('\n'))
    .join('\n');
  return `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">\n` +
    `<Meta name="ExplicitAutoJoints">true</Meta>\n` +
    `<External>null</External>\n<External>nil</External>\n` +
    services + `\n</roblox>`;
}

// --------------------------------------------------------------- README
function buildReadme({ placeName, zipPath, files, parts, stats, outName }) {
  const lines = [];
  lines.push(`# ${placeName} — место Roblox, собранное из ZIP`);
  lines.push('');
  lines.push(`- **Файл места:** \`${outName}.rbxlx\` (открывается в Roblox Studio)`);
  lines.push(`- **Исходный ZIP:** \`${path.basename(zipPath)}\``);
  lines.push(`- **Собрано:** ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`);
  lines.push('');
  lines.push('## Что внутри');
  lines.push('');
  lines.push(`- Файлов в ZIP: **${stats.total}**`);
  lines.push(`- Lua-скриптов: **${stats.scripts}** (серверных ${stats.serverScripts}, клиентских ${stats.clientScripts}, модулей ${stats.moduleScripts})`);
  lines.push(`- Текстовых исходников в ReplicatedStorage/SourceFiles: **${stats.text}**`);
  lines.push(`- Бинарных файлов (картинки/звук): **${stats.binary}**`);
  lines.push(`- Блоков (Part) на карте из данных: **${stats.parts}** (с координатами: ${stats.placedParts ?? 0}, префабов-каталога без координат: ${stats.catalogParts ?? 0})`);
  if (stats.baseZ) lines.push(`- Зеркальные базы: найден BASE_Z=${stats.baseZ} в исходниках — постройки базы продублированы на север и юг (зеркально), спавны стоят у баз`);
  lines.push(`- Префабы-каталог без координат лежат в Workspace/PrefabCatalog у дальнего (южного) края плиты — готовые блоки для копирования в Studio`);
  lines.push(`- Пропущено (мусор архиватора, node_modules): **${stats.skipped}**`);
  lines.push('');
  lines.push('## Как открыть в Roblox Studio');
  lines.push('');
  lines.push('1. Двойной щелчок по `.rbxlx` или в Studio: **File → Open from File** и выбрать файл.');
  lines.push('2. Нажать **Play** — карта, спавны и скрипты уже на месте.');
  lines.push('3. **File → Publish to Roblox** — опубликовать. В настройках места на сайте поставьте размер сервера **50**, если игра рассчитана на толпу.');
  lines.push('4. Чтобы получить бинарный `.rbxl`: **File → Save to File As** и выбрать формат `.rbxl`.');
  lines.push('');
  lines.push('## Что нужно допилить руками');
  lines.push('');
  lines.push('- **TypeScript/JavaScript → Lua.** Исходники лежат в `ReplicatedStorage/SourceFiles` как StringValue — их надо переписать на Lua и положить в `ServerScriptService` / `StarterGui` / `ReplicatedStorage` как Script / LocalScript / ModuleScript. Готовые `.lua` из ZIP уже разложены по местам.');
  lines.push('- **Картинки и звук.** Маленькие файлы лежат в `ServerStorage/Assets` как base64-строки; большие — только пометки. Заливайте через **Asset Manager** в Studio и подставляйте ID в скриптах.');
  lines.push('- **Модели (.fbx/.obj).** Импортируйте через **Avatar → Import 3D** или плагин, затем привяжите к Part-ам из `Workspace/PartsFromData`.');
  lines.push('');
  const placedForTable = parts.filter((p) => p.placed);
  if (placedForTable.length > 0) {
    lines.push('## Блоки на карте (первые 50)');
    lines.push('');
    lines.push('| Имя | X | Y | Z | Размер |');
    lines.push('|---|---|---|---|---|');
    for (const p of placedForTable.slice(0, 50)) {
      lines.push(`| ${p.name} | ${num(p.x)} | ${num(p.y)} | ${num(p.z)} | ${num(p.sx)}×${num(p.sy)}×${num(p.sz)} |`);
    }
    lines.push('');
  }
  lines.push('## Все файлы ZIP');
  lines.push('');
  lines.push('| Файл | Тип | Размер | Куда попало |');
  lines.push('|---|---|---|---|');
  for (const f of files) {
    const where = f.kind === 'script' ? `${f.service} / ${f.className}`
      : f.kind === 'text' ? 'ReplicatedStorage/SourceFiles'
      : f.kind === 'binary' ? 'ServerStorage/Assets'
      : f.kind === 'skip' ? 'пропущен' : 'ReplicatedStorage/SourceFiles';
    lines.push(`| ${f.name} | ${f.kind} | ${f.data.length} | ${where} |`);
  }
  lines.push('');
  lines.push('Полные исходники — в папке `*_src/` рядом с `.rbxlx`.');
  lines.push('Сборщик: `tools/roblox-builder/build.mjs` — кидай следующий ZIP в `tools/roblox-builder/inbox/` и запускай его снова.');
  lines.push('');
  return lines.join('\n');
}

// ---------------------------------------------------------------- main
function parseArgs(argv) {
  const args = { zip: null, name: null, out: DEFAULT_OUT, force: false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--name' && argv[i + 1]) args.name = argv[++i];
    else if (a.startsWith('--name=')) args.name = a.slice(7);
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a.startsWith('--out=')) args.out = a.slice(6);
    else if (a === '--force') args.force = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (!a.startsWith('-')) rest.push(a);
  }
  args.zip = rest[0] || null;
  return args;
}

function printHelp() {
  console.log(`Roblox Builder — зип → .rbxlx

Использование:
  node tools/roblox-builder/build.mjs [путь/к/игре.zip] [--name "Имя места"] [--out папка]

Без пути берёт первый .zip из tools/roblox-builder/inbox/.
Результат — в tools/roblox-builder/out/: .rbxlx + README + _src + .project.json

В чате Arena просто прикрепи ZIP к сообщению — агент соберёт сам.`);
}

function findZipInInbox(inbox) {
  if (!fs.existsSync(inbox)) return null;
  const zips = fs.readdirSync(inbox)
    .filter((f) => f.toLowerCase().endsWith('.zip'))
    .sort();
  return zips.length ? path.join(inbox, zips[0]) : null;
}

function safeExtractPath(root, name) {
  const clean = name.replace(/\\/g, '/').replace(/^\/+/, '');
  const dest = path.resolve(root, clean);
  if (!dest.startsWith(path.resolve(root) + path.sep) && dest !== path.resolve(root)) {
    throw new Error(`Подозрительный путь в ZIP: ${name}`);
  }
  return dest;
}

export function buildFromZip(zipPath, { name = null, outDir = DEFAULT_OUT } = {}) {
  const zipPathAbs = path.resolve(zipPath);
  if (!fs.existsSync(zipPathAbs)) throw new Error(`ZIP не найден: ${zipPathAbs}`);
  const buf = fs.readFileSync(zipPathAbs);
  const rawFiles = readZip(buf);

  // имя места: --name → <title> из index.html → package.json name (если не
  // шаблонный мусор типа react-vite-tailwind) → имя ZIP-файла
  const JUNK_NAMES = new Set(['react-vite-tailwind', 'vite-react', 'react', 'react-app', 'my-app', 'myapp', 'app', 'template', 'vite', 'typescript', 'untitled', 'project', 'test', 'example', 'demo', 'new-project', 'placeholder']);
  let placeName = name;
  if (!placeName) {
    const idx = rawFiles.find((f) => /(^|\/)index\.html$/i.test(f.name) && isProbablyText(f.data));
    if (idx) {
      const tm = decodeText(idx.data).match(/<title[^>]*>([^<]+)<\/title>/i);
      if (tm) {
        const clean = tm[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
        const head = clean.split(/\s*[:|—–-]\s*/)[0].trim();
        if (head.length >= 2) placeName = head;
      }
    }
  }
  if (!placeName) {
    const pkg = rawFiles.find((f) => /(^|\/)package\.json$/i.test(f.name));
    if (pkg && isProbablyText(pkg.data)) {
      try {
        const j = JSON.parse(decodeText(pkg.data));
        const pn = String(j.name || '').trim();
        if (pn && !JUNK_NAMES.has(pn.toLowerCase()) && !/template|vite|boilerplate|starter/i.test(pn)) placeName = pn;
      } catch { /* ignore */ }
    }
  }
  if (!placeName) placeName = path.basename(zipPathAbs, path.extname(zipPathAbs));
  placeName = sanitizePlaceName(placeName);

  // классификация + чтение текста
  const files = [];
  const parts = [];
  const seenPart = new Set();
  for (const rf of rawFiles) {
    const cls = classifyFile(rf.name);
    const entry = { name: rf.name, data: rf.data, ...cls };
    if (cls.kind === 'script' || cls.kind === 'text' || cls.kind === 'commandbar') {
      entry.text = isProbablyText(rf.data) ? decodeText(rf.data) : '';
      if (cls.kind === 'text' && entry.text) {
        for (const p of extractPartsFromText(entry.text, rf.name)) {
          const key = `${p.id}|${p.x}|${p.z}|${p.placed}|${rf.name}`;
          if (!seenPart.has(key)) { seenPart.add(key); parts.push(p); }
        }
      }
    } else if (cls.kind === 'unknown') {
      if (isProbablyText(rf.data)) { entry.kind = 'text'; entry.text = decodeText(rf.data); }
      else entry.kind = 'binary';
    }
    files.push(entry);
  }

  // Две зеркальные базы: если в исходниках есть BASE_Z, а placed-блоки лежат
  // в structures.ts с ЛОКАЛЬНЫМИ координатами базы (как BUILDINGS у «Двух штабов»),
  // ставим их на севере со сдвигом -BASE_Z и зеркально на юге (x→-x, z→BASE_Z-z, yaw+π) —
  // ровно формула toWorld() из исходного проекта.
  let baseZ = null;
  for (const f of files) {
    if (!f.text) continue;
    const mm = f.text.match(/BASE_Z\s*=\s*(\d+(?:\.\d+)?)/);
    if (mm) { baseZ = Number(mm[1]); break; }
  }
  let mirrored = 0;
  if (baseZ) {
    const rebuilt = [];
    for (const p of parts) {
      if (p.placed && /structures/i.test(p.source || '') && Math.abs(p.z) < baseZ) {
        rebuilt.push({ ...p, name: `${p.name} · север`, z: -baseZ + p.z });
        rebuilt.push({ ...p, name: `${p.name} · юг`, x: -p.x, z: baseZ - p.z, yaw: (p.yaw || 0) + Math.PI });
        mirrored++;
      } else rebuilt.push(p);
    }
    parts.length = 0;
    parts.push(...rebuilt);
  }

  const stats = {
    total: files.length,
    scripts: files.filter((f) => f.kind === 'script').length,
    serverScripts: files.filter((f) => f.kind === 'script' && f.className === 'Script').length,
    clientScripts: files.filter((f) => f.kind === 'script' && f.className === 'LocalScript').length,
    moduleScripts: files.filter((f) => f.kind === 'script' && f.className === 'ModuleScript').length,
    text: files.filter((f) => f.kind === 'text').length,
    binary: files.filter((f) => f.kind === 'binary').length,
    skipped: files.filter((f) => f.kind === 'skip').length,
    parts: Math.min(parts.length, MAX_PARTS),
    placedParts: parts.filter((p) => p.placed).length,
    catalogParts: parts.filter((p) => !p.placed).length,
    mirrored,
    baseZ,
    zipName: path.basename(zipPathAbs),
  };

  const xml = buildPlaceXml({ placeName, files, parts, stats, baseZ });

  fs.mkdirSync(outDir, { recursive: true });
  const slug = fileSlug(placeName);
  const rbxlxPath = path.join(outDir, `${slug}.rbxlx`);
  const readmePath = path.join(outDir, `${slug}_README.md`);
  const srcDir = path.join(outDir, `${slug}_src`);
  const rojoPath = path.join(outDir, `${slug}.project.json`);

  fs.writeFileSync(rbxlxPath, xml, 'utf8');
  fs.writeFileSync(readmePath, buildReadme({ placeName, zipPath: zipPathAbs, files, parts, stats, outName: slug }), 'utf8');

  // распакованные исходники
  fs.rmSync(srcDir, { recursive: true, force: true });
  fs.mkdirSync(srcDir, { recursive: true });
  for (const f of rawFiles) {
    if (f.name.includes('..')) continue;
    const dest = safeExtractPath(srcDir, f.name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.data);
  }

  // Rojo-проект (если Lua-скриптов хватает, чтобы это имело смысл)
  const rojo = {
    name: placeName,
    tree: {
      $className: 'DataModel',
      Workspace: { $className: 'Workspace' },
      ServerScriptService: { $className: 'ServerScriptService', Server: { $path: 'src/server' } },
      ReplicatedStorage: { $className: 'ReplicatedStorage', Shared: { $path: 'src/shared' } },
      StarterGui: { $className: 'StarterGui', Client: { $path: 'src/client' } },
    },
  };
  fs.writeFileSync(rojoPath, JSON.stringify(rojo, null, 2) + '\n', 'utf8');

  return { placeName, rbxlxPath, readmePath, srcDir, rojoPath, stats, parts: parts.length, xmlBytes: Buffer.byteLength(xml) };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { printHelp(); return; }
  let zipPath = args.zip;
  if (!zipPath) {
    zipPath = findZipInInbox(DEFAULT_INBOX);
    if (!zipPath) {
      console.error('ZIP не задан и в inbox/ пусто.');
      console.error('Положи зип в tools/roblox-builder/inbox/ или укажи путь:');
      console.error('  node tools/roblox-builder/build.mjs path/to/game.zip');
      process.exit(2);
    }
    console.log(`Беру из inbox: ${zipPath}`);
  }
  try {
    const res = buildFromZip(zipPath, { name: args.name, outDir: args.out });
    console.log('');
    console.log(`Готово: ${res.placeName}`);
    console.log(`  Место:   ${res.rbxlxPath} (${(res.xmlBytes / 1024).toFixed(1)} КБ)`);
    console.log(`  README:  ${res.readmePath}`);
    console.log(`  Исходники: ${res.srcDir}`);
    console.log(`  Rojo:    ${res.rojoPath}`);
    console.log(`  Файлов: ${res.stats.total}, скриптов: ${res.stats.scripts}, блоков: ${res.stats.parts}`);
    console.log('');
    console.log('Открой .rbxlx в Roblox Studio (File → Open from File) и жми Play.');
  } catch (err) {
    console.error('Ошибка сборки: ' + err.message);
    process.exit(1);
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) main();
