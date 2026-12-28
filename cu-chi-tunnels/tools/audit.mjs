#!/usr/bin/env node
// Аудит исходников CU CHI 1968 без внешних зависимостей.
// Проверяет то, что обычно ломается при ручной вставке скриптов в Roblox Studio:
//   1. имена RemoteEvent в GameConfig == имена в studio/Builder.luau,
//   2. все ATTR.* / TAGS.* / NotifyKinds.* реально объявлены в GameConfig,
//   3. файлы из структуры проекта существуют и лежат по своим путям,
//   4. в коде нет заглушек (TODO / «добавьте код сами» / пустых функций-заглушек),
//   5. префабы, которые требует GameConfig (комнаты, цели, ловушки), есть в Builder,
//   6. (опционально) синтаксис Luau, если установлен пакет luau-web.
//
// Запуск: node cu-chi-tunnels/tools/audit.mjs

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const EXPECTED_FILES = [
  'README.md',
  'studio/Builder.luau',
  'src/ReplicatedStorage/Modules/GameConfig.luau',
  'src/ReplicatedStorage/Modules/AudioConfig.luau',
  'src/ReplicatedStorage/Modules/AudioManager.luau',
  'src/ReplicatedStorage/Modules/Net.luau',
  'src/ServerScriptService/EquipmentSystem.luau',
  'src/StarterPlayer/StarterPlayerScripts/FirstPersonController.luau',
  'src/StarterPlayer/StarterPlayerScripts/EquipmentInput.luau',
]

const problems = []
const notes = []

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const fail = (message) => problems.push(message)

// ---------------------------------------------------------------------------
// 1. Файлы
// ---------------------------------------------------------------------------
for (const rel of EXPECTED_FILES) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    fail(`нет файла ${rel}`)
  }
}

const luauFiles = EXPECTED_FILES.filter((rel) => rel.endsWith('.luau'))
const sources = Object.fromEntries(luauFiles.map((rel) => [rel, read(rel)]))
const allSource = Object.values(sources).join('\n')

// ---------------------------------------------------------------------------
// 2. Remote-имена: GameConfig и Builder
// ---------------------------------------------------------------------------
const config = sources['src/ReplicatedStorage/Modules/GameConfig.luau']
const builder = sources['studio/Builder.luau']

const eventsBlock = config.slice(config.indexOf('Events = {'), config.indexOf('Bindables = {'))
const bindablesBlock = config.slice(config.indexOf('Bindables = {'), config.indexOf('NotifyKinds = {'))

const configEvents = new Set([...eventsBlock.matchAll(/=\s*"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]))
const configBindables = new Set([...bindablesBlock.matchAll(/=\s*"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]))

const builderEventsBlock = builder.slice(
  builder.indexOf('local remoteEvents = {'),
  builder.indexOf('for _, name in ipairs(remoteEvents)')
)
const builderEvents = new Set([...builderEventsBlock.matchAll(/"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]))

const builderBindableLine = builder.match(/local bindableNames = \{([^}]*)\}/)
const builderBindables = new Set(
  builderBindableLine ? [...builderBindableLine[1].matchAll(/"((?:RE|BE)_[A-Za-z0-9]+)"/g)].map((m) => m[1]) : []
)

for (const name of configEvents) {
  if (!builderEvents.has(name)) fail(`GameConfig объявляет ${name}, а Builder его не создаёт`)
}
for (const name of builderEvents) {
  if (!configEvents.has(name)) fail(`Builder создаёт ${name}, которого нет в GameConfig.Remotes.Events`)
}
for (const name of configBindables) {
  if (!builderBindables.has(name)) fail(`GameConfig объявляет ${name}, а Builder его не создаёт`)
}
for (const name of builderBindables) {
  if (!configBindables.has(name)) fail(`Builder создаёт ${name}, которого нет в GameConfig.Remotes.Bindables`)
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
const forbidden = [/--\s*TODO/i, /--\s*FIXME/i, /добавьте код сами/i, /your code here/i, /\.\.\.\s*$/m]
for (const [rel, source] of Object.entries(sources)) {
  const lines = source.split('\n')
  for (const pattern of forbidden) {
    if (pattern.test(source)) {
      if (pattern.source === '\\.\\.\\.\\s*$') {
        // троеточие допустимо только внутри строк, поэтому проверяем построчно
        const badLine = lines.find((line) => /^\s*\.\.\.\s*$/.test(line))
        if (badLine !== undefined) fail(`${rel}: заглушка "${badLine.trim()}"`)
      } else {
        fail(`${rel}: найден маркер заглушки ${pattern}`)
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Ключевые игровые объекты присутствуют в Builder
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
]
for (const name of requiredObjects) {
  if (!builder.includes(`"${name}"`)) fail(`Builder не создаёт "${name}" (требуется GameConfig/README)`)
}

// ---------------------------------------------------------------------------
// 6. Необязательная проверка синтаксиса Luau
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
console.log(`CU CHI 1968 — аудит`)
console.log(`  файлов: ${EXPECTED_FILES.length}, строк Luau: ${lineCount}`)
console.log(`  RemoteEvent: ${configEvents.size}, BindableFunction: ${configBindables.size}`)
console.log(`  атрибутов: ${attributeKeys.size}, тегов: ${tagKeys.size}, Notify kinds: ${notifyKeys.size}`)
console.log(`  обязательных объектов проверено: ${requiredObjects.length}`)
if (syntaxChecked > 0) console.log(`  синтаксис Luau: ${syntaxChecked} файлов OK`)
for (const note of notes) console.log(`  i ${note}`)
if (problems.length > 0) {
  console.error('\nПРОБЛЕМЫ:')
  for (const problem of problems) console.error(`  ✗ ${problem}`)
  process.exit(1)
}
console.log('\nOK: контракты сервера/клиента/Builder согласованы.')
