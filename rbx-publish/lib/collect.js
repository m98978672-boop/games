/* ============================================================
   rbx-publish/lib/collect.js — общий слой: из плоского списка
   инстансов (парсер .rbxl или .rbxlx) собирает сцену для
   превью и статистику. Одинаковый результат для обоих форматов.
   ============================================================ */

/* Сервисы, в которых лежат заготовки и хранение: их части на
   карте показывать не нужно (в превью они бы дублировались). */
const HIDDEN_SERVICES = new Set([
  'ServerStorage',
  'ReplicatedStorage',
  'ServerScriptService',
  'StarterGui',
  'StarterPack',
  'StarterPlayer',
  'Players',
  'SoundService',
  'Chat',
  'TextChatService',
  'LocalizationService',
  'RobloxReplicatedStorage',
]);

const DEFAULT_COLOR = [163, 163, 163];

function isFiniteVec(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));
}

export function collectScene(parsed) {
  const { items, warnings = [] } = parsed;
  const n = items.length;

  /* Помечаем поддеревья скрытых сервисов. */
  const hidden = new Array(n).fill(false);
  const children = Array.from({ length: n }, () => []);
  const roots = [];
  for (let i = 0; i < n; i++) {
    const p = items[i].parent;
    if (p === undefined || p === -1 || p >= n || p === i) roots.push(i);
    else children[p].push(i);
  }
  // Обход в глубину: hidden[i] = истина, если инстанс в скрытом сервисе.
  const walk = [];
  for (const i of roots) walk.push(i);
  while (walk.length) {
    const i = walk.pop();
    const isHiddenRoot = HIDDEN_SERVICES.has(items[i].cls);
    const parentHidden = items[i].parent >= 0 && items[i].parent < n && hidden[items[i].parent];
    hidden[i] = isHiddenRoot || parentHidden;
    for (const c of children[i]) walk.push(c);
  }

  /* Собираем части. */
  const parts = [];
  const stats = {
    total: n,
    parts: 0,
    wedges: 0,
    meshes: 0,
    unions: 0,
    models: 0,
    scripts: 0,
    terrain: 0,
    spawns: 0,
    hiddenParts: 0,
  };

  for (let i = 0; i < n; i++) {
    const it = items[i];
    const cls = it.cls;
    if (cls === 'Model') stats.models++;
    if (cls === 'Script' || cls === 'LocalScript' || cls === 'ModuleScript') stats.scripts++;
    if (cls === 'Terrain') stats.terrain++;
    if (cls === 'SpawnLocation') stats.spawns++;

    const props = it.props;
    if (!props.size || !props.cframe) continue;
    if (!isFiniteVec(props.size) || !isFiniteVec(props.cframe.p)) continue;

    if (hidden[i]) {
      stats.hiddenParts++;
      continue;
    }

    const size = props.size;
    if (size[0] <= 0 || size[1] <= 0 || size[2] <= 0) continue;

    if (cls === 'WedgePart' || cls === 'CornerWedgePart') stats.wedges++;
    else if (cls === 'MeshPart') stats.meshes++;
    else if (cls.endsWith('Operation')) stats.unions++;
    stats.parts++;

    parts.push({
      cls,
      name: props.name || cls,
      p: props.cframe.p,
      r: props.cframe.r,
      size,
      color: isFiniteVec(props.color) ? props.color : DEFAULT_COLOR,
      transparency: Number.isFinite(props.transparency)
        ? Math.min(1, Math.max(0, props.transparency))
        : 0,
    });
  }

  return { parts, stats, warnings };
}
