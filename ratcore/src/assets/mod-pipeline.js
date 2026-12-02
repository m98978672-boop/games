// ИИ добавляет мод сам: от просьбы словами до подключённого мода.
//
// Здесь два пути, и оба важны:
//
//   1. СВОЙ мод внутри движка (.ratmod). ИИ описывает, что нужно (рецепты,
//      правила, пофайловые ассеты), движок собирает пакет, ПРОВЕРЯЕТ его
//      песочницей и квотой — и, если чисто, подключает сам. Опасное не
//      подключается никогда: мод с сетью, диском, процессами или eval
//      отбивается до запуска.
//
//   2. Мод ДЛЯ MINECRAFT (ресурспак + датапак). Собирается целиком и без Java,
//      но ставится файлами в папку игры. Здесь движок на диск не пишет, поэтому
//      «сам» означает: собрал, проверил, отдал готовый .zip и точный план
//      раскладки. Записать эти файлы — работа хоста, а не движка.
//
// Одна честная граница: «ИИ сам добавляет» не значит «ИИ обходит проверку».
// Автопуть использует ровно ту же песочницу, что и ручной: если мод опасен,
// он не подключится ни автоматически, ни вручную.

import { RatCoreError } from '../core/seal.js';
import { textureFromPattern, blockModelFromBoxes, buildResourcePack, buildModBundle, installPlan, fileSize } from './mod-build.js';
import { scanPackage, scanCode } from './mod-antivirus.js';
import { buildZip, inspectZip, packFormatFor, blocksToCommands } from './minecraft-datapack.js';
import { minecraftModelBoxes, prepareAsset, sniffFormat } from './mod-market.js';
import { toBase64 } from './mesh-inspect.js';
import { sha256Hex } from './mod-market.js';

/** Безопасное имя мода: то же правило, что у Minecraft и у .ratmod. */
export function checkModName(name) {
  const id = String(name || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{2,64}$/.test(id)) {
    throw new RatCoreError('RC-104', `Недопустимое имя мода «${name}»`,
      'Только строчные латинские буквы, цифры, точка, подчёркивание и дефис: 2..64 символа. Например my_town.');
  }
  return id;
}

const safeFile = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '_');

/**
 * Разобрать просьбу на детали сборки. Это не «понимание речи», а честное
 * извлечение того, что ИИ и так знает: имя, текстуры, блоки, команды.
 *
 * Если чего-то не хватает — не выдумываем, а говорим, что именно нужно.
 */
export function planFromRequest(request = {}) {
  const text = String(request.prompt || request.text || '').trim();
  const notes = [];
  let name = request.name ? checkModName(request.name) : null;
  if (!name) {
    // Имя из просьбы — только латиница, иначе Minecraft его не примет.
    const latin = (text.match(/[a-zA-Z][a-zA-Z0-9_-]{2,31}/) || [])[0];
    name = latin ? latin.toLowerCase() : 'ratcore_mod';
    if (!request.name) notes.push(`имя не задано — взял «${name}»; своё имя передайте полем name`);
  }

  // Числа берём простым правилом, без «понимания речи»: если ИИ знает, что
  // нужно, он передаёт поля; если пишет словами — читаем очевидное.
  const pickNumber = (re, fallback) => {
    const m = re.exec(text);
    return m ? Number(m[1]) : fallback;
  };
  const textures = request.textures != null
    ? Number(request.textures)
    : pickNumber(/(\d+)\s*(?:шт\.?\s*)?(?:текстур|texture)/i, 1);
  const blocks = request.blocks != null ? Number(request.blocks) : pickNumber(/(\d+)\s*(?:модел|блок)/i, 0);
  const commands = request.commands != null ? Number(request.commands) : pickNumber(/(\d+)\s*команд/i, 0);
  const wants = [];
  if (textures > 0) wants.push(`текстур: ${textures}`);
  if (blocks > 0) wants.push(`моделей блоков: ${blocks}`);
  if (commands > 0) wants.push(`команд: ${commands}`);
  if (request.functions && request.functions.length) wants.push(`функций: ${request.functions.length}`);

  return {
    name,
    textures: Math.max(0, Math.min(64, Math.floor(textures))),
    blocks: Math.max(0, Math.min(64, Math.floor(blocks))),
    commands: Math.max(0, Math.min(2000, Math.floor(commands))),
    notes,
    words: wants.length ? `соберу «${name}»: ${wants.join(', ')}` : `соберу «${name}»: только паспорт набора, без файлов`,
  };
}

/**
 * Собрать СВОЙ мод для движка (.ratmod): пакет, проверка, и — по желанию —
 * подключение. Возвращает то, что можно сразу отдать mod.pack/mod.mount.
 */
export function buildEngineMod({
  id, name, version = '1.0.0', author = 'ai', requires = [],
  recipes = [], rules = [], assets = [], scripts = [],
  texturePattern = null, palette = null, blocks = [], functions = [],
} = {}) {
  const modId = checkModName(id || name || 'ratcore_mod');
  const manifest = {
    id: modId,
    name: String(name || modId),
    version: String(version),
    author: String(author),
    requires: (Array.isArray(requires) ? requires : []).map(String),
  };

  // Ресурсы мода — только процедурные: текстура из палитры и модель из
  // кубиков. Сырых пикселей и вершин здесь быть не может, иначе это обход
  // ToolGuard (RC-101), и такой мод не пройдёт проверку.
  const modAssets = (Array.isArray(assets) ? assets : []).slice();
  if (texturePattern) {
    const tex = textureFromPattern(texturePattern, { palette: palette || {} });
    modAssets.push({
      id: `${modId}_texture`,
      kind: 'texture',
      recipe: { type: 'pattern', pattern: texturePattern, palette: palette || {} },
      width: tex.width,
      height: tex.height,
      sha256: sha256Hex(tex.bytes),
      // Байты не кладём: их соберёт движок по рецепту — так пакет остаётся
      // маленьким, а проверка видит рецепт, а не «готовый блоб».
    });
  }
  const modRecipes = (Array.isArray(recipes) ? recipes : []).slice();
  for (const b of (Array.isArray(blocks) ? blocks : [])) {
    // Коробка в формате игры: from/to. Нет координат — куб по умолчанию.
    const box = {
      from: Array.isArray(b.from) ? b.from : [0, 0, 0],
      to: Array.isArray(b.to) ? b.to : [16, 16, 16],
    };
    const model = blockModelFromBoxes([box]);
    modRecipes.push({
      id: `${modId}_${safeFile(b.name || 'block')}`,
      kind: 'block',
      boxes: [box],
      model: model.model,
    });
  }

  const payload = {
    manifest,
    recipes: modRecipes,
    rules: (Array.isArray(rules) ? rules : []).map(String),
    assets: modAssets,
    scripts: (Array.isArray(scripts) ? scripts : []).map(String),
  };

  // Проверка ДО упаковки: то же, чем проверяют чужие моды.
  const findings = [];
  for (const src of payload.scripts) {
    const scan = scanCode(src);
    if (!scan.allowed) findings.push({ where: 'scripts', rules: scan.rules, verdict: scan.verdict });
  }
  for (const rule of payload.rules) {
    const scan = scanCode(rule);
    if (!scan.allowed) findings.push({ where: 'rules', rules: scan.rules, verdict: scan.verdict });
  }

  return {
    modId,
    manifest,
    payload,
    findings,
    allowed: findings.length === 0,
    words: findings.length
      ? `мод «${modId}» собран, но в нём есть опасное (${[...new Set(findings.flatMap((f) => f.rules))].join(', ')}) — подключать нельзя`
      : `мод «${modId}» собран: рецептов ${payload.recipes.length}, ассетов ${payload.assets.length}, правил ${payload.rules.length}`,
    honesty: 'Скрипты и правила проверяются тем же фильтром, что и чужие моды. Ресурсы описаны рецептами (палитра, кубики), а не сырыми байтами — иначе это обход ToolGuard.',
  };
}

/**
 * Собрать мод ДЛЯ MINECRAFT: ресурспак + датапак, версия под игру, готовый
 * .zip и план раскладки. Всё, что игра принимает файлами.
 */
export function buildMinecraftMod({
  name, description = 'RatCore', version = '1.21.4',
  textures = [], models = [], sounds = [], blocks = [], functions = [],
  compress = true,
} = {}) {
  const ns = checkModName(name || 'ratcore');
  const fmt = packFormatFor(version, { kind: 'resourcepack' });
  if (!fmt.known) {
    throw new RatCoreError('RC-309', `Версия игры «${version}» неизвестна`,
      `${fmt.words} Известно: ${fmt.table.slice(-4).join('; ')}`);
  }
  const dpFmt = packFormatFor(version, { kind: 'datapack' });

  // Для движка: набор файлов + план. Для хоста: .zip, который игра видит сразу.
  const bundle = buildModBundle({
    name: ns,
    description,
    texturePattern: textures[0] && textures[0].pattern ? textures[0].pattern : null,
    palette: textures[0] && textures[0].palette ? textures[0].palette : null,
    blocks,
    functions,
  });

  const zip = buildZip(bundle.files.map((f) => ({ path: f.path, content: f.content, bytes: f.bytes })), { compress });
  const check = inspectZip(zip.bytes);
  const plan = installPlan(bundle);

  return {
    kind: 'minecraft-neo-mod',
    name: ns,
    version,
    packFormat: { resourcepack: fmt.format, datapack: dpFmt.format },
    bundle,
    zip: {
      bytes: zip.bytes.length,
      base64: toBase64(zip.bytes),
      words: zip.words,
      verified: check.ok,
      checks: check.words,
    },
    plan,
    words: `мод для Minecraft «${ns}»: ${bundle.words}, архив ${zip.packedBytes} Б, pack_format ${fmt.format}/${dpFmt.format}`,
    honesty: bundle.honest,
    limits: [
      'Новых блоков с поведением здесь нет: это Java-мод, и без компилятора Java его не собрать.',
      'Звук — WAV. Minecraft ждёт OGG: файл WAV в наборе игра не проиграет, пока его не переконвертируют.',
      'Движок не пишет на диск: .zip и пути отдаются хосту, записывает их он.',
    ],
  };
}

export function addMod(request = {}, host = {}) {
  const target = String(request.target || (request.minecraft || request.game === 'minecraft' ? 'minecraft' : 'engine'));
  const plan = planFromRequest(request);

  if (target === 'minecraft') {
    const built = buildMinecraftMod({
      name: request.name || plan.name,
      description: request.description || request.prompt || 'RatCore',
      version: request.version || request.gameVersion || '1.21.4',
      textures: request.textures || [],
      models: request.models || [],
      sounds: request.sounds || [],
      blocks: request.blocksList || request.blockModels || [],
      functions: request.functions || [],
    });
    return {
      target,
      added: false,
      ready: true,
      // «Добавлено» для игры — это файлы. Движок их не пишет, поэтому честно:
      built,
      words: `собрал ${built.words}. Осталось положить архив в папку игры: ${built.plan.files.length} файлов, ${built.plan.words}.`,
      next: built.plan.steps,
      approval: 'minecraft-файлы не запускаются в движке: их ставит человек в свою игру, и это его решение',
    };
  }

  const built = buildEngineMod({
    id: request.id || request.name || plan.name,
    name: request.name || plan.name,
    version: request.version,
    author: request.author,
    requires: request.requires,
    recipes: request.recipes,
    rules: request.rules,
    assets: request.assets,
    scripts: request.scripts,
    texturePattern: request.texturePattern,
    palette: request.palette,
    blocks: request.blockModels || [],
    functions: request.functions,
  });

  if (!built.allowed) {
    return {
      target,
      added: false,
      ready: false,
      built,
      words: built.words,
      why: 'мод с опасными возможностями не подключается ни автоматически, ни вручную',
    };
  }

  const modManager = host.modManager;
  if (!modManager) {
    return {
      target,
      added: false,
      ready: true,
      built,
      words: `мод «${built.modId}» собран и проверен, но подключать некому: хост не передал modManager.`,
      next: ['передайте host.modManager (движок создаёт его сам при pack:mods)', 'вызовите mod.pack({ manifest, recipes, rules, assets, scripts }) → mod.mount'],
    };
  }

  // Упаковка и подключение — ровно те же вызовы, что делает человек руками.
  const packed = modManager.pack(built.payload);
  const validation = modManager.validate({ packageBytes: packed.packageBytes, quotaPct: request.quotaPct ?? 10 });
  if (!validation.valid) {
    return {
      target,
      added: false,
      ready: false,
      built,
      packed: { modId: packed.modId, fileName: packed.fileName, bytes: Number(packed.packedBytes), rawBytes: packed.rawBytes, packageBytes: packed.packageBytes.length },
      words: `мод «${built.modId}» не прошёл проверку песочницы: ${validation.errors.join('; ')}`,
      why: 'отклонён валидацией — это защита, а не ошибка сборки',
    };
  }
  const mounted = modManager.mount({ packageBytes: packed.packageBytes, quotaPct: request.quotaPct ?? 10 });
  return {
    target,
    added: true,
    ready: true,
    built,
    packed: { modId: packed.modId, fileName: packed.fileName, bytes: Number(packed.packedBytes), rawBytes: packed.rawBytes, packageBytes: packed.packageBytes.length, codecId: packed.codecId },
    mounted,
    words: `мод «${built.modId}» добавлен и подключён: пакет ${Number(packed.packedBytes)} Б (сырых ${packed.rawBytes} Б), квота ${mounted.quotaPct}%`,
    honesty: 'Мод подключён в песочнице с квотой CPU. При перерасходе движок поставит его на паузу, а не уронит игру.',
  };
}

/** Что ИИ умеет с модами — одним списком, чтобы не угадывал. */
export function modCapabilities() {
  return {
    can: [
      'собрать свой мод движка (.ratmod): рецепты, правила, пофайловые ассеты — и подключить его',
      'собрать мод для Minecraft: ресурспак + датапак, .zip и план раскладки',
      'сделать текстуру (PNG из палитры), модель блока (кубики), звук (WAV)',
      'проверить чужой мод и файл: антивирус по возможностям + очистка',
      'принять ссылку из интернета: проверить адрес, разобрать файл, подготовить установку',
    ],
    cannot: [
      'обойти проверку: автопуть использует ту же песочницу, что и ручной',
      'собрать Java-мод с новыми блоками: нужен компилятор Java',
      'записать файлы на диск: план и .zip отдаются хосту',
      'поставить чужой файл без подтверждения человека',
    ],
    words: 'Свой мод — собираю и подключаю сам, если он чистый. Мод для Minecraft — собираю и отдаю архив с путями. Чужое — только с подтверждением человека.',
  };
}
