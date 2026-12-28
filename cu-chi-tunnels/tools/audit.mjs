#!/usr/bin/env node
// Аудит исходников CU CHI 1968 без внешних зависимостей.
// Проверяет то, что обычно ломается при ручной вставке скриптов в Roblox Studio:
//   1. файлы из структуры проекта существуют и описаны в README;
//   2. имена RemoteEvent / BindableFunction / BindableEvent в GameConfig,
//      Builder и в вызовах Net.Event("Ключ") совпадают;
//   3. все ATTR.* / TAGS.* / NotifyKinds.* реально объявлены в GameConfig;
//   4. в коде нет заглушек (TODO / «добавьте код сами» / пустых функций);
//   5. префабы из MapGenerator.PREFABS существуют в Builder;
//   6. ключевые игровые объекты и настройки Part 1/Part 2 на месте;
//   7. (опционально) синтаксис Luau, если установлен пакет luau-web.
//
// Запуск: node cu-chi-tunnels/tools/audit.mjs

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const EXPECTED_FILES = [
  'README.md',
  'CuChi1968.rbxlx',
  'studio/Builder.luau',
  'tools/build-place.mjs',
  'src/ReplicatedStorage/Modules/GameConfig.luau',
  'src/ReplicatedStorage/Modules/AudioConfig.luau',
  'src/ReplicatedStorage/Modules/AudioManager.luau',
  'src/ReplicatedStorage/Modules/Net.luau',
  // Part 1
  'src/ServerScriptService/EquipmentSystem.luau',
  'src/StarterPlayer/StarterPlayerScripts/FirstPersonController.luau',
  'src/StarterPlayer/StarterPlayerScripts/EquipmentInput.luau',
  // Part 2
  'src/ServerScriptService/MapGenerator.luau',
  'src/ServerScriptService/LobbyManager.luau',
  'src/ServerScriptService/CharacterService.luau',
  'src/ServerScriptService/SoldierMorphSystem.luau',
  'src/ServerScriptService/RoundDirector.luau',
  'src/ServerScriptService/TrapSystem.luau',
  'src/ServerScriptService/EnemyAI.luau',
  'src/ServerScriptService/JumpscareSystem.luau',
  'src/ServerScriptService/EndingSystem.luau',
  'src/ServerScriptService/BakeWorld.luau',
  'src/StarterPlayer/StarterPlayerScripts/LobbyClient.luau',
  'src/StarterPlayer/StarterPlayerScripts/MapClient.luau',
  'src/StarterPlayer/StarterPlayerScripts/JumpscareClient.luau',
]

const problems = []
const notes = []

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const fail = (message) => problems.push(message)

// ---------------------------------------------------------------------------
// 1. Файлы и README
// ---------------------------------------------------------------------------
for (const rel of EXPECTED_FILES) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    fail(`нет файла ${rel}`)
  }
}

const luauFiles = EXPECTED_FILES.filter((rel) => rel.endsWith('.luau') && fs.existsSync(path.join(ROOT, rel)))
const sources = Object.fromEntries(luauFiles.map((rel) => [rel, read(rel)]))
const allSource = Object.values(sources).join('\n')
const readme = fs.existsSync(path.join(ROOT, 'README.md')) ? read('README.md') : ''

for (const rel of EXPECTED_FILES) {
  const base = path.basename(rel, '.luau')
  if (!readme.includes(base)) fail(`README.md не описывает ${base} — путь в Explorer должен быть у каждого скрипта`)
}

// ---------------------------------------------------------------------------
// 2. Remote-имена: GameConfig, Builder и фактические вызовы
// ---------------------------------------------------------------------------
const config = sources['src/ReplicatedStorage/Modules/GameConfig.luau']
const builder = sources['studio/Builder.luau']

const eventsBlock = config.slice(config.indexOf('Events = {'), config.indexOf('Bindables = {'))
const bindablesBlock = config.slice(config.indexOf('Bindables = {'), config.indexOf('BindableEvents = {'))
const bindableEventsBlock = config.slice(config.indexOf('BindableEvents = {'), config.indexOf('NotifyKinds = {'))

const configEvents = new Set([...eventsBlock.matchAll(/=\s*"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]))
const configBindables = new Set([...bindablesBlock.matchAll(/=\s*"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]))
const configBindableEvents = new Set([...bindableEventsBlock.matchAll(/=\s*"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]))

const builderEventsBlock = builder.slice(
  builder.indexOf('local remoteEvents = {'),
  builder.indexOf('for _, name in ipairs(remoteEvents)')
)
const builderEvents = new Set([...builderEventsBlock.matchAll(/"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]))

const builderBindableLine = builder.match(/local bindableNames = \{([^}]*)\}/)
const builderBindables = new Set(
  builderBindableLine ? [...builderBindableLine[1].matchAll(/"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]) : []
)

const builderBindableEventLine = builder.match(/local bindableEventNames = \{([^}]*)\}/)
const builderBindableEvents = new Set(
  builderBindableEventLine
    ? [...builderBindableEventLine[1].matchAll(/"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1])
    : []
)

const compareSets = (configSet, builderSet, label) => {
  for (const name of configSet) {
    if (!builderSet.has(name)) fail(`GameConfig объявляет ${name}, а Builder его не создаёт (${label})`)
  }
  for (const name of builderSet) {
    if (!configSet.has(name)) fail(`Builder создаёт ${name}, которого нет в GameConfig (${label})`)
  }
}
compareSets(configEvents, builderEvents, 'RemoteEvent')
compareSets(configBindables, builderBindables, 'BindableFunction')
compareSets(configBindableEvents, builderBindableEvents, 'BindableEvent')

// Каждый вызов Net.Event("Ключ") / Net.Bindable("Ключ") / Net.BindableEvent("Ключ")
const keyChecks = [
  { pattern: /Net\.Event\("([A-Za-z0-9]+)"\)/g, known: new Set([...eventsBlock.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*)\s*=/gm)].map((m) => m[1])), label: 'RemoteEvent' },
  { pattern: /Net\.Bindable\("([A-Za-z0-9]+)"\)/g, known: new Set([...bindablesBlock.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*)\s*=/gm)].map((m) => m[1])), label: 'BindableFunction' },
  { pattern: /Net\.BindableEvent\("([A-Za-z0-9]+)"\)/g, known: new Set([...bindableEventsBlock.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*)\s*=/gm)].map((m) => m[1])), label: 'BindableEvent' },
]
for (const [rel, source] of Object.entries(sources)) {
  for (const check of keyChecks) {
    for (const match of source.matchAll(check.pattern)) {
      if (!check.known.has(match[1])) {
        fail(`${rel}: Net.${check.label}("${match[1]}") — ключа нет в GameConfig.Remotes`)
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Атрибуты и теги: используются только объявленные
// ---------------------------------------------------------------------------
function blockKeys(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker, start)
  const block = source.slice(start, end)
  return new Set([...block.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*)\s*=/gm)].map((m) => m[1]))
}

const attributeKeys = blockKeys(config, 'GameConfig.Attributes = {', 'GameConfig.Tags = {')
const tagKeys = blockKeys(config, 'GameConfig.Tags = {', '-- 4. ПЕРСОНАЖ')
const notifyKeys = blockKeys(config, 'NotifyKinds = {', '},\n}')

for (const rel of luauFiles) {
  const source = sources[rel]
  for (const match of source.matchAll(/\bATTR\.([A-Za-z0-9]+)/g)) {
    if (!attributeKeys.has(match[1])) fail(`${rel}: ATTR.${match[1]} не объявлен в GameConfig.Attributes`)
  }
  for (const match of source.matchAll(/\bTAGS\.([A-Za-z0-9]+)/g)) {
    if (!tagKeys.has(match[1])) fail(`${rel}: TAGS.${match[1]} не объявлен в GameConfig.Tags`)
  }
  for (const match of source.matchAll(/NotifyKinds\.([A-Za-z0-9]+)/g)) {
    if (!notifyKeys.has(match[1])) fail(`${rel}: NotifyKinds.${match[1]} не объявлен`)
  }
}

// ---------------------------------------------------------------------------
// 4. Заглушки
// ---------------------------------------------------------------------------
const forbidden = [/--\s*TODO/i, /--\s*FIXME/i, /добавьте код сами/i, /your code here/i]
for (const [rel, source] of Object.entries(sources)) {
  for (const pattern of forbidden) {
    if (pattern.test(source)) fail(`${rel}: найден маркер заглушки ${pattern}`)
  }
  const badLine = source.split('\n').find((line) => /^\s*\.\.\.\s*$/.test(line))
  if (badLine !== undefined) fail(`${rel}: заглушка "${badLine.trim()}"`)
}

// ---------------------------------------------------------------------------
// 5. Префабы MapGenerator существуют в Builder
// ---------------------------------------------------------------------------
const mapGenerator = sources['src/ServerScriptService/MapGenerator.luau']
const prefabBlock = mapGenerator.slice(mapGenerator.indexOf('local PREFABS = {'), mapGenerator.indexOf('-- Коннекторы префабов'))
const prefabNames = new Set([...prefabBlock.matchAll(/"((?:S[123]_|Room_)[A-Za-z0-9_]+)"/g)].map((m) => m[1]))
if (prefabNames.size === 0) fail('MapGenerator: не найдено ни одного имени префаба в PREFABS')
for (const name of prefabNames) {
  if (!builder.includes(`"${name}"`)) fail(`MapGenerator требует префаб "${name}", а Builder его не создаёт`)
}

// ---------------------------------------------------------------------------
// 6. Ключевые игровые объекты и настройки
// ---------------------------------------------------------------------------
const requiredObjects = [
  'Room_HQ',
  'Room_Warehouse',
  'Room_Medbay',
  'Room_Torture',
  'Room_DeepSector',
  'SecretAltarRoom',
  'Exit_True',
  'Exit_False',
  'Map_Extraction',
  'BulkheadGate',
  'SectorValve',
  'Blast_Anchor',
  'Intel_Documents',
  'OldPaperMap_Pickup',
  'Explosives_C4',
  'RustKey_Crowbar',
  'CursedHeart',
  'JumpscareCamAnchor',
  'Trap_PunjiPit',
  'Trap_BambooWhip',
  'Trap_SpikedPendulum',
  'Trap_TripwireGrenade',
  'Trap_CartridgeSpike',
  'Trap_SpiderHole',
  'Trap_BambooViper',
  'Trap_FalseCollapse',
  'NPC_Vietcong_Scout',
  'NPC_Vietcong_Guard',
  'NPC_Vietcong_Sapper',
  'Monster_TunnelHorror',
  'Soldier_Commander',
  'Soldier_Medic',
  'Soldier_RTO',
  'Soldier_Assault',
  'HorrorHUD',
  'LobbyUI',
  'OldMapOverlay',
  'WallMarkWheel',
  'EndingScreenUI',
  'EntryPoint',
  'ExitPoint',
  'CrawlZone',
  'Map_Generated',
  'Map_Lobby',
  'Map_Surface',
  'EndingsBoard',
  'Spawn_Surface_',
  'OxygenFrame',
]
for (const name of requiredObjects) {
  if (!builder.includes(`"${name}"`)) fail(`Builder не создаёт "${name}" (требуется GameConfig/README)`)
}

const requiredConfig = [
  'UsePlaceTeleport',
  'SectorSeedAttempts',
  'RoomOverlapPadding',
  'C4EscapeSeconds',
  'OxygenDrainSeconds',
  'LowOxygenThreshold',
  'ValveNoiseRadius',
  'TransitionRoomSize',
  'SectorY',
  'SegmentCounts',
  'M1911Magazine',
  'FullBatterySeconds',
  'FilmGrainTexture',
]
for (const key of requiredConfig) {
  if (!config.includes(key)) fail(`GameConfig не содержит обязательную настройку ${key}`)
}

const requiredRuntime = [
  ['src/ServerScriptService/RoundDirector.luau', ['RatHole', 'Oxygen', 'HasCursedHeart']],
  ['src/ServerScriptService/MapGenerator.luau', ['ValidateCriticalPath', 'SectorSeedAttempts', 'GetBoundingBox']],
  ['src/ServerScriptService/LobbyManager.luau', ['IsFriendsWithAsync', 'UsePlaceTeleport']],
  ['src/ServerScriptService/SoldierMorphSystem.luau', ['Massless', 'HideInFirstPerson']],
  ['src/ServerScriptService/EnemyAI.luau', ['PathfindingService', 'JumpscareCamAnchor']],
  ['src/StarterPlayer/StarterPlayerScripts/MapClient.luau', ['MapGraph', 'Exit_True']],
]
for (const [rel, needles] of requiredRuntime) {
  const source = sources[rel] || ''
  for (const needle of needles) {
    if (!source.includes(needle)) fail(`${rel}: отсутствует обязательный фрагмент "${needle}"`)
  }
}

// ---------------------------------------------------------------------------
// 7. Необязательная проверка синтаксиса Luau
// ---------------------------------------------------------------------------
let syntaxChecked = 0
try {
  const { LuauState } = await import('luau-web')
  const state = await LuauState.createAsync()
  for (const [rel, source] of Object.entries(sources)) {
    const result = state.loadstring(source, rel, false)
    if (typeof result === 'string') fail(`${rel}: синтаксис Luau — ${result}`)
    else syntaxChecked += 1
  }
} catch {
  notes.push('пакет luau-web не установлен — синтаксис Luau не проверялся (npm i --no-save luau-web)')
}

// ---------------------------------------------------------------------------
// Итог
// ---------------------------------------------------------------------------
const lineCount = allSource.split('\n').length
console.log('CU CHI 1968 — аудит')
console.log(`  файлов: ${EXPECTED_FILES.length}, строк Luau: ${lineCount}`)
console.log(`  RemoteEvent: ${configEvents.size}, BindableFunction: ${configBindables.size}, BindableEvent: ${configBindableEvents.size}`)
console.log(`  атрибутов: ${attributeKeys.size}, тегов: ${tagKeys.size}, Notify kinds: ${notifyKeys.size}`)
console.log(`  префабов в PREFABS: ${prefabNames.size}, обязательных объектов: ${requiredObjects.length}`)
if (syntaxChecked > 0) console.log(`  синтаксис Luau: ${syntaxChecked} файлов OK`)
for (const note of notes) console.log(`  i ${note}`)
if (problems.length > 0) {
  console.error('\nПРОБЛЕМЫ:')
  for (const problem of problems) console.error(`  ✗ ${problem}`)
  process.exit(1)
}
console.log('\nOK: контракты сервера/клиента/Builder согласованы.')
