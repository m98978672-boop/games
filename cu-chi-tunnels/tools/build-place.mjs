#!/usr/bin/env node
// Сборка готового места Roblox Studio: cu-chi-tunnels/CuChi1968.rbxlx
//
// Что делает: упаковывает ВСЕ скрипты проекта в .rbxlx ровно по тем путям,
// которые описаны в README.md, и кладёт в ServerScriptService Script "Builder",
// который при Play собирает лагерь, поляну, префабы, солдат, врагов, ловушки и UI.
//
// Почему мир строится на Play, а не лежит в файле: геометрию создаёт Luau-сценарий
// (studio/Builder.luau, ~2500 строк, тысячи деталей). Упаковщик не исполняет Luau —
// он гарантирует, что в местах Explorer всё уже на своих местах, а Builder
// идемпотентен и отрабатывает за доли секунды при старте сервера.
//
// Запуск: node cu-chi-tunnels/tools/build-place.mjs
// Результат: cu-chi-tunnels/CuChi1968.rbxlx (открывается через File → Open from File).

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'CuChi1968.rbxlx')

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

// Переводы строк уходят в XML как символьные ссылки (&#10;): так исходник остаётся
// внутри одного элемента и НЕ получает отступов от форматирования файла —
// иначе Luau-код в месте был бы сдвинут на 4-8 пробелов в каждой строке.
const escapeXml = (text) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r\n/g, '\n')
    .replace(/\n/g, '&#10;')
    .replace(/\t/g, '&#9;')

let referent = 0
const nextRef = () => `RBX${referent++}`

/** Один Item: свойства + вложенные элементы. */
function item(className, name, extraProperties, children) {
  const ref = nextRef()
  const props = [`<string name="Name">${escapeXml(name)}</string>`, ...(extraProperties || [])]
  const lines = [`  <Item class="${className}" referent="${ref}">`, '    <Properties>']
  for (const prop of props) lines.push(`      ${prop}`)
  lines.push('    </Properties>')
  for (const child of children || []) lines.push(indent(child, 4))
  lines.push('  </Item>')
  return lines.join('\n')
}

function indent(text, spaces) {
  const pad = ' '.repeat(spaces)
  return text
    .split('\n')
    .map((line) => (line.length > 0 ? pad + line : line))
    .join('\n')
}

function sourceScript(className, name, source, disabled) {
  const props = [`<ProtectedString name="Source">${escapeXml(source)}</ProtectedString>`]
  if (disabled !== undefined) props.push(`<bool name="Disabled">${disabled}</bool>`)
  return item(className, name, props)
}

function folder(name, children) {
  return item('Folder', name, [], children)
}

function stringValue(name, value) {
  return item('StringValue', name, [`<string name="Value">${escapeXml(value)}</string>`])
}

// ---------------------------------------------------------------------------
// Состав проекта (пути совпадают с README §1)
// ---------------------------------------------------------------------------
const modules = [
  ['GameConfig', 'src/ReplicatedStorage/Modules/GameConfig.luau'],
  ['AudioConfig', 'src/ReplicatedStorage/Modules/AudioConfig.luau'],
  ['AudioManager', 'src/ReplicatedStorage/Modules/AudioManager.luau'],
  ['Net', 'src/ReplicatedStorage/Modules/Net.luau'],
]

const serverModules = [
  ['SoldierMorphSystem', 'src/ServerScriptService/SoldierMorphSystem.luau'],
  ['MapGenerator', 'src/ServerScriptService/MapGenerator.luau'],
]

const serverScripts = [
  ['EquipmentSystem', 'src/ServerScriptService/EquipmentSystem.luau'],
  ['CharacterService', 'src/ServerScriptService/CharacterService.luau'],
  ['LobbyManager', 'src/ServerScriptService/LobbyManager.luau'],
  ['RoundDirector', 'src/ServerScriptService/RoundDirector.luau'],
  ['TrapSystem', 'src/ServerScriptService/TrapSystem.luau'],
  ['EnemyAI', 'src/ServerScriptService/EnemyAI.luau'],
  ['JumpscareSystem', 'src/ServerScriptService/JumpscareSystem.luau'],
  ['EndingSystem', 'src/ServerScriptService/EndingSystem.luau'],
  // Инструмент разработчика: запекает мир в файл в режиме Run (F8). Выключен.
  ['BakeWorld', 'src/ServerScriptService/BakeWorld.luau', true],
]

const clientScripts = [
  ['FirstPersonController', 'src/StarterPlayer/StarterPlayerScripts/FirstPersonController.luau'],
  ['EquipmentInput', 'src/StarterPlayer/StarterPlayerScripts/EquipmentInput.luau'],
  ['LobbyClient', 'src/StarterPlayer/StarterPlayerScripts/LobbyClient.luau'],
  ['MapClient', 'src/StarterPlayer/StarterPlayerScripts/MapClient.luau'],
  ['JumpscareClient', 'src/StarterPlayer/StarterPlayerScripts/JumpscareClient.luau'],
]

// ---------------------------------------------------------------------------
// Сервисы
// ---------------------------------------------------------------------------
const readme = folder('ЧИТАЙ_МЕНЯ — CU CHI 1968', [
  stringValue('1_Что_это', 'Готовое место Roblox Studio: все скрипты уже на своих путях (см. README.md в репозитории).'),
  stringValue('2_Как_запустить', 'Открой место и нажми Play. Script "Builder" в ServerScriptService соберёт лагерь, поляну с люком, все префабы трёх ярусов, солдат, врагов, ловушек и интерфейс (это доли секунды).'),
  stringValue('3_Что_дальше', 'В лагере: LobbyUI → «СОЗДАТЬ ОТРЯД» → «ВЫСАДКА В ТУННЕЛИ». Отряд окажется у люка на поляне (X = +700).'),
  stringValue('4_Публикация', 'File → Publish to Roblox As…; Game Settings: Max Players = 30, Enable Studio Access to API Services. PlaceId впиши в GameConfig.Session.TeleportPlaceId и поставь UsePlaceTeleport = true.'),
  stringValue('5_Хочешь_мир_в_файле', 'После первого Play сделай File → Save (Ctrl+S): собранная геометрия останется в месте, а Builder можно отключить.'),
  stringValue('6_Тени', 'Lighting → Technology выставляется только в Properties (Studio), из скрипта нельзя. Поставь ShadowMap — это финальный вид ретро-реалистики.'),
])

// Временная точка спавна: серверные Script стартуют вместе с загрузкой места,
// поэтому персонаж не должен успеть упасть в пустоту до того, как Builder
// построит лагерь (это доли секунды). Деталь невидимая и не мешает движению.
const temporarySpawn = item('SpawnLocation', 'Spawn_Временный', [
  '<bool name="Anchored">true</bool>',
  '<bool name="CanCollide">false</bool>',
  '<float name="Transparency">1</float>',
  '<Vector3 name="size"><X>16</X><Y>1</Y><Z>16</Z></Vector3>',
  '<CoordinateFrame name="CFrame"><X>0</X><Y>2</Y><Z>34</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>',
])

const workspaceItem = item('Workspace', 'Workspace', [], [readme, temporarySpawn])

const lightingItem = item('Lighting', 'Lighting', [
  '<float name="Brightness">0.15</float>',
  '<float name="ClockTime">2.4</float>',
  '<float name="GeographicLatitude">11</float>',
  '<float name="ExposureCompensation">-0.35</float>',
  '<float name="FogStart">6</float>',
  '<float name="FogEnd">52</float>',
  '<bool name="GlobalShadows">true</bool>',
  '<float name="EnvironmentDiffuseScale">0.12</float>',
  '<float name="EnvironmentSpecularScale">0.05</float>',
])

const replicatedStorageItem = item('ReplicatedStorage', 'ReplicatedStorage', [], [
  folder(
    'Modules',
    modules.map(([name, rel]) => sourceScript('ModuleScript', name, read(rel), undefined))
  ),
])

const serverScriptServiceItem = item('ServerScriptService', 'ServerScriptService', [], [
  // Builder первым: он создаёт ReplicatedStorage/Remotes, Tools, ServerStorage и мир.
  sourceScript('Script', 'Builder', read('studio/Builder.luau'), false),
  ...serverModules.map(([name, rel]) => sourceScript('ModuleScript', name, read(rel), undefined)),
  // Третий элемент — Disabled: BakeWorld лежит в месте выключенным, его включает сам разработчик.
  ...serverScripts.map(([name, rel, disabled]) =>
    sourceScript('Script', name, read(rel), disabled === undefined ? false : disabled)
  ),
])

const starterPlayerScriptsItem = item(
  'StarterPlayerScripts',
  'StarterPlayerScripts',
  [],
  clientScripts.map(([name, rel]) => sourceScript('LocalScript', name, read(rel), false))
)

const starterPlayerItem = item('StarterPlayer', 'StarterPlayer', [], [starterPlayerScriptsItem])

const serverStorageItem = item('ServerStorage', 'ServerStorage', [], [])
const starterGuiItem = item('StarterGui', 'StarterGui', [], [])

const document = `<?xml version="1.0" encoding="utf-8"?>
<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">
  <External>null</External>
  <External>nil</External>
  <Meta name="ExplicitAutoJoints">true</Meta>
${indent(workspaceItem, 2)}
${indent(lightingItem, 2)}
${indent(serverStorageItem, 2)}
${indent(replicatedStorageItem, 2)}
${indent(serverScriptServiceItem, 2)}
${indent(starterGuiItem, 2)}
${indent(starterPlayerItem, 2)}
</roblox>
`

fs.writeFileSync(OUT, document, 'utf8')

const scriptCount = modules.length + serverModules.length + serverScripts.length + clientScripts.length + 1
console.log(`CuChi1968.rbxlx собран:`)
console.log(`  путь: ${path.relative(process.cwd(), OUT)}`)
console.log(`  размер: ${(fs.statSync(OUT).size / 1024).toFixed(1)} КБ`)
console.log(`  скриптов в месте: ${scriptCount} (+ Builder)`)
