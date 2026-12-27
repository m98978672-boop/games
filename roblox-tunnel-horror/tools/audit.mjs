// Аудит шаблона Tunnel Rats '67 без Luau-VM и Roblox API-Dump:
// структура scene.json, геометрия, граф туннелей, патруль, контракт с манифестом,
// синтаксическая целостность Luau-сборщика, воспроизводимость builder.lua.
// Запуск: node tools/audit.mjs   (из папки проекта)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const scene = JSON.parse(read('src/data/scene.json'));
const manifestSrc = read('src/data/manifest.ts');

let fails = 0, warns = 0, oks = 0;
const fail = (m) => { fails++; console.log('FAIL  ' + m); };
const warn = (m) => { warns++; console.log('WARN  ' + m); };
const ok = (m) => { oks++; console.log('ok    ' + m); };

// ---------------------------------------------------------------- обход дерева
const all = [];
const dupes = [];
const badSize = [];
const badCFrame = [];
const farAway = new Set();
const tagsUsed = new Map();
const BASE_PART = new Set(['Part', 'WedgePart', 'CornerWedgePart', 'TrussPart', 'SpawnLocation', 'Seat']);
const GUI = new Set(['Frame', 'TextLabel', 'TextButton', 'ImageLabel', 'SurfaceGui', 'ScreenGui', 'BillboardGui']);
const NOT_A_RECORD = new Set(['Terrain']); // сервисные узлы, не считаются в логе классов

function walk(node, parent, service, p) {
  all.push({ node, parent, service, path: p });
  for (const t of node.t || []) tagsUsed.set(t, (tagsUsed.get(t) || 0) + 1);
  const props = node.p || {};
  if (BASE_PART.has(node.c)) {
    const s = props.Size;
    if (!Array.isArray(s) || s.length !== 3 || s.some((v) => !(typeof v === 'number' && v > 0))) badSize.push(p + ' → ' + JSON.stringify(s));
    const cf = props.CFrame;
    if (!cf || !Array.isArray(cf.p) || cf.p.length !== 3 || cf.p.some((v) => !Number.isFinite(v))) badCFrame.push(p + ' pos');
    else if (cf.r && (!Array.isArray(cf.r) || cf.r.length !== 9 || cf.r.some((v) => !Number.isFinite(v)))) badCFrame.push(p + ' rot');
    else if (cf.p.some((v) => Math.abs(v) > 6000)) farAway.add(node.n);
  } else if (GUI.has(node.c) && props.Size) {
    const s = props.Size;
    if (!Array.isArray(s) || s.length !== 4 || s.some((v) => !Number.isFinite(v))) badSize.push(p + ' UDim2 ' + JSON.stringify(s));
  }
  if (props.PrimaryPart) {
    const ref = String(props.PrimaryPart).replace(/^@/, '');
    if (!(node.ch || []).some((k) => k.n === ref)) fail(`${p}: PrimaryPart «@${ref}» не найден среди детей`);
  }
  const names = new Map();
  for (const k of node.ch || []) names.set(k.n, (names.get(k.n) || 0) + 1);
  for (const [n, c] of names) if (c > 1) dupes.push(`${p}/${n} ×${c}`);
  for (const k of node.ch || []) walk(k, node, service, p + '/' + k.n);
}
for (const [svc, v] of Object.entries(scene.services)) walk(v, null, svc, svc);

const byName = new Map();
for (const r of all) {
  if (!byName.has(r.node.n)) byName.set(r.node.n, []);
  byName.get(r.node.n).push(r);
}
const tagged = (t) => all.filter((r) => (r.node.t || []).includes(t));
const attr = (r) => r.node.a || {};

// ---------------------------------------------------------------- 1. дерево
console.log('=== 1. Дерево инстансов ===');
const logClasses = scene.log.classes;
const services = new Set(Object.keys(scene.services));
const treeClasses = {};
for (const r of all) {
  if (NOT_A_RECORD.has(r.node.c)) continue;
  treeClasses[r.node.c] = (treeClasses[r.node.c] || 0) + 1;
}
const delta = [];
for (const [cls, n] of Object.entries(treeClasses)) {
  if (services.has(cls)) continue;
  if ((logClasses[cls] || 0) !== n) delta.push(`${cls}: дерево ${n} ≠ лог ${logClasses[cls] || 0}`);
}
for (const cls of Object.keys(logClasses)) {
  if (cls === 'WeldConstraint') continue; // сварки пишутся только в лог, в дерево не экспортируются
  if ((treeClasses[cls] || 0) !== logClasses[cls]) delta.push(`${cls}: лог ${logClasses[cls]} ≠ дерево ${treeClasses[cls] || 0}`);
}
delta.length ? fail('счётчики классов расходятся с логом: ' + delta.join('; ')) : ok(`счётчики классов совпадают (${Object.keys(treeClasses).length} классов, ${all.length} узлов дерева)`);
const welds = logClasses.WeldConstraint || 0;
scene.log.instances === all.length + welds
  ? ok(`лог: ${scene.log.instances} инстансов = ${all.length} узлов + ${welds} WeldConstraint`)
  : fail(`арифметика лога не сходится: ${scene.log.instances} ≠ ${all.length} + ${welds}`);
ok(`сервисов: ${services.size}; деталей: ${all.filter((r) => BASE_PART.has(r.node.c)).length}; использований тегов: ${[...tagsUsed.values()].reduce((a, b) => a + b, 0)}`);

// ---------------------------------------------------------------- 2. геометрия
console.log('\n=== 2. Геометрия и ссылки ===');
badSize.length ? fail('Size нулевой/отрицательный/битый: ' + badSize.slice(0, 8).join(' | ')) : ok('все Size корректны (Vector3 у деталей, UDim2 из 4 чисел у GUI)');
badCFrame.length ? fail('CFrame битый: ' + badCFrame.slice(0, 8).join(' | ')) : ok('все CFrame конечные, поворот 3×3');
farAway.size ? warn('детали дальше ±6000 studs: ' + [...farAway].slice(0, 5).join(', ')) : ok('все детали в пределах ±6000 studs');
dupes.length ? warn(`дубли имён у одного родителя (Roblox разрешает, поиск по имени станет неоднозначным): ${dupes.length} шт., напр. ${dupes.slice(0, 3).join(' | ')}`) : ok('дублей имён среди соседей нет');

// ---------------------------------------------------------------- 3. граф туннелей
console.log('\n=== 3. Граф туннелей ===');
const junctions = tagged('TunnelJunction');
const rooms = tagged('TunnelRoom');
const corridors = tagged('TunnelSection');
const nodeNames = new Set([...junctions, ...rooms].map((r) => r.node.n));
ok(`узлов: ${junctions.length} развилок + ${rooms.length} комнат; коридоров: ${corridors.length}`);

const linksOf = (r) => String(attr(r).Links || '').split(',').map((s) => s.trim()).filter(Boolean);
const adj = new Map([...nodeNames].map((n) => [n, new Set()]));
const badCorridor = [];
for (const c of corridors) {
  const from = attr(c).From, to = attr(c).To;
  if (!nodeNames.has(from)) badCorridor.push(`${c.node.n}: From «${from}» не существует`);
  if (!nodeNames.has(to)) badCorridor.push(`${c.node.n}: To «${to}» не существует`);
  if (adj.has(from) && adj.has(to)) { adj.get(from).add(to); adj.get(to).add(from); }
}
badCorridor.length ? fail('коридоры с битыми концами: ' + badCorridor.join(' | ')) : ok('у всех коридоров From/To указывают на существующие узлы');

const asym = [];
for (const r of [...junctions, ...rooms]) {
  for (const l of linksOf(r)) {
    if (!nodeNames.has(l)) { asym.push(`${r.node.n}: Links → «${l}» не существует`); continue; }
    if (!adj.get(r.node.n)?.has(l)) asym.push(`${r.node.n} → ${l} (нет коридора)`);
  }
}
asym.length ? fail('Links расходятся с коридорами: ' + asym.slice(0, 8).join(' | ') + (asym.length > 8 ? ` … всего ${asym.length}` : '')) : ok('Links всех узлов симметричны From/To коридоров');

const start = 'N_Entry';
const seen = new Set([start]);
const queue = [start];
while (queue.length) for (const nb of adj.get(queue.shift()) || []) if (!seen.has(nb)) { seen.add(nb); queue.push(nb); }
const unreachable = [...nodeNames].filter((n) => !seen.has(n));
unreachable.length ? fail('недостижимы от N_Entry: ' + unreachable.join(', ')) : ok(`граф связен: все ${nodeNames.size} узлов достижимы от N_Entry`);

const kinds = {};
for (const c of corridors) kinds[attr(c).Kind] = (kinds[attr(c).Kind] || 0) + 1;
ok('типы коридоров: ' + Object.entries(kinds).map(([k, v]) => `${k}×${v}`).join(', '));
const crawl = tagged('CrawlZone');
ok(`лазы (CrawlZone): ${crawl.length}`);

// ---------------------------------------------------------------- 4. патруль
console.log('\n=== 4. Патруль и точки появления ===');
const wps = tagged('PatrolWaypoint');
const wpByNode = new Map(wps.map((r) => [attr(r).Node, r]));
ok(`точек патруля: ${wps.length} на ${nodeNames.size} узлов графа`);
const missingWp = [...nodeNames].filter((n) => !wpByNode.has(n));
missingWp.length ? warn('узлы без точки патруля: ' + missingWp.join(', ')) : ok('на каждый узел графа есть PatrolWaypoint');
const badWp = [];
for (const w of wps) {
  const l = String(attr(w).Links || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!l.length) badWp.push(`${w.node.n}: пустые Links`);
  for (const t of l) if (!wpByNode.has(t)) badWp.push(`${w.node.n} → «${t}» нет точки патруля`);
  if (typeof attr(w).Index !== 'number') badWp.push(`${w.node.n}: нет Index`);
}
badWp.length ? fail('патрульный граф битый: ' + badWp.slice(0, 8).join(' | ')) : ok('патрульный граф согласован, Index у всех точек');
const idxs = wps.map((w) => attr(w).Index).sort((a, b) => a - b);
idxs.every((v, i) => v === i + 1) ? ok(`Index патруля — сплошной 1..${idxs.length}`) : warn('Index патруля не сплошной: ' + idxs.join(','));

const enemySpawns = tagged('EnemySpawn');
const badSpawn = enemySpawns.filter((r) => attr(r).PatrolStart && !wpByNode.has(attr(r).PatrolStart));
badSpawn.length ? fail('EnemySpawn с неизвестным PatrolStart: ' + badSpawn.map((r) => r.node.n).join(', ')) : ok(`EnemySpawn: ${enemySpawns.length}, все PatrolStart ведут в существующие точки`);

const spawns = all.filter((r) => r.node.c === 'SpawnLocation');
const lobbySpawns = spawns.filter((r) => /Lobby/.test(r.path));
const surfaceSpawns = spawns.filter((r) => /Surface/.test(r.path));
ok(`SpawnLocation: ${spawns.length} (лобби ${lobbySpawns.length}, поверхность ${surfaceSpawns.length})`);
(lobbySpawns.length === 4 && surfaceSpawns.length === 4) ? ok('спавны под 4 игроков на месте') : warn('ожидалось 4 спавна в лобби + 4 на поверхности');

// ---------------------------------------------------------------- 5. контракт с манифестом
console.log('\n=== 5. Контракт с манифестом ===');
const noteTags = new Set([...manifestSrc.matchAll(/([A-Za-z_][A-Za-z0-9_]*):\s*'/g)].map((m) => m[1]));
const sceneTags = new Set(tagsUsed.keys());
const undocumented = [...sceneTags].filter((t) => !noteTags.has(t));
undocumented.length ? warn('теги без описания в TAG_NOTES: ' + undocumented.join(', ')) : ok(`все ${sceneTags.size} тегов сцены описаны в TAG_NOTES`);

const required = {
  'вход и шахта': ['TunnelEntrance', 'Ladder', 'HingeTarget'],
  'квестовые предметы': ['Intel_Documents', 'OldPaperMap_Pickup', 'RitualNote_1', 'RitualNote_2', 'RitualNote_3', 'Explosives_C4'],
  'концовки': ['Exit_True', 'Exit_False', 'Blast_Anchor', 'CursedHeart', 'ExtractionRadio', 'LeaveNowButton', 'Helicopter_UH1'],
  'лобби': ['LobbyRoom', 'StartZone', 'ModeBoard', 'EndingsBoard', 'ModeButton_Friends', 'ModeButton_Public'],
  'инструменты': ['Pistol', 'Flashlight', 'ChalkMarker', 'OldPaperMap', 'Handle'],
  'враги': ['Monster_TunnelHorror', 'NPC_Vietcong', 'HumanoidRootPart'],
  'HUD': ['HorrorHUD', 'LobbyUI', 'EndingScreenUI', 'AmmoLabel', 'BatteryLabel', 'OxygenBar', 'JumpscareOverlay', 'OldMapOverlay'],
  'пост-эффекты': ['HorrorAtmosphere', 'HorrorColorCorrection', 'UnderwaterColorCorrection', 'HorrorBloom', 'HorrorBlur', 'HorrorDepthOfField'],
  'звуковые группы': ['Ambience', 'SFX', 'Player', 'Enemies', 'Jumpscares', 'Underwater'],
};
for (const [group, names] of Object.entries(required)) {
  const miss = names.filter((n) => !byName.has(n));
  miss.length ? fail(`«${group}»: не найдено ${miss.join(', ')}`) : ok(`«${group}»: ${names.length}/${names.length} на месте`);
}
tagged('FinalFork').length ? ok('финальная развилка с тегом FinalFork есть') : fail('нет узла с тегом FinalFork (концовки 1/4/5)');

const remotes = scene.services.ReplicatedStorage.ch.find((c) => c.n === 'Remotes')?.ch || [];
const badRemote = remotes.filter((r) => !['ClientToServer', 'ServerToClient', 'Both'].includes(r.a?.Direction) || !r.a?.Description);
badRemote.length ? fail('Remote без Direction/Description: ' + badRemote.map((r) => r.n).join(', ')) : ok(`Remotes: ${remotes.length}, у всех заданы Direction и Description`);
const animations = scene.services.ReplicatedStorage.ch.find((c) => c.n === 'Animations')?.ch || [];
ok(`Animation-плейсхолдеров: ${animations.length}, у всех пустой AnimationId — вписать id в Studio`);
const sounds = all.filter((r) => r.node.c === 'Sound');
ok(`Sound: ${sounds.length}, пустых SoundId: ${sounds.filter((r) => !r.node.p?.SoundId).length} — вписать id`);

const questBad = [];
for (const room of rooms) {
  for (const item of String(attr(room).QuestItems || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    if (!byName.has(item)) questBad.push(`${room.node.n}: «${item}»`);
  }
}
questBad.length ? fail('QuestItems ссылаются на несуществующие объекты: ' + questBad.join(', ')) : ok('все QuestItems комнат существуют в дереве');

// ---------------------------------------------------------------- 6. Luau
console.log('\n=== 6. Luau-сборщик ===');
const luauDir = path.join(ROOT, 'src/luau');
const parts = fs.readdirSync(luauDir).filter((f) => /^0\d_.*\.lua$/.test(f)).sort();
const concat = parts.map((f) => fs.readFileSync(path.join(luauDir, f), 'utf8')).join('');
const builder = read('src/data/builder.lua');
concat === builder ? ok(`builder.lua === склейка ${parts.length} частей (${builder.length} Б) — сборка воспроизводима`) : fail(`builder.lua расходится со склейкой (${builder.length} vs ${concat.length} Б)`);

// сценарный лексер: убираем комментарии и строки, считаем блоки и скобки
function scan(src) {
  let i = 0, depth = 0, pendingDo = 0, paren = 0, brace = 0, bracket = 0, line = 1;
  const problems = [];
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === '-' && src[i + 1] === '-') {
      const m = src.slice(i).match(/^--\[(=*)\[/);
      if (m) {
        const close = ']' + m[1] + ']';
        const end = src.indexOf(close, i);
        if (end === -1) { problems.push(`незакрытый блочный комментарий со строки ${line}`); break; }
        line += (src.slice(i, end).match(/\n/g) || []).length;
        i = end + close.length; continue;
      }
      const nl = src.indexOf('\n', i);
      i = nl === -1 ? src.length : nl; continue;
    }
    if (c === '"' || c === "'") {
      const q = c; i++;
      while (i < src.length && src[i] !== q) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '\n') { problems.push(`незакрытая строка на строке ${line}`); i = src.length; break; }
        i++;
      }
      i++; continue;
    }
    if (c === '[' && (src[i + 1] === '[' || src[i + 1] === '=')) {
      const m = src.slice(i).match(/^\[(=*)\[/);
      if (m) {
        const close = ']' + m[1] + ']';
        const end = src.indexOf(close, i + m[0].length);
        if (end === -1) { problems.push(`незакрытая длинная строка на строке ${line}`); break; }
        line += (src.slice(i, end).match(/\n/g) || []).length;
        i = end + close.length; continue;
      }
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);
      if (word === 'function' || word === 'if' || word === 'for' || word === 'while') { depth++; if (word === 'for' || word === 'while') pendingDo++; }
      else if (word === 'repeat') depth++;
      else if (word === 'do') { if (pendingDo > 0) pendingDo--; else depth++; }
      else if (word === 'end' || word === 'until') { depth--; if (depth < 0) { problems.push(`лишний ${word} на строке ${line}`); depth = 0; } }
      i = j; continue;
    }
    if (c === '(') paren++; else if (c === ')') paren--; else if (c === '{') brace++; else if (c === '}') brace--; else if (c === '[') bracket++; else if (c === ']') bracket--;
    i++;
  }
  if (depth !== 0) problems.push(`незакрытых блоков: ${depth}`);
  if (paren !== 0) problems.push(`дисбаланс (): ${paren}`);
  if (brace !== 0) problems.push(`дисбаланс {}: ${brace}`);
  if (bracket !== 0) problems.push(`дисбаланс []: ${bracket}`);
  return problems;
}
const luaProblems = scan(builder);
luaProblems.length ? fail('Luau-сборщик: ' + luaProblems.slice(0, 6).join(' | ')) : ok(`Luau-сборщик сбалансирован: блоки/скобки/строки сходятся (${builder.split('\n').length} строк)`);

console.log(`\nИТОГО: ${fails} ошибок, ${warns} предупреждений, ${oks} проверок ok`);
process.exit(fails ? 1 : 0);
