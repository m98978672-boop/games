import raw from '../data/scene.json';

export interface RNode {
  n: string;
  c: string;
  p?: Record<string, any>;
  a?: Record<string, any>;
  t?: string[];
  ch?: RNode[];
  _parent?: RNode;
  _path?: string;
  _id?: number;
  _layer?: string;
  _count?: number;
}

export interface PartRec {
  node: RNode;
  layer: string;
  pos: number[];
  rot: number[];
  size: number[];
  color: number[];
  material: string;
  transparency: number;
  shape: 'Block' | 'Ball' | 'Cylinder' | 'Wedge' | 'CornerWedge' | 'Truss';
  mesh?: string;
  surface?: string;
  tags: string[]; // own + ancestor tags
  top?: RNode; // top-level model inside Assets / Enemies
}

export interface LightRec {
  pos: number[];
  color: number[];
  range: number;
  brightness: number;
  enabled: boolean;
  flicker: boolean;
  layer: string;
  spot: boolean;
  owner: RNode;
}

export interface KeyObject {
  node: RNode;
  label: string;
  cat: 'quest' | 'room' | 'trap' | 'scare' | 'exit' | 'enemy' | 'tool' | 'info';
  layer: string;
  min: number[];
  max: number[];
}

interface SceneFile {
  services: Record<string, RNode>;
  water: { cf: { p: number[]; r: number[] }; size: number[]; material: string }[];
  log: {
    classes: Record<string, number>;
    props: Record<string, string[]>;
    enums: string[];
    prints: string[];
    waypoint: string;
    configCheck: string;
    modules: string[];
    instances: number;
    welds: number;
  };
}

export const scene = raw as unknown as SceneFile;

const PART_CLASSES = new Set(['Part', 'WedgePart', 'CornerWedgePart', 'TrussPart', 'SpawnLocation', 'Seat']);
export const isPart = (n: RNode) => PART_CLASSES.has(n.c);

export const parts: PartRec[] = [];
export const lights: LightRec[] = [];
export const allNodes: RNode[] = [];
export const tagIndex = new Map<string, RNode[]>();

let idCounter = 0;
function walk(node: RNode, parent: RNode | undefined, path: string, layer: string, tags: string[], top?: RNode): number {
  node._parent = parent;
  node._path = path;
  node._id = idCounter++;
  node._layer = layer;
  allNodes.push(node);
  const own = node.t ?? [];
  for (const t of own) {
    if (!tagIndex.has(t)) tagIndex.set(t, []);
    tagIndex.get(t)!.push(node);
  }
  const allTags = own.length ? tags.concat(own) : tags;
  if (isPart(node) && node.p?.CFrame) {
    const p = node.p;
    const mesh = node.ch?.find((c) => c.c === 'SpecialMesh')?.p?.MeshType;
    let shape: PartRec['shape'] = 'Block';
    if (node.c === 'WedgePart') shape = 'Wedge';
    else if (node.c === 'CornerWedgePart') shape = 'CornerWedge';
    else if (node.c === 'TrussPart') shape = 'Truss';
    else if (p.Shape === 'Ball') shape = 'Ball';
    else if (p.Shape === 'Cylinder') shape = 'Cylinder';
    parts.push({
      node,
      layer,
      pos: p.CFrame.p,
      rot: p.CFrame.r,
      size: p.Size ?? [4, 1, 2],
      color: p.Color ?? [163, 162, 165],
      material: p.Material ?? 'Plastic',
      transparency: p.Transparency ?? 0,
      shape,
      mesh,
      surface: node.a?.Surface,
      tags: allTags,
      top,
    });
    for (const c of node.ch ?? []) {
      if (c.c === 'PointLight' || c.c === 'SpotLight') {
        lights.push({
          pos: p.CFrame.p,
          color: c.p?.Color ?? [255, 255, 255],
          range: c.p?.Range ?? 12,
          brightness: c.p?.Brightness ?? 1,
          enabled: c.p?.Enabled !== false,
          flicker: node.a?.Flicker === true,
          layer,
          spot: c.c === 'SpotLight',
          owner: node,
        });
      }
    }
  }
  let count = 1;
  for (const c of node.ch ?? []) {
    let childLayer = layer;
    let childTop = top;
    if (layer === 'Workspace' || layer === 'ReplicatedStorage' || layer === 'ServerStorage') {
      if (layer === 'Workspace') childLayer = c.n;
      else if (c.n === 'Assets') childLayer = 'Assets';
      else if (c.n === 'Enemies') childLayer = 'Enemies';
    } else if ((layer === 'Assets' || layer === 'Enemies') && !top && (c.c === 'Tool' || c.c === 'Model' || isPart(c))) {
      childTop = c;
    }
    count += walk(c, node, path + '/' + c.n, childLayer, allTags, childTop);
  }
  node._count = count;
  return count;
}
for (const [name, svc] of Object.entries(scene.services)) walk(svc, undefined, name, name, []);

// ---------------------------------------------------------------- bounding boxes
export function partAABB(p: { pos: number[]; rot: number[]; size: number[] }) {
  const [sx, sy, sz] = p.size;
  const r = p.rot;
  const hx = (Math.abs(r[0]) * sx + Math.abs(r[1]) * sy + Math.abs(r[2]) * sz) / 2;
  const hy = (Math.abs(r[3]) * sx + Math.abs(r[4]) * sy + Math.abs(r[5]) * sz) / 2;
  const hz = (Math.abs(r[6]) * sx + Math.abs(r[7]) * sy + Math.abs(r[8]) * sz) / 2;
  return { min: [p.pos[0] - hx, p.pos[1] - hy, p.pos[2] - hz], max: [p.pos[0] + hx, p.pos[1] + hy, p.pos[2] + hz] };
}

export function nodeBounds(node: RNode): { min: number[]; max: number[] } | null {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let found = false;
  const visit = (n: RNode) => {
    if (isPart(n) && n.p?.CFrame && n.n !== 'BlastZone') {
      const b = partAABB({ pos: n.p.CFrame.p, rot: n.p.CFrame.r, size: n.p.Size ?? [4, 1, 2] });
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], b.min[i]);
        max[i] = Math.max(max[i], b.max[i]);
      }
      found = true;
    }
    n.ch?.forEach(visit);
  };
  visit(node);
  return found ? { min, max } : null;
}

// ---------------------------------------------------------------- key objects (labels / picking)
const CAT_BY_TAG: [string, KeyObject['cat']][] = [
  ['QuestItem', 'quest'], ['QuestTarget', 'quest'], ['ExitTrigger', 'exit'], ['Trap', 'trap'], ['ScareTrigger', 'scare'],
  ['Enemy', 'enemy'], ['TunnelRoom', 'room'], ['FinalFork', 'room'], ['SecretDoor', 'quest'], ['AirPocketModel', 'info'],
  ['Helicopter', 'info'], ['TunnelEntrance', 'info'], ['StartZone', 'info'], ['EndingsBoard', 'info'], ['LobbyModeBoard', 'info'],
  ['Tool_Pistol', 'tool'], ['Tool_Flashlight', 'tool'], ['Tool_ChalkMarker', 'tool'], ['Tool_OldPaperMap', 'tool'], ['SmokeZone', 'info'],
  ['C4EscapeDoor', 'info'], ['HallucinationFigure', 'scare'], ['LobbyShell', 'room'], ['AmbushClearing', 'exit'],
];
const NICE: Record<string, string> = {
  LobbyRoom: 'Лобби', TunnelEntrance: 'Вход в туннель (люк)', Helicopter_UH1: 'Вертолёт UH-1', AirPocket: 'Воздушный карман',
  AmbushClearing: 'Засада (ложный выход)', StartZone: 'StartZone', WallMarkTemplate: 'WallMarkTemplate',
};
export const keyObjects: KeyObject[] = [];
{
  const seen = new Set<RNode>();
  for (const n of allNodes) {
    const tags = n.t;
    if (!tags || seen.has(n)) continue;
    if (n.a?.IsTemplate === true && n._layer !== 'Assets') continue;
    const hit = CAT_BY_TAG.find(([t]) => tags.includes(t));
    const isMark = n.n === 'WallMarkTemplate';
    if (!hit && !isMark) continue;
    if (n._layer === 'Assets' && n.t?.includes('Pickup') && !n.a?.IsTemplate) continue;
    const b = nodeBounds(n);
    if (!b) continue;
    seen.add(n);
    keyObjects.push({
      node: n,
      label: (n.a?.RoomTitle as string) ?? NICE[n.n] ?? n.n,
      cat: isMark ? 'tool' : hit![1],
      layer: n._layer ?? '',
      min: b.min,
      max: b.max,
    });
  }
}

// ---------------------------------------------------------------- summaries for the manifest
export const tagSummary = [...tagIndex.entries()]
  .map(([tag, nodes]) => ({ tag, count: nodes.length, sample: [...new Set(nodes.map((n) => n.n))].slice(0, 3).join(', ') }))
  .sort((a, b) => a.tag.localeCompare(b.tag));

const rs = scene.services.ReplicatedStorage;
export const remotes = (rs.ch?.find((c) => c.n === 'Remotes')?.ch ?? []).map((r) => ({ name: r.n, cls: r.c, dir: r.a?.Direction as string, desc: r.a?.Description as string }));
export const animations = (rs.ch?.find((c) => c.n === 'Animations')?.ch ?? []).map((r) => ({ name: r.n, desc: r.a?.Description as string }));
export const soundGroups = (scene.services.SoundService.ch ?? [])
  .filter((g) => g.c === 'SoundGroup')
  .map((g) => ({ name: g.n, sounds: (g.ch ?? []).filter((s) => s.c === 'Sound').map((s) => ({ name: s.n, desc: s.a?.Description as string })) }));
export const gameConfigSource: string = rs.ch?.find((c) => c.n === 'GameConfig')?.p?.Source ?? '';

export const stats = {
  instances: Object.values(scene.log.classes).reduce((a, b) => a + b, 0),
  parts: parts.length,
  welds: scene.log.classes.WeldConstraint ?? 0,
  motors: scene.log.classes.Motor6D ?? 0,
  tags: tagIndex.size,
  prompts: scene.log.classes.ProximityPrompt ?? 0,
  lights: lights.length,
  sounds: scene.log.classes.Sound ?? 0,
  classesChecked: Object.keys(scene.log.props).length,
  enumsChecked: scene.log.enums.length,
};

export function findByName(name: string, root?: RNode): RNode | undefined {
  return allNodes.find((n) => n.n === name && (!root || n._path!.startsWith(root._path!)));
}
