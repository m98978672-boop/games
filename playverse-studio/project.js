import { MAX_SCRIPT_LENGTH, scanSafeScript } from './safe-script.js';
import { createDefaultBotConfig, validateBotConfig } from './bot-ai.js';

export const PROJECT_VERSION = 1;
export const MAX_PROJECT_BYTES = 1_000_000;
export const MAX_OBJECTS = 500;
export const MAX_SCRIPT_COUNT = 100;
export const MAX_TEXT_LENGTH = 60;
export const OBJECT_TYPES = new Set(['box', 'sphere', 'cylinder', 'cone', 'capsule', 'plane', 'sprite', 'wedge', 'truss']);
export const SURFACE_TYPES = new Set(['plastic', 'metal', 'neon', 'glass']);

const finite = (value, fallback, min = -10_000, max = 10_000) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};
const clamp = (value, min, max, fallback) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
const byteLength = (value) => typeof TextEncoder === 'function' ? new TextEncoder().encode(value).byteLength : value.length;
const cleanText = (value, fallback, max = MAX_TEXT_LENGTH) => {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
  return cleaned || fallback;
};

export function createDefaultProject(now = new Date().toISOString()) {
  return {
    format: 'playverse-studio-project',
    version: PROJECT_VERSION,
    metadata: { name: 'Новый мир', createdAt: now, updatedAt: now },
    mode: '3d',
    objects: [
      { id: 'baseplate', name: 'Baseplate', type: 'plane', role: 'ground', position: [0, -0.08, 0], rotation: [0, 0, 0], scale: [14, 0.16, 14], color: '#26313f', visible: true },
      { id: 'cube-1', name: 'Куб', type: 'box', role: 'object', position: [0, 1.12, 0], rotation: [0, 0, 0], scale: [1.5, 1.5, 1.5], color: '#8cd6ff', visible: true },
      { id: 'player-1', name: 'Игрок', type: 'capsule', role: 'player', position: [-3, 0.9, 0], rotation: [0, 0, 0], scale: [0.75, 1.8, 0.75], color: '#f26c73', visible: true },
    ],
    scripts: [
      { objectId: 'cube-1', source: '# Команды применятся при нажатии «Играть»\nrotate("Baseplate", 0, 0, 0)\nspin("Куб", 0, 45, 0)\ncolor("Куб", "#8cd6ff")' },
    ],
    settings: {
      camera: { position: [8, 7, 10], target: [0, 0.7, 0] },
      showGrid: true,
      snapping: { enabled: true, moveStep: 1, rotateStep: 15, scaleStep: 0.25 },
    },
  };
}

function normalizeVector(value, fallback, min = -10_000, max = 10_000) {
  const input = Array.isArray(value) ? value : fallback;
  return [0, 1, 2].map((index) => finite(input[index], fallback[index], min, max));
}

function normalizeObject(object, index) {
  const id = typeof object?.id === 'string' && /^[\w-]{1,64}$/.test(object.id) ? object.id : `object-${index + 1}`;
  const type = OBJECT_TYPES.has(object?.type) ? object.type : 'box';
  const color = typeof object?.color === 'string' && /^#[0-9a-f]{6}$/i.test(object.color) ? object.color.toLowerCase() : '#8cd6ff';
  const scale = normalizeVector(object?.scale, [1, 1, 1], 0.01, 1000);
  const role = ['player', 'bot', 'ground', 'object'].includes(object?.role) ? object.role : 'object';
  return {
    id,
    name: cleanText(object?.name, `${type} ${index + 1}`),
    type,
    role,
    position: normalizeVector(object?.position, [0, 0, 0]),
    rotation: normalizeVector(object?.rotation, [0, 0, 0]),
    scale,
    color,
    surface: SURFACE_TYPES.has(object?.surface) ? object.surface : 'plastic',
    transparency: finite(object?.transparency, 0, 0, 1),
    reflectance: finite(object?.reflectance, 0, 0, 1),
    visible: object?.visible !== false,
    ...(role === 'bot' ? { bot: object?.bot || createDefaultBotConfig() } : {}),
  };
}

/** Validate and normalize untrusted JSON before it can touch the engine. */
export function validateProject(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['Проект должен быть JSON-объектом.'] };
  if (input.format !== 'playverse-studio-project') errors.push('Неизвестный формат проекта.');
  if (input.version !== PROJECT_VERSION) errors.push(`Версия проекта не поддерживается: ${String(input.version)}.`);
  if (!Array.isArray(input.objects)) errors.push('В проекте нет списка объектов.');
  if (Array.isArray(input.objects) && input.objects.length > MAX_OBJECTS) errors.push(`В проекте больше ${MAX_OBJECTS} объектов.`);
  if (input.scripts != null && !Array.isArray(input.scripts)) errors.push('Список скриптов должен быть массивом.');
  if (Array.isArray(input.scripts) && input.scripts.length > MAX_SCRIPT_COUNT) errors.push(`В проекте больше ${MAX_SCRIPT_COUNT} скриптов.`);
  if (errors.length) return { ok: false, errors };

  const objects = input.objects.map(normalizeObject);
  const ids = new Set();
  for (let index = 0; index < objects.length; index += 1) {
    const object = objects[index];
    if (ids.has(object.id)) errors.push(`Повторяется ID объекта «${object.id}».`);
    ids.add(object.id);
    if (object.role === 'bot') {
      const result = validateBotConfig(object.bot);
      if (!result.ok) errors.push(...result.errors.map((message) => `Бот «${object.name}»: ${message}`));
      object.bot = result.config;
    }
  }
  const names = new Set();
  for (const object of objects) {
    if (names.has(object.name)) errors.push(`Повторяется имя объекта «${object.name}».`);
    names.add(object.name);
  }
  if (objects.filter((object) => object.role === 'player').length > 1) errors.push('В проекте может быть только один игрок.');
  const scripts = [];
  const scriptOwners = new Set();
  for (const script of (Array.isArray(input.scripts) ? input.scripts : [])) {
    if (!script || typeof script !== 'object' || typeof script.source !== 'string') {
      errors.push('Некорректный скрипт в проекте.');
      continue;
    }
    if (script.source.length > MAX_SCRIPT_LENGTH) {
      errors.push('Один из скриптов превышает безопасный лимит длины.');
      continue;
    }
    const safety = scanSafeScript(script.source);
    if (!safety.ok) {
      errors.push(`Скрипт отклонён проверкой: ${safety.errors[0].message}`);
      continue;
    }
    if (typeof script.objectId !== 'string' || !ids.has(script.objectId)) {
      errors.push('Скрипт должен быть привязан к существующему объекту.');
      continue;
    }
    if (scriptOwners.has(script.objectId)) {
      errors.push(`Для объекта «${script.objectId}» найдено несколько скриптов.`);
      continue;
    }
    scriptOwners.add(script.objectId);
    scripts.push({ objectId: script.objectId, source: script.source });
  }

  const name = cleanText(input.metadata?.name, 'Новый мир');
  const now = new Date().toISOString();
  const settings = input.settings && typeof input.settings === 'object' ? input.settings : {};
  const camera = settings.camera && typeof settings.camera === 'object' ? settings.camera : {};
  const snapping = settings.snapping && typeof settings.snapping === 'object' ? settings.snapping : {};
  const normalized = {
    format: 'playverse-studio-project',
    version: PROJECT_VERSION,
    metadata: {
      name,
      createdAt: typeof input.metadata?.createdAt === 'string' ? input.metadata.createdAt.slice(0, 64) : now,
      updatedAt: typeof input.metadata?.updatedAt === 'string' ? input.metadata.updatedAt.slice(0, 64) : now,
    },
    mode: input.mode === '2d' ? '2d' : '3d',
    objects,
    scripts,
    settings: {
      camera: {
        position: normalizeVector(camera.position, [8, 7, 10]),
        target: normalizeVector(camera.target, [0, 0.7, 0]),
      },
      showGrid: settings.showGrid !== false,
      snapping: {
        enabled: snapping.enabled !== false,
        moveStep: finite(snapping.moveStep, 1, 0.1, 20),
        rotateStep: finite(snapping.rotateStep, 15, 1, 90),
        scaleStep: finite(snapping.scaleStep, 0.25, 0.01, 5),
      },
    },
  };

  for (const script of normalized.scripts) {
    for (const command of scanSafeScript(script.source).commands) {
      if (command.name !== 'log' && !names.has(command.args[0])) {
        errors.push(`Скрипт обращается к неизвестному объекту «${command.args[0]}».`);
      }
    }
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, project: normalized };
}

export function parseProjectJson(text) {
  if (typeof text !== 'string' || byteLength(text) > MAX_PROJECT_BYTES) {
    return { ok: false, errors: [`Файл проекта превышает лимит ${MAX_PROJECT_BYTES} байт.`] };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['Файл не является корректным JSON.'] };
  }
  return validateProject(parsed);
}

export function serializeProject(project) {
  const result = validateProject(project);
  if (!result.ok) throw new Error(result.errors[0]);
  const json = `${JSON.stringify(result.project, null, 2)}\n`;
  if (byteLength(json) > MAX_PROJECT_BYTES) throw new Error('Проект превышает лимит размера файла.');
  return json;
}

export function normalizeInspectorNumber(value, fallback, min = -10_000, max = 10_000) {
  return clamp(Number(value), min, max, fallback);
}

export function safeProjectTitle(value) {
  const normalized = cleanText(value, 'Новый мир', MAX_TEXT_LENGTH);
  return normalized.replace(/[\\/:*?"<>|]/g, '-').slice(0, MAX_TEXT_LENGTH) || 'Новый мир';
}
