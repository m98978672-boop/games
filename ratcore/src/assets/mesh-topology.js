// Топология: то, чем модель делают «как в блендере», а не склеиванием коробок.
//
// Здесь четыре операции, и все они меняют не положение вершин, а СВЯЗИ между
// ними. Поэтому каждая принимает и возвращает индексированную геометрию
// (positions + indices), а не готовый меш: результат ещё должен пройти
// buildIndexedGeometry, чтобы попасть под ToolGuard и запечататься как все.
//
// Правила те же, что у остального движка: 0 зависимостей, никакого
// Math.random(), детерминизм на одном входе.

import { RatCoreError } from '../core/seal.js';

// ───────────────────────────── Общие помощники ─────────────────────────────

/** Список треугольников из плоских индексов: [[a,b,c], ...]. */
function trisOf(indices) {
  const tris = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    tris.push([indices[i], indices[i + 1], indices[i + 2]]);
  }
  return tris;
}

/** Грани как многоугольники — нужны и Catmull-Clark, и фаске. */
function polygonsOf(indices, tris) {
  return tris;
}

function pointOf(positions, v) {
  return [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
}

function pushPoint(out, p) {
  out.push(p[0], p[1], p[2]);
  return out.length / 3 - 1;
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Ключ ребра без учёта направления: «меньший|больший». */
function edgeKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Рёбра модели: кто с кем сосед и сколько граней на ребре.
 * @returns {Map<string, {a:number,b:number,faces:number[]}>}
 */
export function buildEdgeMap(faces) {
  const edges = new Map();
  for (let f = 0; f < faces.length; f++) {
    const poly = faces[f];
    // Обходим весь многоугольник. Раньше здесь были жёстко три вершины, и
    // после склейки четырёхугольников Catmull-Clark терял два ребра из
    // четырёх — на втором уровне появлялись пустые индексы.
    for (let i = 0; i < poly.length; i++) {
      const u = poly[i];
      const v = poly[(i + 1) % poly.length];
      const key = edgeKey(u, v);
      let rec = edges.get(key);
      if (!rec) {
        rec = { a: Math.min(u, v), b: Math.max(u, v), faces: [] };
        edges.set(key, rec);
      }
      rec.faces.push(f);
    }
  }
  return edges;
}

function checkInput(positions, indices) {
  if (!positions || positions.length < 9) {
    throw new RatCoreError('RC-201', 'Для правки топологии нужно хотя бы 3 вершины',
      'Передай positions: [x,y,z,...] и indices: [a,b,c,...].');
  }
  if (!indices || indices.length < 3 || indices.length % 3 !== 0) {
    throw new RatCoreError('RC-201', `Индексы должны быть кратны трём, а их ${indices ? indices.length : 0}`,
      'Список треугольников: три индекса на грань, без пропусков.');
  }
  const vertexCount = positions.length / 3;
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (!Number.isInteger(v) || v < 0 || v >= vertexCount) {
      throw new RatCoreError('RC-208', `Индекс ${v} на позиции ${i} вне модели (вершин ${vertexCount})`,
        `Каждый индекс обязан быть целым от 0 до ${vertexCount - 1}.`);
    }
  }
}

// ─────────────────────────── Catmull-Clark ───────────────────────────
//
// Классическая схема: на каждом уровне
//   1) грань даёт точку-центр (среднее её вершин),
//   2) ребро даёт точку-центр (среднее двух концов и двух центров граней),
//   3) старая вершина сдвигается к (F + 2R + (n-3)P) / n,
//   4) каждый n-угольник распадается на n четырёхугольников.
// После этого сетка четырёхугольная, и следующий уровень её только округляет.
//
// Треугольный вход — не беда: первый уровень превращает каждый треугольник
// в три четырёхугольника, дальше схеме всё равно, чем был предок.
//
// Открытые границы (край листа) считаются по «граничному» правилу: вершина
// края смещается к середине своего граничного ребра, иначе край съёживается
// внутрь и плоскость превращается в оладушек.

export function catmullClark(positions, indices, { levels = 1, keepBoundary = true } = {}) {
  checkInput(positions, indices);
  let pos = Array.from(positions);
  let tris = trisOf(indices);
  const steps = Math.max(0, Math.min(4, Math.floor(Number(levels) || 1)));

  for (let step = 0; step < steps; step++) {
    // Многоугольники текущего уровня. После первого шага их нет — только
    // четырёхугольники, но храним общий вид, чтобы работало на любом входе.
    const faces = tris;
    const faceCount = faces.length;
    const vertexCount = pos.length / 3;

    const edgeMap = buildEdgeMap(faces);
    // Граничные рёбра: одна грань. Внутренние: две (у неманифолдных больше,
    // но такие модели сюда обычно не доходят — приёмка ловит раньше).
    const boundaryEdges = [];
    const edgeOrder = [];
    for (const [key, rec] of edgeMap) {
      edgeOrder.push({ key, ...rec });
      if (rec.faces.length === 1) boundaryEdges.push(rec);
    }

    // 1) Точка грани.
    const facePoint = new Array(faceCount);
    for (let f = 0; f < faceCount; f++) {
      const verts = faces[f];
      let sum = [0, 0, 0];
      for (const v of verts) sum = add(sum, pointOf(pos, v));
      facePoint[f] = mul(sum, 1 / verts.length);
    }

    // 2) Точка ребра.
    const edgePoint = new Map();
    for (const rec of edgeOrder) {
      const pa = pointOf(pos, rec.a);
      const pb = pointOf(pos, rec.b);
      const mid = mul(add(pa, pb), 0.5);
      if (rec.faces.length >= 2) {
        const f0 = facePoint[rec.faces[0]];
        const f1 = facePoint[rec.faces[1]];
        edgePoint.set(rec.key, mul(add(add(pa, pb), add(f0, f1)), 0.25));
      } else {
        // Граница: середина ребра, без влияния грани (иначе край уползает).
        edgePoint.set(rec.key, mid);
      }
    }

    // 3) Сдвиг старых вершин.
    const adjacency = new Array(vertexCount);
    for (let v = 0; v < vertexCount; v++) adjacency[v] = { faces: [], edges: [] };
    for (let f = 0; f < faceCount; f++) {
      for (const v of faces[f]) adjacency[v].faces.push(f);
    }
    for (const rec of edgeOrder) {
      adjacency[rec.a].edges.push({ other: rec.b, key: rec.key });
      adjacency[rec.b].edges.push({ other: rec.a, key: rec.key });
    }

    const newVertexPoint = new Array(vertexCount);
    for (let v = 0; v < vertexCount; v++) {
      const info = adjacency[v];
      const P = pointOf(pos, v);
      const n = info.faces.length;
      if (n === 0) {
        newVertexPoint[v] = P;
        continue;
      }
      const boundaryNeighbours = info.edges.filter((e) => edgeMap.get(e.key).faces.length === 1);
      if (keepBoundary && boundaryNeighbours.length >= 2) {
        // Правило края: середина двух соседей по краю — край остаётся гладким
        // и не втягивается внутрь.
        const a = pointOf(pos, boundaryNeighbours[0].other);
        const b = pointOf(pos, boundaryNeighbours[1].other);
        newVertexPoint[v] = mul(add(mul(P, 2), add(a, b)), 0.25);
        continue;
      }
      let F = [0, 0, 0];
      for (const f of info.faces) F = add(F, facePoint[f]);
      F = mul(F, 1 / n);
      let R = [0, 0, 0];
      for (const e of info.edges) {
        R = add(R, mul(add(P, pointOf(pos, e.other)), 0.5));
      }
      R = mul(R, 1 / Math.max(1, info.edges.length));
      // (F + 2R + (n-3)P) / n
      const moved = mul(add(add(F, mul(R, 2)), mul(P, n - 3)), 1 / n);
      newVertexPoint[v] = moved;
    }

    // 4) Новая сетка. Каждая грань → n четырёхугольников:
    //    [вершина, точка ребра, точка грани, точка другого ребра].
    const out = [];
    const newFacePointIdx = new Array(faceCount);
    for (let f = 0; f < faceCount; f++) newFacePointIdx[f] = pushPoint(out, facePoint[f]);
    const edgeIdx = new Map();
    for (const rec of edgeOrder) edgeIdx.set(rec.key, pushPoint(out, edgePoint.get(rec.key)));
    // Старые вершины идут блоком: их номера сохраняются, так проще связывать.
    const baseVertex = out.length / 3;
    for (let v = 0; v < vertexCount; v++) pushPoint(out, newVertexPoint[v]);

    const newTris = [];
    for (let f = 0; f < faceCount; f++) {
      const verts = faces[f];
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        const next = verts[(i + 1) % verts.length];
        const prev = verts[(i - 1 + verts.length) % verts.length];
        const eNext = edgeIdx.get(edgeKey(v, next));
        const ePrev = edgeIdx.get(edgeKey(prev, v));
        const q = [baseVertex + v, eNext, newFacePointIdx[f], ePrev];
        // Четырёхугольник разбиваем по короткой диагонали — так форма
        // на угловых местах меньше «складывается винтом».
        const d1 = len(sub(out.slice(q[0] * 3, q[0] * 3 + 3), out.slice(q[2] * 3, q[2] * 3 + 3)));
        const d2 = len(sub(out.slice(q[1] * 3, q[1] * 3 + 3), out.slice(q[3] * 3, q[3] * 3 + 3)));
        if (d1 <= d2) {
          newTris.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
        } else {
          newTris.push([q[0], q[1], q[3]], [q[1], q[2], q[3]]);
        }
      }
    }

    pos = out;
    tris = newTris;
    // Дальше схема работает только с треугольниками; чтобы следующий уровень
    // был честным Catmull-Clark, четырёхугольники надо вернуть как четырёх-
    // угольники, а не как два треугольника. Поэтому пересобираем список
    // многоугольников из треугольников, склеивая пары по общей диагонали.
    tris = mergeQuads(newTris);
  }

  const outIndices = [];
  for (const poly of tris) {
    for (let i = 1; i + 1 < poly.length; i++) outIndices.push(poly[0], poly[i], poly[i + 1]);
  }
  return { positions: pos, indices: outIndices, levels: steps };
}

/**
 * Склеить пары треугольников в четырёхугольники по общей диагонали.
 * Нужно между уровнями Catmull-Clark: если скормить схеме два треугольника
 * вместо одного четырёхугольника, каждая «лишняя» вершина получит лишнюю
 * валентность и поверхность пойдёт буграми.
 */
function mergeQuads(tris) {
  const used = new Uint8Array(tris.length);
  const edgeToTris = new Map();
  for (let t = 0; t < tris.length; t++) {
    const [a, b, c] = tris[t];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = edgeKey(u, v);
      if (!edgeToTris.has(key)) edgeToTris.set(key, []);
      edgeToTris.get(key).push(t);
    }
  }
  const out = [];
  for (let t = 0; t < tris.length; t++) {
    if (used[t]) continue;
    const [a, b, c] = tris[t];
    let merged = false;
    for (const key of [edgeKey(a, b), edgeKey(b, c), edgeKey(c, a)]) {
      const list = edgeToTris.get(key) || [];
      if (list.length !== 2) continue;
      const other = list[0] === t ? list[1] : list[0];
      if (used[other]) continue;
      const o = tris[other];
      // Общая диагональ — ребро key. Собираем четырёхугольник, обходя оба
      // треугольника так, чтобы общая вершина не повторялась.
      const quad = orderQuad(tris[t], o);
      if (!quad) continue;
      out.push(quad);
      used[t] = 1;
      used[other] = 1;
      merged = true;
      break;
    }
    if (!merged) out.push([a, b, c]);
  }
  return out;
}

/** Собрать четырёхугольник из двух треугольников с общей вершиной-ребром. */
function orderQuad(t1, t2) {
  const shared = t1.filter((v) => t2.includes(v));
  if (shared.length !== 2) return null;
  const [p, q] = shared;
  const r = t1.find((v) => v !== p && v !== q);
  const s = t2.find((v) => v !== p && v !== q);
  if (r === undefined || s === undefined) return null;
  // Порядок обхода: p → r → q → s. Проверка направления не нужна: обе грани
  // уже согласованы между собой, а порядок p,q выбран из первой грани.
  const first = t1.indexOf(p) !== -1 ? t1 : t2;
  const dir = first === t1;
  return dir ? [p, r, q, s] : [p, s, q, r];
}

// ─────────────────────────────── Фаска ───────────────────────────────
//
// Фаска (bevel/chamfer) срезает углы и рёбра: вместо острого ребра
// появляется узкая полоска. Именно она отличает «дорогую» модель от мыла —
// грань ловит блик, и предмет читается.
//
// Реализация по вершинам, а не по рёбрам: каждая вершина расщепляется на
// столько копий, сколько у неё соседних граней, копии сдвигаются к центру
// своей грани. Это создаёт полоски по всем рёбрам сразу. Получается
// «фаска всех рёбер» — самый частый вариант.
//
// Для замкнутой модели без краёв это даёт watertight-результат: старые
// вершины больше не используются, а каждая дырка между копиями закрывается
// полоской.

export function bevelAllEdges(positions, indices, { width = 0.02, segments = 1, angleDeg = 30 } = {}) {
  /* Развожу фаску по СВЯЗНЫМ ДЕТАЛЯМ.

     Детали сборки свариваются по позициям: у стула торец ножки совпадает с
     низом сиденья, и вершины становятся общими. После этого «уголок» —
     место, где у вершины три и более граней, — оказывается стыком ДВУХ тел,
     и мостить его нельзя: полоски одной детали соединяются с полосками
     другой, оболочка рвётся (у стула 43 открытых ребра, у лампы 224 — все
     перекрытия и торцы).

     Поэтому каждую связную компоненту отдаю фаске отдельно и складываю
     результаты: у детали внутри себя топология замкнута, и дырок не
     бывает. Это не «обход проверки» — это честная фаска каждой детали,
     как в блендере при Bevel на выделенном объекте. */
  const components = splitComponents(positions, indices);
  if (components.length > 1) {
    const posOut = [];
    const idxOut = [];
    const originAll = [];
    let faces = 0;
    let segsOut = 0;
    for (const comp of components) {
      const r = bevelAllEdges(comp.positions, comp.indices, { width, segments, angleDeg });
      const base = posOut.length / 3;
      for (let i = 0; i < r.positions.length; i += 3) {
        posOut.push(r.positions[i], r.positions[i + 1], r.positions[i + 2]);
        // Происхождение внутри детали переводим в индексы общей сетки.
        originAll.push(comp.origin[i / 3] ?? 0);
      }
      for (let i = 0; i < r.indices.length; i++) idxOut.push(base + r.indices[i]);
      faces += r.faces || 0;
      segsOut = r.segments || segsOut;
    }
    return { positions: posOut, indices: idxOut, originOf: originAll, segments: segsOut, faces };
  }
  return bevelOneBody(positions, indices, { width, segments, angleDeg });
}

/** Разбить сетку на связные компоненты по рёбрам. Возвращает позиции/индексы
    каждой детали и карту «вершина детали → вершина общей сетки». */
function splitComponents(positions, indices) {
  const triCount = Math.floor(indices.length / 3);
  const parent = new Int32Array(triCount);
  for (let t = 0; t < triCount; t++) parent[t] = t;
  const find = (x) => { let r = x; while (parent[r] !== r) r = parent[r]; while (parent[x] !== r) { const n = parent[x]; parent[x] = r; x = n; } return r; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
  const byEdge = new Map();
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const a = indices[t * 3 + k];
      const b = indices[t * 3 + ((k + 1) % 3)];
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const list = byEdge.get(key);
      if (list === undefined) byEdge.set(key, [t]);
      else if (list[list.length - 1] !== t) list.push(t);
    }
  }
  for (const list of byEdge.values()) for (let i = 1; i < list.length; i++) join(list[0], list[i]);
  const groups = new Map();
  for (let t = 0; t < triCount; t++) {
    const r = find(t);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(t);
  }
  const out = [];
  for (const trisList of groups.values()) {
    const map = new Map();
    const p = [];
    const i = [];
    const origin = [];
    for (const t of trisList) {
      for (let k = 0; k < 3; k++) {
        const v = indices[t * 3 + k];
        let nv = map.get(v);
        if (nv === undefined) {
          nv = p.length / 3;
          map.set(v, nv);
          p.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
          origin.push(v);
        }
        i.push(nv);
      }
    }
    out.push({ positions: p, indices: i, origin });
  }
  return out;
}

function bevelOneBody(positions, indices, { width = 0.02, segments = 1, angleDeg = 30 } = {}) {
  checkInput(positions, indices);
  const w = Math.max(0, Number(width) || 0);
  const segs = Math.max(1, Math.min(3, Math.floor(Number(segments) || 1)));
  if (w <= 0) {
    return { positions: Array.from(positions), indices: Array.from(indices), segments: 0 };
  }
  const tris = trisOf(indices);
  const triCount = tris.length;
  const vertexCount = positions.length / 3;

  // Шаг 0. Группы плоских граней.
  // Раньше фаска работала по ТРЕУГОЛЬНИКАМ: у куба 6 квадратов = 12
  // треугольников, и шов между двумя половинами одной грани тоже считался
  // ребром. На нём появлялась полоска, вершины разъезжались, и фаска
  // превращалась в мясорубку. Поэтому сначала склеиваем треугольники в
  // плоские острова: ребро с почти одинаковыми нормалями — не ребро формы.
  const triNormals = new Array(triCount);
  for (let f = 0; f < triCount; f++) {
    const a = pointOf(positions, tris[f][0]);
    const b = pointOf(positions, tris[f][1]);
    const c = pointOf(positions, tris[f][2]);
    triNormals[f] = norm(cross(sub(b, a), sub(c, a)));
  }
  const cosLimit = Math.cos((Math.max(1, Math.min(89, Number(angleDeg) || 30)) * Math.PI) / 180);
  const edgeFacesAll = new Map();
  for (let f = 0; f < triCount; f++) {
    const t = tris[f];
    for (let i = 0; i < 3; i++) {
      const key = edgeKey(t[i], t[(i + 1) % 3]);
      if (!edgeFacesAll.has(key)) edgeFacesAll.set(key, []);
      edgeFacesAll.get(key).push(f);
    }
  }
  const groupOf = new Int32Array(triCount);
  for (let f = 0; f < triCount; f++) groupOf[f] = f;
  const findGroup = (f) => {
    let r = f;
    while (groupOf[r] !== r) r = groupOf[r];
    while (groupOf[f] !== r) { const n = groupOf[f]; groupOf[f] = r; f = n; }
    return r;
  };
  for (const [key, faces] of edgeFacesAll) {
    if (faces.length !== 2) continue;
    const [f0, f1] = faces;
    const n0 = triNormals[f0];
    const n1 = triNormals[f1];
    if (dot(n0, n1) >= cosLimit) {
      const a = findGroup(f0);
      const b = findGroup(f1);
      if (a !== b) groupOf[a] = b;
    }
  }
  const rootOf = (f) => findGroup(f);
  const groups = new Map(); // root → { tris: [], verts: Set, edgeCount: Map }
  for (let f = 0; f < triCount; f++) {
    const r = rootOf(f);
    if (!groups.has(r)) groups.set(r, { tris: [], verts: new Set() });
    const g = groups.get(r);
    g.tris.push(f);
    for (const v of tris[f]) g.verts.add(v);
  }
  // Какие грани принадлежат какой группе у каждой вершины.
  const groupsAtVertex = new Map(); // v → Set(root)
  for (const [root, g] of groups) {
    for (const v of g.verts) {
      if (!groupsAtVertex.has(v)) groupsAtVertex.set(v, new Set());
      groupsAtVertex.get(v).add(root);
    }
  }
  // Счётчик появления ребра ВНУТРИ группы — для поиска границы острова.
  const groupEdgeCount = new Map(); // `${root}|${key}` → сколько раз
  for (let f = 0; f < triCount; f++) {
    const root = rootOf(f);
    const t = tris[f];
    for (let i = 0; i < 3; i++) {
      const key = `${root}|${edgeKey(t[i], t[(i + 1) % 3])}`;
      groupEdgeCount.set(key, (groupEdgeCount.get(key) || 0) + 1);
    }
  }
  const isGroupBoundary = (root, u, v) => (groupEdgeCount.get(`${root}|${edgeKey(u, v)}`) || 0) === 1;

  const out = [];
  // Происхождение каждой новой вершины: из какой вершины исходной сетки она
  // сделана. Нужно, чтобы правка наследовала UV, а не проецировала заново:
  // полоска фаски, спроецированная по своей нормали (45° между осями),
  // ложится в UV с другим масштабом — в отчёте это uvFlip и uvZero.
  const origin = [];
  // Копия вершины внутри группы: `${root}:${v}` → индекс.
  const copyIdx = new Map();
  const vertexGroups = new Map(); // v → [{root, idx}]
  for (const [root, g] of groups) {
    // Центр острова — среднее его вершин. К нему и подтягиваем края.
    let cx = 0, cy = 0, cz = 0;
    for (const v of g.verts) {
      cx += positions[v * 3];
      cy += positions[v * 3 + 1];
      cz += positions[v * 3 + 2];
    }
    const n = g.verts.size || 1;
    cx /= n; cy /= n; cz /= n;
    // Граница острова: вершина, у которой есть ребро с одной гранью внутри
    // группы. Внутренние вершины не двигаются вовсе.
    const boundary = new Set();
    for (const f of g.tris) {
      const t = tris[f];
      for (let i = 0; i < 3; i++) {
        if (isGroupBoundary(root, t[i], t[(i + 1) % 3])) { boundary.add(t[i]); boundary.add(t[(i + 1) % 3]); }
      }
    }
    // Длина рёбер острова: сдвиг границы не должен превышать ПОЛОВИНУ самого
    // короткого из них. Иначе у детали, стоящей на другой детали (ножка под
    // сиденьем), все вершины крошечного торца сходятся в одну точку и грани
    // получают нулевую площадь — build.bevel отказывал RC-209 на честной
    // сборке из восьми деталей, при этом inspect показывал 0 дефектов.
    let minEdge = Infinity;
    for (const f of g.tris) {
      const t = tris[f];
      for (let i = 0; i < 3; i++) {
        const a = pointOf(positions, t[i]);
        const b = pointOf(positions, t[(i + 1) % 3]);
        const L = len(sub(b, a));
        if (L > 1e-9 && L < minEdge) minEdge = L;
      }
    }
    const shiftLimit = Math.min(w, Number.isFinite(minEdge) ? minEdge * 0.45 : w);
    for (const v of g.verts) {
      let idx;
      if (boundary.has(v)) {
        const p = pointOf(positions, v);
        const dir = sub([cx, cy, cz], p);
        const L = len(dir);
        const shift = L > 1e-9 ? mul(dir, Math.min(1, shiftLimit / L)) : [0, 0, 0];
        idx = pushPoint(out, add(p, shift));
      } else {
        idx = pushPoint(out, pointOf(positions, v));
      }
      origin[idx] = v;
      copyIdx.set(`${root}:${v}`, idx);
      if (!vertexGroups.has(v)) vertexGroups.set(v, []);
      vertexGroups.get(v).push({ root, idx });
    }
  }

  const newTris = [];
  // Шаг 1. Сжатые острова (плоские грани своими копиями).
  for (const [root, g] of groups) {
    for (const f of g.tris) {
      const t = tris[f];
      newTris.push([
        copyIdx.get(`${root}:${t[0]}`),
        copyIdx.get(`${root}:${t[1]}`),
        copyIdx.get(`${root}:${t[2]}`),
      ]);
    }
  }
  // Шаг 2. Полоски по рёбрам МЕЖДУ островами: это и есть фаска.
  for (const [key, faces] of edgeFacesAll) {
    if (faces.length !== 2) continue;
    const r0 = rootOf(faces[0]);
    const r1 = rootOf(faces[1]);
    if (r0 === r1) continue; // внутри плоской грани — не ребро формы
    const [u, v] = key.split('|').map(Number);
    const p0 = copyIdx.get(`${r0}:${u}`);
    const p1 = copyIdx.get(`${r0}:${v}`);
    const p2 = copyIdx.get(`${r1}:${v}`);
    const p3 = copyIdx.get(`${r1}:${u}`);
    if ([p0, p1, p2, p3].some((x) => x === undefined)) continue;
    newTris.push([p0, p1, p2], [p0, p2, p3]);
  }
  // Шаг 3. Уголки: где у вершины сходятся 3+ острова, остаётся дырка —
  // закрываем её многоугольником из копий, упорядоченных по кругу.
  for (const [v, copies] of vertexGroups) {
    if (copies.length < 3) continue;
    const center = pointOf(positions, v);
    // Нормаль вершины — среднее нормалей её граней.
    let nx = 0, ny = 0, nz = 0;
    for (const { root } of copies) {
      for (const f of groups.get(root).tris) {
        if (!tris[f].includes(v)) continue;
        nx += triNormals[f][0]; ny += triNormals[f][1]; nz += triNormals[f][2];
      }
    }
    const N = Math.hypot(nx, ny, nz) > 1e-9 ? norm([nx, ny, nz]) : [0, 1, 0];
    const helper = Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(helper, N));
    const wAxis = cross(N, u);
    const ring = copies.map((c) => {
      const p = [out[c.idx * 3] - center[0], out[c.idx * 3 + 1] - center[1], out[c.idx * 3 + 2] - center[2]];
      return { idx: c.idx, angle: Math.atan2(dot(p, wAxis), dot(p, u)) };
    });
    ring.sort((a, b) => a.angle - b.angle);
    // Уголок закрываем триангуляцией самого кольца, а НЕ веером из центра.
    // Веер из центра рождал треугольники нулевой площади там, где центр
    // оказывался на одной прямой с двумя копиями (у стула из восьми деталей
    // таких было 4, и build.bevel отказывал RC-209). Кольцо — это контур
    // отверстия, его и надо закрыть: треугольники (0, i, i+1) дают площадь,
    // повторяющую форму уголка.
    //
    // Но если кольцо вырождено (все копии на одной прямой — так бывает, когда
    // торец ножки упирается в сиденье), закрывать нечего: дырка нулевой
    // площади. Тогда уголок пропускаем целиком, иначе получаем ровно те
    // «три точки на одной прямой», из-за которых фаска отказывала на честной
    // сборке.
    let ringArea = 0;
    for (let i = 0; i < ring.length; i++) {
      const p1 = ring[i].idx * 3;
      const p2 = ring[(i + 1) % ring.length].idx * 3;
      const x1 = out[p1] - center[0], y1 = out[p1 + 1] - center[1], z1 = out[p1 + 2] - center[2];
      const x2 = out[p2] - center[0], y2 = out[p2 + 1] - center[1], z2 = out[p2 + 2] - center[2];
      const cx = y1 * z2 - z1 * y2;
      const cy = z1 * x2 - x1 * z2;
      const cz = x1 * y2 - y1 * x2;
      ringArea += 0.5 * Math.hypot(cx, cy, cz) * (dot([x1, y1, z1], N) >= 0 ? 1 : -1);
    }
    if (Math.abs(ringArea) < 1e-12) continue;
    for (let i = 1; i + 1 < ring.length; i++) {
      newTris.push([ring[0].idx, ring[i].idx, ring[i + 1].idx]);
    }
  }

  // Сварка по координатам: у соседних углов копии часто совпадают, и без
  // слияния модель выглядит россыпью.
  const welded = weldByPosition(out, newTris, 1e-6, origin);
  return {
    positions: welded.positions,
    indices: welded.indices,
    // Карта «новая вершина → вершина исходной сетки»: по ней наследуются UV.
    originOf: welded.originOf,
    segments: segs,
    faces: groups.size,
  };
}

/** Слить совпадающие точки и переписать индексы. Порядок детерминирован. */
export function weldByPosition(positions, tris, epsilon = 1e-6, originOf = null) {
  const map = new Map();
  const out = [];
  const keyOf = (x, y, z) => `${Math.round(x / epsilon)}|${Math.round(y / epsilon)}|${Math.round(z / epsilon)}`;
  const remap = new Int32Array(positions.length / 3).fill(-1);
  // Происхождение выжившей вершины: первая из совпавших. Без этого карта
  // терялась на сварке, и наследовать UV было не из чего.
  const kept = originOf ? [] : null;
  const at = (v) => {
    if (remap[v] !== -1) return remap[v];
    const k = keyOf(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    if (map.has(k)) { remap[v] = map.get(k); return remap[v]; }
    const idx = out.length / 3;
    out.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    if (kept) kept[idx] = Number.isFinite(originOf[v]) ? originOf[v] : v;
    map.set(k, idx);
    remap[v] = idx;
    return idx;
  };
  const idx = [];
  for (const t of tris) {
    const a = at(t[0]);
    const b = at(t[1]);
    const c = at(t[2]);
    if (a === b || b === c || a === c) continue; // схлопнулось в линию
    idx.push(a, b, c);
  }
  return { positions: out, indices: idx, originOf: kept };
}

// ─────────────────────────────── Зеркало ───────────────────────────────
//
// Половина модели → целая. Отрезаем всё, что левее плоскости, и отражаем
// остаток. Вершины ровно на плоскости не дублируются: они сшиваются сами,
// иначе по центру остаётся щель в один эпсилон.
//
// Это не «косметика»: симметричная модель руками почти не получается,
// а профи начинают с половины именно поэтому.

export function mirrorAxis(positions, indices, { axis = 'x', plane = 0, weld = true } = {}) {
  checkInput(positions, indices);
  const ax = axis === 'y' ? 1 : axis === 'z' ? 2 : 0;
  const tris = trisOf(indices);
  const vertexCount = positions.length / 3;
  const EPS = 1e-5;

  // Сначала РЕЖЕМ по плоскости, потом отбрасываем лишнее. Без разреза грань,
  // пересекающая плоскость, осталась бы целиком и после отражения легла бы
  // сама на себя — двойная геометрия и драка нормалей на шве.
  const out = [];
  for (let v = 0; v < vertexCount; v++) {
    out.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }
  const cutIdx = new Map();
  const cutAt = (u, v) => {
    const key = edgeKey(u, v);
    if (cutIdx.has(key)) return cutIdx.get(key);
    const du = out[u * 3 + ax] - plane;
    const dv = out[v * 3 + ax] - plane;
    // Ребро целиком в плоскости: новых точек не нужно, берём конец.
    if (Math.abs(du) < EPS * 10 && Math.abs(dv) < EPS * 10) {
      cutIdx.set(key, u);
      return u;
    }
    const t = Math.abs(du - dv) < 1e-12 ? 0.5 : du / (du - dv);
    const p = [out[u * 3], out[u * 3 + 1], out[u * 3 + 2]];
    const q = [out[v * 3], out[v * 3 + 1], out[v * 3 + 2]];
    const idx = pushPoint(out, add(p, mul(sub(q, p), t)));
    cutIdx.set(key, idx);
    return idx;
  };

  const kept = [];
  for (const t of tris) {
    const d = t.map((v) => out[v * 3 + ax] - plane);
    // Ноль — вершина на плоскости. Нулевой порог здесь не годится: после
    // первого разреза точки уже стоят точно на плоскости.
    const s = d.map((x) => (x < -EPS ? -1 : x > EPS ? 1 : 0));
    const hasNeg = s.includes(-1);
    const hasPos = s.includes(1);
    if (!hasNeg) { kept.push([t[0], t[1], t[2]]); continue; }
    if (!hasPos) {
      // Диагностика: почему грань выброшена.
      continue; // целиком с отбрасываемой стороны
    }
    const zeros = s.filter((x) => x === 0).length;
    if (zeros === 3) { kept.push([t[0], t[1], t[2]]); continue; } // вся грань в плоскости
    if (zeros === 2 && !hasPos && !hasNeg) { kept.push([t[0], t[1], t[2]]); continue; }
    if (zeros === 2) {
      // Ребро на плоскости: оставляем половину, что с плюсовой стороны.
      const plus = t.find((v, i) => s[i] === 1);
      const e0 = t.find((v, i) => s[i] === 0);
      const e1 = t.find((v, i) => s[i] === 0 && v !== e0);
      // Обход сохраняем как в исходной грани.
      const order = [plus, e0, e1].sort((a, b) => t.indexOf(a) - t.indexOf(b));
      kept.push([plus, order[1], order[2]]);
      continue;
    }
    if (zeros === 1) {
      const onIdx = s.indexOf(0);
      const p = t[onIdx];
      const q = t[(onIdx + 1) % 3];
      const r = t[(onIdx + 2) % 3];
      const sq = (s[(onIdx + 1) % 3] > 0) === (s[(onIdx + 2) % 3] > 0) ? null : cutAt(q, r);
      if (!sq) { kept.push([t[0], t[1], t[2]]); continue; }
      // Из двух половин берём ту, что по плюсовую сторону.
      if (s[(onIdx + 1) % 3] > 0) {
        kept.push([p, q, sq]);
        kept.push([p, sq, r]);
      } else {
        kept.push([p, sq, r]);
      }
      continue;
    }
    // Пересекают два ребра: одна вершина с одной стороны, две с другой.
    const lone = s.findIndex((x) => x !== 0 && s.filter((y) => y === x).length === 1);
    const p = t[lone];
    const q = t[(lone + 1) % 3];
    const r = t[(lone + 2) % 3];
    const sq = cutAt(p, q);
    const sr = cutAt(r, p);
    if (s[lone] > 0) {
      kept.push([p, sq, sr]);
    } else {
      kept.push([sq, q, r]);
      kept.push([sq, r, sr]);
    }
  }
  if (!kept.length) {
    throw new RatCoreError('RC-103', `Зеркало: с положительной стороны плоскости ${axis}=${plane} нет геометрии`,
      'Сдвинь plane: если модель целиком левее, поставь plane меньше её минимума по этой оси.');
  }
  // Плоскость не пересекла модель — зеркалить нечего, отражение наложится на
  // оригинал. Это самая частая ошибка: половину рисуют в 0..0.5, забывают,
  // что модель должна ДОХОДИТЬ до плоскости, и получают отражение самой себя.
  // Говорим об этом прямо, вместе с готовым числом.
  // Есть ли геометрия по ОБЕ стороны плоскости? Если да — зеркалить есть что.
  // Если модель только примыкает к плоскости (например, половина куба в
  // -0.5..0), отражение ляжет на неё же, и получится та же половина: это
  // ошибка в координатах, а не в инструменте.
  let hasNegSide = false;
  let hasPosSide = false;
  for (const t of tris) {
    const vals = t.map((v) => positions[v * 3 + ax] - plane);
    if (vals.some((x) => x < -EPS)) hasNegSide = true;
    if (vals.some((x) => x > EPS)) hasPosSide = true;
    if (hasNegSide && hasPosSide) break;
  }
  if (!(hasNegSide && hasPosSide)) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let v = 0; v < vertexCount; v++) {
      const val = positions[v * 3 + ax];
      if (val < lo) lo = val;
      if (val > hi) hi = val;
    }
    throw new RatCoreError('RC-103',
      `Зеркало: модель не пересекает плоскость ${axis}=${plane} (она занимает ${lo.toFixed(2)}..${hi.toFixed(2)})`,
      `Зеркалить можно только то, что стоит ПО ОБЕ стороны плоскости: половину рисуй от ${lo.toFixed(2)} до ${hi.toFixed(2)}, а плоскость ставь посередине — plane=${((lo + hi) / 2).toFixed(2)}. Тогда инструмент сам отрежет лишнее и отразит остаток.`);
  }

  // Теперь строим результат: сохранённая половина + её отражение.
  const final = [];
  const remap = new Map();
  const mirrorMap = new Map();
  // Ключ по координате: две РАЗНЫЕ вершины с одинаковыми координатами должны
  // получить один номер. Без этого на шве получается щель в эпсилон, и
  // детектор честно видит дыры.
  const posKey = (x, y, z) => `${Math.round(x / 1e-5)}|${Math.round(y / 1e-5)}|${Math.round(z / 1e-5)}`;
  const byPos = new Map();
  const addPoint = (p) => {
    const key = posKey(p[0], p[1], p[2]);
    if (byPos.has(key)) return byPos.get(key);
    const idx = pushPoint(final, p);
    byPos.set(key, idx);
    return idx;
  };
  const useVertex = (v) => {
    if (remap.has(v)) return remap.get(v);
    const idx = addPoint([out[v * 3], out[v * 3 + 1], out[v * 3 + 2]]);
    remap.set(v, idx);
    return idx;
  };
  const useMirror = (v) => {
    if (mirrorMap.has(v)) return mirrorMap.get(v);
    const p = [out[v * 3], out[v * 3 + 1], out[v * 3 + 2]];
    // Ключевая тонкость: отражённая вершина НЕ должна переиспользовать
    // индекс исходной, даже если координаты совпали. Иначе при плоскости,
    // которая не в нуле, отражение забирает вершины сохранённой половины и
    // половина исчезает. Совпадают они только на самой плоскости (там это
    // и нужно), и в этом случае плоскость совпадает с осью симметрии.
    const mirrored = [p[0], p[1], p[2]];
    mirrored[ax] = 2 * plane - p[ax];
    const idx = pushPoint(final, mirrored);
    mirrorMap.set(v, idx);
    return idx;
  };
  // На плоскости нужна отдельная версия, чтобы шов не разошёлся: у
  // сохранённой половины и отражённой точка на плоскости должна быть ОДНА.
  const planeVertex = new Map();
  const mirrorOnPlane = (v) => {
    if (planeVertex.has(v)) return planeVertex.get(v);
    const idx = useVertex(v);
    planeVertex.set(v, idx);
    return idx;
  };
  const idx = [];
  for (const t of kept) {
    idx.push(useVertex(t[0]), useVertex(t[1]), useVertex(t[2]));
  }
  const onPlane = (v) => Math.abs(out[v * 3 + ax] - plane) <= EPS * 10;
  for (const t of kept) {
    // Обход отражённой грани переворачиваем — иначе нормали внутрь.
    const mapV = (v) => (onPlane(v) ? mirrorOnPlane(v) : useMirror(v));
    idx.push(mapV(t[0]), mapV(t[2]), mapV(t[1]));
  }
  return { positions: final, indices: idx, keptFaces: kept.length, mirroredFaces: kept.length, cutVertices: cutIdx.size };
}

// ─────────────────────────────── Inset ───────────────────────────────
//
// Вдавить грань внутрь. Нужно, чтобы сделать «рамку», «окно», «дно» и потом
// выдавить это внутрь — без inset выдавливать нечего.

export function insetFace(positions, indices, { face = 0, amount = 0.1 } = {}) {
  checkInput(positions, indices);
  const tris = trisOf(indices);
  if (!Number.isInteger(face) || face < 0 || face >= tris.length) {
    throw new RatCoreError('RC-208', `Грани №${face} нет, всего ${tris.length}`,
      `Передай face от 0 до ${tris.length - 1}.`);
  }
  const t = tris[face];
  const a = pointOf(positions, t[0]);
  const b = pointOf(positions, t[1]);
  const c = pointOf(positions, t[2]);
  const center = mul(add(add(a, b), c), 1 / 3);
  const k = Math.max(0, Math.min(0.98, Number(amount)));
  const pull = (p) => add(center, mul(sub(p, center), 1 - k));

  const out = Array.from(positions);
  const na = pushPoint(out, pull(a));
  const nb = pushPoint(out, pull(b));
  const nc = pushPoint(out, pull(c));

  const idx = [];
  for (let f = 0; f < tris.length; f++) {
    if (f === face) continue;
    idx.push(tris[f][0], tris[f][1], tris[f][2]);
  }
  // Внутренняя грань.
  idx.push(na, nb, nc);
  // Три полоски по краям — они и дают «рамку».
  const a0 = t[0], b0 = t[1], c0 = t[2];
  idx.push(a0, b0, nb, a0, nb, na);
  idx.push(b0, c0, nc, b0, nc, nb);
  idx.push(c0, a0, na, c0, na, nc);
  return { positions: out, indices: idx, innerFace: tris.length };
}

// ───────────────────────────── Loop cut ─────────────────────────────
//
// Разрезать модель плоскостью: каждая грань, которую плоскость пересекает,
// делится. Нужно для «сделать шов посередине» и для подготовки inset/extrude.
//
// Режем строго по треугольникам: ребро, пересечённое плоскостью, даёт новую
// вершину, треугольник делится на 2 или 3 части. Совпадающие точки на общем
// ребре соседних граней переиспользуются по ключу ребра — иначе вдоль шва
// появляется щель.

export function loopCut(positions, indices, { axis = 'y', at = null } = {}) {
  checkInput(positions, indices);
  const ax = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
  // Без «at» режем посередине модели по этой оси. Ноль — плохое умолчание:
  // у детали, стоящей на полу, y=0 идёт ровно по краю, и инструмент отказывал
  // «плоскость не пересекает модель» там, где её просто не попросили задать.
  const box = (() => {
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < positions.length / 3; v++) {
      const val = positions[v * 3 + ax];
      if (val < lo) lo = val;
      if (val > hi) hi = val;
    }
    return { lo, hi };
  })();
  const hasAt = at !== null && at !== undefined && Number.isFinite(Number(at));
  const plane = hasAt ? Number(at) : (box.lo + box.hi) / 2;
  const tris = trisOf(indices);
  const vertexCount = positions.length / 3;
  const dist = new Array(vertexCount);
  let neg = 0, pos = 0;
  for (let v = 0; v < vertexCount; v++) {
    const d = positions[v * 3 + ax] - plane;
    dist[v] = Math.abs(d) < 1e-9 ? 0 : d;
    if (dist[v] < 0) neg++; else if (dist[v] > 0) pos++;
  }
  if (!neg || !pos) {
    throw new RatCoreError('RC-103', `Плоскость ${axis}=${plane} не пересекает модель`,
      `Модель занимает по этой оси от ${box.lo.toFixed(3)} до ${box.hi.toFixed(3)}. Поставь at между ними или не указывай вовсе — тогда режу посередине.`);
  }

  const out = [];
  for (let v = 0; v < vertexCount; v++) pushPoint(out, pointOf(positions, v));
  const splitIdx = new Map(); // `a|b` → индекс новой вершины
  const splitPoint = (u, v) => {
    const key = edgeKey(u, v);
    if (splitIdx.has(key)) return splitIdx.get(key);
    const su = dist[u], sv = dist[v];
    const t = Math.abs(su - sv) < 1e-12 ? 0.5 : su / (su - sv);
    const p = pointOf(positions, u);
    const q = pointOf(positions, v);
    const idx = pushPoint(out, add(p, mul(sub(q, p), t)));
    splitIdx.set(key, idx);
    return idx;
  };

  const idx = [];
  const emit = (tri) => {
    for (let i = 1; i + 1 < tri.length; i++) idx.push(tri[0], tri[i], tri[i + 1]);
  };
  const newVerts = []; // (u,v,w) → индекс или сам узел

  for (const t of tris) {
    const d = t.map((v) => dist[v]);
    const signs = d.map((x) => (x < 0 ? -1 : x > 0 ? 1 : 0));
    const onPlane = signs.filter((s) => s === 0).length;
    const negs = signs.filter((s) => s === -1).length;
    const poss = signs.filter((s) => s === 1).length;

    if (onPlane === 3) { emit(t); continue; }           // грань лежит в плоскости
    if (onPlane === 2) { emit(t); continue; }           // ребро в плоскости
    if (negs === 0 || poss === 0) { emit(t); continue; } // не пересекает

    if (onPlane === 1) {
      // Одна вершина на плоскости, две по разные стороны: делим на две.
      const onIdx = signs.indexOf(0);
      const p = t[onIdx];
      const q = t[(onIdx + 1) % 3];
      const r = t[(onIdx + 2) % 3];
      const s = splitPoint(q, r);
      emit([p, q, s]);
      emit([p, s, r]);
      continue;
    }

    // Общий случай: одна сторона имеет одну вершину, другая — две.
    let lone;
    if (negs === 1) lone = signs.indexOf(-1);
    else lone = signs.indexOf(1);
    const p = t[lone];
    const q = t[(lone + 1) % 3];
    const r = t[(lone + 2) % 3];
    const sq = splitPoint(p, q);
    const sr = splitPoint(r, p);
    emit([p, sq, sr]);
    emit([sq, q, r]);
    emit([sq, r, sr]);
  }

  return { positions: out, indices: idx, cutVertices: splitIdx.size };
}

// ───────────────────────── Удаление граней ─────────────────────────
//
// Стереть выбранные грани. Нужно, чтобы вырезать окно в стене, снять
// «крышку» у коробки перед выдавливанием, убрать внутреннюю перегородку.

/* Закрыть дыры: найти границы (рёбра с одной гранью) и затянуть каждую петлю.

   Зачем отдельный инструмент. Раньше протокол требовал «закрой дыры», а
   закрывать их было нечем: build.repair чинит рецепты, булевы меняют форму,
   weld сваривает вершины. Получался запрет без выхода — ровно то, чего в
   протоколе быть не должно. Здесь затягивается сама геометрия.

   Петля затягивается «веером» от первой вершины: для дыр в 3–5 рёбер это
   даёт правильные грани, а не длинные ленты. Обход петли берётся из граней,
   поэтому намотка новых треугольников согласована с соседями — иначе дыра
   закрыта, а нормали смотрят внутрь, и проверка честно ругается дальше. */
export function fillHoles(positions, indices, { maxLoop = 64 } = {}) {
  checkInput(positions, indices);
  const faces = [];
  for (let i = 0; i < indices.length; i += 3) faces.push([indices[i], indices[i + 1], indices[i + 2]]);

  const edges = buildEdgeMap(faces);
  // Граничное ребро — то, у которого ровно одна грань. Направление берём из
  // этой грани: так петля идёт «как смотрит» поверхность.
  const boundary = [];
  for (const rec of edges.values()) {
    if (rec.faces.length !== 1) continue;
    const f = faces[rec.faces[0]];
    for (let i = 0; i < f.length; i++) {
      const u = f[i];
      const v = f[(i + 1) % f.length];
      if ((u === rec.a && v === rec.b) || (u === rec.b && v === rec.a)) {
        boundary.push([u, v]);
        break;
      }
    }
  }
  if (!boundary.length) return { positions: Array.from(positions), indices: Array.from(indices), loops: 0, added: 0, openBefore: 0 };

  // Собираем петли: следующее ребро начинается там, где закончилось текущее.
  const byStart = new Map();
  boundary.forEach(([u, v], i) => {
    if (!byStart.has(u)) byStart.set(u, []);
    byStart.get(u).push(i);
  });
  const used = new Array(boundary.length).fill(false);
  const loops = [];
  for (let i = 0; i < boundary.length; i++) {
    if (used[i]) continue;
    const loop = [boundary[i][0], boundary[i][1]];
    used[i] = true;
    let guard = 0;
    while (guard++ < boundary.length + 1) {
      const tail = loop[loop.length - 1];
      if (tail === loop[0]) break;              // петля замкнулась
      const next = (byStart.get(tail) || []).find((j) => !used[j]);
      if (next === undefined) break;            // обрыв: это не петля, а щель
      used[next] = true;
      loop.push(boundary[next][1]);
      if (loop.length > maxLoop) break;
    }
    if (loop.length >= 4 && loop[loop.length - 1] === loop[0]) {
      loop.pop();                               // последняя = первой
      loops.push(loop);
    }
  }

  // Существующие грани по неупорядоченной тройке: нужны, чтобы не положить
  // новую грань поверх старой. У плоского листа петля — это его же край, и
  // «затяжка» давала два треугольника точно на месте прежних: открытые рёбра
  // исчезали, зато появлялись неманифолдные, а модель так и оставалась
  // непроходимой. Плоскому листу нужна толщина, а не заглушка.
  const known = new Set();
  for (let i = 0; i < indices.length; i += 3) {
    known.add([indices[i], indices[i + 1], indices[i + 2]].sort((a, b) => a - b).join(','));
  }

  const outPositions = Array.from(positions);
  const outIndices = Array.from(indices);
  let added = 0;
  let flat = 0;
  for (const loop of loops) {
    if (loop.length < 3) continue;
    // Веер: (loop[0], loop[i+1], loop[i]) — обратный обход, потому что петля
    // набрана по направлению граней, а новая грань должна смотреть туда же,
    // куда соседняя, то есть идти против направления граничного ребра.
    for (let i = 1; i + 1 < loop.length; i++) {
      const tri = [loop[0], loop[i + 1], loop[i]];
      const key = [...tri].sort((a, b) => a - b).join(',');
      if (known.has(key)) { flat++; continue; }
      known.add(key);
      outIndices.push(tri[0], tri[1], tri[2]);
      added++;
    }
  }
  return {
    positions: outPositions,
    indices: outIndices,
    loops: loops.length,
    added,
    flat,
    openBefore: boundary.length,
  };
}

export function deleteFaces(_positions, indices, { faces = [], island = false, angleDeg = 30 } = {}) {
  checkInput(_positions, indices);
  const tris = trisOf(indices);
  const requested = (Array.isArray(faces) ? faces : [faces]).map(Number);
  if (!requested.length) {
    throw new RatCoreError('RC-103', 'Не выбрано ни одной грани для удаления',
      'Передай faces: [0, 1] — номера треугольников (их список даёт build.inspect).');
  }
  const bad = requested.filter((f) => !Number.isInteger(f) || f < 0 || f >= tris.length);
  if (bad.length) {
    throw new RatCoreError('RC-208', `Граней №${bad.join(', ')} нет, всего ${tris.length}`,
      `Допустимы номера от 0 до ${tris.length - 1}.`);
  }

  // По умолчанию номер означает ТРЕУГОЛЬНИК, и удаляется ровно он — так
  // предсказуемее всего: «снёс грань 0» = граней стало на одну меньше.
  let drop = new Set(requested);
  if (island) {
    // island: номер понимается как ПЛОСКАЯ грань модели. У коробки это
    // квадрат из двух треугольников, и «удалить грань 0» сносит квадрат
    // целиком — именно этого обычно и хотят.
    const normals = tris.map((t) => {
      const a = pointOf(_positions, t[0]);
      const b = pointOf(_positions, t[1]);
      const c = pointOf(_positions, t[2]);
      return norm(cross(sub(b, a), sub(c, a)));
    });
    const cosLimit = Math.cos((Math.max(1, Math.min(89, Number(angleDeg) || 30)) * Math.PI) / 180);
    const edges = buildEdgeMap(tris);
    const same = new Set(requested);
    let grew = true;
    while (grew) {
      grew = false;
      for (const rec of edges.values()) {
        if (rec.faces.length !== 2) continue;
        const [f0, f1] = rec.faces;
        const in0 = same.has(f0);
        const in1 = same.has(f1);
        if (in0 === in1) continue;
        if (dot(normals[f0], normals[f1]) >= cosLimit) {
          same.add(f0);
          same.add(f1);
          grew = true;
        }
      }
    }
    drop = same;
  }

  const idx = [];
  for (let f = 0; f < tris.length; f++) {
    if (drop.has(f)) continue;
    idx.push(tris[f][0], tris[f][1], tris[f][2]);
  }
  if (!idx.length) {
    throw new RatCoreError('RC-103', 'Удалены все грани — модели не осталось',
      'Оставь хотя бы одну грань.');
  }
  return { positions: Array.from(_positions), indices: idx, removed: drop.size };
}

// ──────────────────── Правка вершин в группе (выделение) ────────────────────
//
// Переместить набор вершин. Это база для «потянуть угол», «сделать скос»,
// «выпрямить низ». Отдельный инструмент нужен потому, что модель из чисел
// приходит без имён вершин, и AI удобнее адресовать их координатами/рамкой.

export function moveVertexSet(positions, indices, { select = null, delta = [0, 0, 0] } = {}) {
  checkInput(positions, indices);
  const sel = selectVertices(positions, indices, select);
  const out = Array.from(positions);
  const [dx, dy, dz] = [Number(delta[0]) || 0, Number(delta[1]) || 0, Number(delta[2]) || 0];
  for (const v of sel.vertices) {
    out[v * 3] += dx;
    out[v * 3 + 1] += dy;
    out[v * 3 + 2] += dz;
  }
  return { positions: out, indices: Array.from(indices), moved: sel.vertices.length };
}

/**
 * Выбрать вершины. Способы (можно комбинировать):
 *   { ids: [1,2,3] }                     — по номерам
 *   { box: { minX, minY, minZ, maxX, maxY, maxZ } } — внутри коробки
 *   { where: 'y < 0.1' }                 — простым условием по x/y/z
 *   { near: [x,y,z], radius: 0.5 }       — в радиусе от точки
 * Без всего этого — все вершины.
 */
export function selectVertices(positions, indices, select = null) {
  const vertexCount = positions.length / 3;
  const ids = new Set();
  // Пустой объект означает «все вершины»: так короче писать «сдвинуть всю
  // модель», и это ровно то, что написано в описании инструмента. Раньше
  // {} уходил в ветку «способ не понят» и инструмент отказывал.
  const isEmpty = select && typeof select === 'object' && !Array.isArray(select)
    && !select.ids && !select.box && !select.where && !select.near;
  if (!select || isEmpty) {
    for (let v = 0; v < vertexCount; v++) ids.add(v);
  } else if (Array.isArray(select.ids)) {
    for (const v of select.ids) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n >= vertexCount) {
        throw new RatCoreError('RC-208', `Вершины №${v} нет, вершин ${vertexCount}`,
          `Номера вершин: от 0 до ${vertexCount - 1}. Их список даёт build.outline.`);
      }
      ids.add(n);
    }
  } else if (select.box) {
    const b = select.box;
    for (let v = 0; v < vertexCount; v++) {
      const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
      if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && z >= b.minZ && z <= b.maxZ) ids.add(v);
    }
  } else if (typeof select.where === 'string') {
    const fn = compileVertexWhere(select.where);
    for (let v = 0; v < vertexCount; v++) {
      if (fn(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2])) ids.add(v);
    }
  } else if (Array.isArray(select.near)) {
    const [cx, cy, cz] = select.near.map(Number);
    const r = Number(select.radius) || 0.5;
    const r2 = r * r;
    for (let v = 0; v < vertexCount; v++) {
      const dx = positions[v * 3] - cx;
      const dy = positions[v * 3 + 1] - cy;
      const dz = positions[v * 3 + 2] - cz;
      if (dx * dx + dy * dy + dz * dz <= r2) ids.add(v);
    }
  } else {
    throw new RatCoreError('RC-103', 'Способ выбора не понят',
      'Передай ids, box, where или near с radius.');
  }
  if (!ids.size) {
    throw new RatCoreError('RC-103', 'Выбор пуст: под условия не попала ни одна вершина',
      'Проверь границы box/near — их можно взять из build.probe (bounds).');
  }
  return { vertices: [...ids].sort((a, b) => a - b) };
}

/**
 * Условие вида `y < 0.1`, `x > 0 and z <= 0.5`, `y == 0`.
 * Разбирается вручную, без eval: движок исполняет чужой текст только там,
 * где это явно разрешено (build.sdf), и то в узком окружении.
 */
export function compileVertexWhere(text) {
  const src = String(text || '').trim();
  if (!src) {
    throw new RatCoreError('RC-103', 'Пустое условие выбора', 'Например: y < 0.1');
  }
  const clauses = src.split(/\s+(?:and|и|&&)\s+/i).map((part) => {
    const m = part.trim().match(/^(x|y|z)\s*(<=|>=|<|>|==|=)\s*(-?\d*\.?\d+(?:[eE][-+]?\d+)?)$/i);
    if (!m) {
      throw new RatCoreError('RC-103', `Не понял условие «${part.trim()}»`,
        'Части условия пиши как «y < 0.1», соединяй через «and». Допустимы x, y, z и сравнения <, <=, >, >=, ==.');
    }
    const axis = m[1].toLowerCase();
    const op = m[2] === '=' ? '==' : m[2];
    const value = Number(m[3]);
    return { axis, op, value };
  });
  const indexOf = { x: 0, y: 1, z: 2 };
  return (x, y, z) => {
    const p = [x, y, z];
    return clauses.every((c) => {
      const v = p[indexOf[c.axis]];
      switch (c.op) {
        case '<': return v < c.value;
        case '<=': return v <= c.value;
        case '>': return v > c.value;
        case '>=': return v >= c.value;
        default: return Math.abs(v - c.value) < 1e-6;
      }
    });
  };
}
