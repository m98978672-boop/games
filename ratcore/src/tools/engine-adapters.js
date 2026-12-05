/* ============================================================
   Адаптеры движков — RatCore говорит на форматах других движков.
   ------------------------------------------------------------
   Принцип: никакого чужого рантайма внутри движка. Но любой
   движок/редактор/игра понимает три вещи: Wavefront OBJ, glTF 2.0
   (JSON) и растровые сырые буферы. Здесь — нативные адаптеры на
   вершине проверенных путей RatCore:

     exportMesh/exportScene/importRecipe  — существующие tools.bridge.*
     (guard, запечатывание, печать свежести — всё применяется само).

   threejs  — WebGL-рендер живёт в игре; сюда отдаётся геометрия и
              обратно забирается модель из любой Three.js-игры.
   godot4   — то же самое для Godot 4 (.obj / .gltf / .tscn / JSON ArrayMesh);
              GDScript-потребитель — в игре.
   canvas2d — растровый буфер карты (никем не исполняется здесь;
              игра сама рисует ImageData) + список команд отрисовки.
   federation — RatCore ↔ RatCore: otпечаток состояния на тике,
              сверка пиров, честный отказ RC-604 при рассинхроне.

   Адаптеры НЕ обходят guard: импорт идёт через bridge.importRecipe
   (движок сам разбирает, чинит и запечатывает), экспорт — через
   bridge.exportMesh/exportScene (read-only копия из vault).
   ============================================================ */

// Локальная копия cyrb53 (как в work-ledger) — без импорта из журнала.
function cyrb53(str, seed) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 = Math.imul(h1 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 = Math.imul(h2 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) * 4294967296 + (h1 >>> 0);
}

const b64encode = (u8) => {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < u8.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, u8.subarray(i, i + CHUNK));
  }
  return typeof Buffer !== 'undefined' ? Buffer.from(bin, 'binary').toString('base64')
    : typeof btoa !== 'undefined' ? btoa(bin)
    : (() => { throw new Error('base64 недоступен в этой среде'); })();
};

const b64decode = (s) => {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
  if (typeof atob !== 'undefined') {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  throw new Error('base64 недоступен в этой среде');
};

const num = (n, d = 6) => Number(Number(n).toFixed(d));
const sanitizeName = (s) => String(s || 'ratcore-mesh').replace(/[^\w.-]+/g, '_').slice(0, 64) || 'ratcore-mesh';
const hexOf = (rgb) => `#${rgb.slice(0, 3).map((c) => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0')).join('')}`;

// RatCore (x, h, y-вперёд) → y-up right-handed (glTF / OBJ / Three.js / Godot 4)
const toGltfAxes = ([x, h, y]) => [x, h, -y];
const flipWinding = (indices) => { // тот же смысл, что и у bridge: отражение оси меняет ориентацию оболочки
  const out = Array.from(indices);
  for (let i = 0; i < out.length; i += 3) { const t = out[i + 1]; out[i + 1] = out[i + 2]; out[i + 2] = t; }
  return out;
};

export function createEngineAdapters({ RatCoreError, getTools, getRuntime } = {}) {
  if (typeof RatCoreError !== 'function') throw new TypeError('createEngineAdapters: нужен RatCoreError');
  const tools = () => (typeof getTools === 'function' ? getTools() : null);
  const runtime = () => (typeof getRuntime === 'function' ? getRuntime() : {});
  const unwrap = (out, what) => {
    if (out && out.ok === false) {
      const err = out.error || {};
      throw new RatCoreError(err.code || 'RC-999', err.message || `${what}: отказ`, err.autoFixHint);
    }
    return out && out.data !== undefined ? out.data : out;
  };

  const exportMeshPayload = (args, format, name) => {
    if (!args || !args.mesh) {
      throw new RatCoreError('RC-712', 'Нужен хэндл mesh', 'Сначала build.primitive / build.combine — handle придёт в ответе.');
    }
    const t = tools();
    if (!t || !t.bridge || typeof t.bridge.exportMesh !== 'function') {
      throw new RatCoreError('RC-104', 'bridge.exportMesh недоступен в этом экземпляре', 'Собери движок с pack:ai-team.');
    }
    return unwrap(t.bridge.exportMesh({ mesh: args.mesh, format, name: sanitizeName(name || args.name) }), 'экспорт');
  };

  // ---------------------------------------------------------------- OBJ ---
  const exportObj = (args) => {
    const name = sanitizeName(args && args.name);
    const payload = exportMeshPayload(args, 'threejs', name);
    const { positions, normals, uvs, index, colors } = payload.payload;
    const { triCount, vertexCount, bounds } = payload;
    const lines = [`# RatCore OBJ export «${name}»`, `o ${name}`];
    for (let i = 0; i < positions.length; i += 3) {
      if (colors) {
        const vi = Math.floor(i / 3) * 4;
        lines.push(`v ${num(positions[i])} ${num(positions[i + 1])} ${num(positions[i + 2])} ${num(colors[vi])} ${num(colors[vi + 1])} ${num(colors[vi + 2])}`);
      } else lines.push(`v ${num(positions[i])} ${num(positions[i + 1])} ${num(positions[i + 2])}`);
    }
    if (uvs) for (let i = 0; i < uvs.length; i += 2) lines.push(`vt ${num(uvs[i])} ${num(uvs[i + 1])}`);
    if (normals) for (let i = 0; i < normals.length; i += 3) lines.push(`vn ${num(normals[i])} ${num(normals[i + 1])} ${num(normals[i + 2])}`);
    const idx = index;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] + 1, b = idx[i + 1] + 1, c = idx[i + 2] + 1;
      lines.push(uvs && normals ? `f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`
        : normals ? `f ${a}//${a} ${b}//${b} ${c}//${c}` : `f ${a} ${b} ${c}`);
    }
    return { format: 'obj', name, triCount, vertexCount, bounds, text: lines.join('\n') + '\n' };
  };

  const parseObj = (text) => {
    if (typeof text !== 'string' || !text.trim()) {
      throw new RatCoreError('RC-103', 'Пустой OBJ', 'Пришли текст Wavefront OBJ: строки v/f обязательны.');
    }
    const vertices = [], faces = [], colors = [];
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const parts = line.split(/\s+/);
      if (parts[0] === 'v') {
        vertices.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
        if (parts.length >= 7) colors.push([Number(parts[4]), Number(parts[5]), Number(parts[6])]);
      } else if (parts[0] === 'f') {
        const refs = parts.slice(1).map((tok) => {
          const i = parseInt(String(tok).split('/')[0], 10);
          if (!Number.isFinite(i)) throw new RatCoreError('RC-208', `OBJ: кривой индекс грани «${tok}»`, 'Индексы — целые числа, с единицы или с минуса.');
          return i > 0 ? i - 1 : vertices.length + i; // отрицательные — от конца
        });
        for (let i = 2; i < refs.length; i++) faces.push([refs[0], refs[i - 1], refs[i]]);
      }
    }
    if (!vertices.length || !faces.length) {
      throw new RatCoreError('RC-103', 'В OBJ нет вершин или граней', 'Нужны строки «v x y z» и «f a b c».');
    }
    return { vertices, faces, colors };
  };

  const importParsedIntoRatcore = ({ vertices, faces, colors }, name) => {
    // glTF/OBJ — y-up right-handed; RatCore — (x, h, y-вперёд): отражаем z и разворачиваем грани обратно.
    const verts = vertices.map(([x, hy, z]) => [num(x, 6), num(hy, 6), num(-z, 6)]);
    const tris = flipWinding(faces.flat());
    const ratFaces = [];
    for (let i = 0; i < tris.length; i += 3) ratFaces.push([tris[i], tris[i + 1], tris[i + 2]]);
    const avg = colors.length ? colors.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]], [0, 0, 0]).map((v) => v / colors.length) : null;
    const t = tools();
    return {
      kind: 'obj',
      imported: true,
      name,
      mesh: unwrap(t.bridge.importRecipe({
        recipeJson: {
          kind: 'json',
          model: { name, vertices: verts, faces: ratFaces, color: avg ? hexOf(avg) : '#8fb8d8' },
          weld: true,
          center: false,
        },
      }), 'импорт').mesh,
      stats: { vertices: verts.length, tris: ratFaces.length },
      note: 'glTF/OBJ загружены y-up; z отражён и грани развёрнуты обратно в систему RatCore.',
    };
  };

  const importObj = (args) => {
    const parsed = parseObj(args && (args.text || args.obj));
    return importParsedIntoRatcore(parsed, sanitizeName(args && args.name));
  };

  // --------------------------------------------------------------- glTF ---
  const align4 = (n) => (n + 3) & ~3;

  const exportGltf = (args) => {
    const name = sanitizeName(args && args.name);
    const payload = exportMeshPayload(args, 'threejs', name);
    const { positions, normals, uvs, index, colors } = payload.payload;
    const { triCount, vertexCount, bounds } = payload;
    const useU32 = vertexCount > 65535;
    const posBytes = positions.length * 4;
    const nrmBytes = normals ? normals.length * 4 : 0;
    const colBytes = colors ? colors.length * 4 : 0;
    const idxBytes = index.length * (useU32 ? 4 : 2);
    const total = align4(posBytes) + align4(nrmBytes) + align4(colBytes) + align4(idxBytes);
    const buf = new Uint8Array(total);
    const dv = new DataView(buf.buffer);
    let off = 0;
    for (let i = 0; i < positions.length; i++) dv.setFloat32(off + i * 4, positions[i], true);
    const posView = { byteOffset: off, byteLength: posBytes };
    off = align4(off + posBytes);
    const nrmView = normals ? { byteOffset: off, byteLength: nrmBytes } : null;
    if (normals) { for (let i = 0; i < normals.length; i++) dv.setFloat32(off + i * 4, normals[i], true); off = align4(off + nrmBytes); }
    const colView = colors ? { byteOffset: off, byteLength: colBytes } : null;
    if (colors) { for (let i = 0; i < colors.length; i++) dv.setFloat32(off + i * 4, colors[i], true); off = align4(off + colBytes); }
    const idxOff = off;
    if (useU32) for (let i = 0; i < index.length; i++) dv.setUint32(idxOff + i * 4, index[i], true);
    else for (let i = 0; i < index.length; i++) dv.setUint16(idxOff + i * 2, index[i], true);
    // min/max обязаны быть у POSITION (требование спецификации glTF 2.0)
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (positions[i + k] < min[k]) min[k] = positions[i + k];
        if (positions[i + k] > max[k]) max[k] = positions[i + k];
      }
    }
    const bufferViews = [{ buffer: 0, ...posView }];
    const accessors = [
      { bufferView: 0, componentType: 5126, count: vertexCount, type: 'VEC3', min: min.map(num), max: max.map(num) },
    ];
    let bv = 1;
    if (nrmView) { bufferViews.push({ buffer: 0, ...nrmView }); accessors.push({ bufferView: bv, componentType: 5126, count: vertexCount, type: 'VEC3' }); bv++; }
    if (colView) { bufferViews.push({ buffer: 0, ...colView }); accessors.push({ bufferView: bv, componentType: 5126, count: vertexCount, type: 'VEC4' }); bv++; }
    bufferViews.push({ buffer: 0, byteOffset: idxOff, byteLength: idxBytes });
    accessors.push({ bufferView: bv, componentType: useU32 ? 5125 : 5123, count: index.length, type: 'SCALAR' });
    const attributes = { POSITION: 0 };
    if (nrmView) attributes.NORMAL = 1;
    if (colView) attributes.COLOR_0 = nrmView ? 2 : 1;
    const gltf = {
      asset: { version: '2.0', generator: 'ratcore exportGltf' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ name, mesh: 0 }],
      meshes: [{ name, primitives: [{ attributes, indices: bv, material: 0 }] }],
      materials: [{ name: 'ratcore-material', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9 } }],
      accessors,
      bufferViews,
      buffers: [{ byteLength: total, uri: `data:application/octet-stream;base64,${b64encode(buf)}` }],
    };
    return { format: 'gltf', name, triCount, vertexCount, bounds, text: JSON.stringify(gltf), bytes: total, note: 'Один меш, вершины COLOR_0/NORMAL, без текстур; трансформы сцены — тождество.' };
  };

  const importGltf = (args) => {
    const raw = args && (args.gltf || args.text || args.gltfJson || args.json);
    if (!raw) throw new RatCoreError('RC-712', 'Нужен glTF (JSON или текст)', 'Передай gltf: «{...}» — .gltf без внешних файлов.');
    let gltf;
    try { gltf = typeof raw === 'string' ? JSON.parse(raw) : raw; }
    catch (err) { throw new RatCoreError('RC-103', `glTF не разбирается как JSON: ${String(err && err.message).slice(0, 80)}`, 'Это должен быть .gltf-JSON, а не .glb.'); }
    if (!gltf || gltf.asset?.version !== '2.0') {
      throw new RatCoreError('RC-103', 'glTF: нет asset.version «2.0»', 'Поддерживается glTF 2.0 (JSON).');
    }
    const scene = gltf.scenes && gltf.scenes[gltf.scene ?? 0];
    const node = scene && gltf.nodes && gltf.nodes[scene.nodes[0]];
    const meshDef = node && gltf.meshes && gltf.meshes[node.mesh];
    const prim = meshDef && meshDef.primitives && meshDef.primitives[0];
    if (!prim || prim.attributes?.POSITION === undefined) {
      throw new RatCoreError('RC-103', 'glTF: не найден POSITION у первого примитива', 'Поддерживается один меш с одной примитивой.');
    }
    const posAcc = gltf.accessors[prim.attributes.POSITION];
    if (posAcc.componentType !== 5126 || posAcc.type !== 'VEC3') {
      throw new RatCoreError('RC-103', 'glTF: POSITION не FLOAT VEC3', 'Поддерживаются только FLOAT VEC3 позиции.');
    }
    const dataUri = gltf.buffers && gltf.buffers[0] && gltf.buffers[0].uri;
    const b64 = typeof dataUri === 'string' && dataUri.startsWith('data:') ? dataUri.slice(dataUri.indexOf('base64,') + 7) : null;
    if (!b64) throw new RatCoreError('RC-103', 'glTF: буфер не embedded data URI', 'Внешние .bin не поддерживаются — возьми self-contained .gltf.');
    const rawBuf = b64decode(b64);
    const readView = (acc) => {
      const bv = gltf.bufferViews[acc.bufferView];
      const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
      return { bytes: rawBuf.subarray(off, off + bv.byteLength), acc };
    };
    const { bytes: posBytes, acc: pA } = readView(posAcc);
    const dv = new DataView(posBytes.buffer, posBytes.byteOffset, posBytes.byteLength);
    const vertices = [];
    for (let i = 0; i < pA.count; i++) vertices.push([dv.getFloat32(i * 12, true), dv.getFloat32(i * 12 + 4, true), dv.getFloat32(i * 12 + 8, true)]);
    let faces = [];
    if (prim.indices !== undefined) {
      const idxAcc = gltf.accessors[prim.indices];
      const { bytes: idxBytes } = readView(idxAcc);
      const dv2 = new DataView(idxBytes.buffer, idxBytes.byteOffset, idxBytes.byteLength);
      const idx = [];
      const stride = idxAcc.componentType === 5125 ? 4 : 2;
      for (let i = 0; i < idxAcc.count; i++) idx.push(stride === 4 ? dv2.getUint32(i * 4, true) : dv2.getUint16(i * 2, true));
      for (let i = 0; i < idx.length; i += 3) faces.push([idx[i], idx[i + 1], idx[i + 2]]);
    } else {
      for (let i = 0; i < vertices.length; i += 3) faces.push([i, i + 1, i + 2]);
    }
    const out = importParsedIntoRatcore({ vertices, faces, colors: [] }, sanitizeName(args && args.name));
    return { ...out, kind: 'gltf', note: out.note + ' Трансформы узлов сцены не применялись (экспорт тождество).' };
  };

  // ------------------------------------------------------------ canvas2d ---
  const RAMP = [
    [-3, [16, 42, 92]], [-1, [34, 92, 152]], [0, [52, 122, 172]], [0.6, [186, 178, 118]],
    [1.2, [84, 148, 88]], [3, [96, 138, 84]], [6, [112, 108, 104]], [9, [236, 236, 240]],
  ];
  const rampColor = (h) => {
    if (h <= RAMP[0][0]) return RAMP[0][1];
    for (let i = 1; i < RAMP.length; i++) {
      if (h <= RAMP[i][0]) {
        const [h0, c0] = RAMP[i - 1], [h1, c1] = RAMP[i];
        const t = (h - h0) / Math.max(1e-9, h1 - h0);
        return c0.map((v, k) => Math.round(v + (c1[k] - v) * t));
      }
    }
    return RAMP[RAMP.length - 1][1];
  };
  const exportMap = (args = {}) => {
    const { heightField } = runtime();
    if (!heightField || !heightField.data) {
      throw new RatCoreError('RC-712', 'В этом экземпляре нет heightField', 'Создай движок с heightField: { width, height, cellSize, originX, originY }.');
    }
    const { width, height, cellSize, originX, originY, data } = heightField;
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < data.length; i++) { if (data[i] < min) min = data[i]; if (data[i] > max) max = data[i]; }
    const rgba = new Uint8Array(width * height * 4);
    for (let iy = 0; iy < height; iy++) {
      for (let ix = 0; ix < width; ix++) {
        const h = data[iy * width + ix];
        const [r, g, b] = rampColor(h);
        // строка 0 растра сверху: gy растёт снизу-вверх, поэтому переворачиваем
        const row = height - 1 - iy;
        const o = (row * width + ix) * 4;
        rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255;
      }
    }
    return {
      format: 'canvas2d-imagedata', width, height, cellSize, originX, originY,
      minHeight: num(min), maxHeight: num(max),
      rgbaLength: rgba.length, rgbaBase64: b64encode(rgba),
      mapping: { formula: 'px = (x - originX) / cellSize; py = height - 1 - (y - originY) / cellSize', rowMajor: true, flipY: true, origin: [originX, originY] },
      note: 'Гипсометрия: глубина → песок → трава → скала → снег. ImageData готов к new ImageData(...).',
    };
  };

  const worldToScreen = (args = {}) => {
    const { heightField } = runtime();
    if (!heightField) throw new RatCoreError('RC-712', 'В этом экземпляре нет heightField', 'Создай движок с heightField.');
    const x = Number(args.x), y = Number(args.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new RatCoreError('RC-712', 'worldToScreen: нужны x и y', 'Пример: { x: 10, y: -20 }.');
    }
    const { width, height, cellSize, originX, originY } = heightField;
    return {
      x, y,
      px: num((x - originX) / cellSize, 4),
      py: num(height - 1 - (y - originY) / cellSize, 4),
      inside: x >= originX && y >= originY && (x - originX) / cellSize <= width - 1 && (y - originY) / cellSize <= height - 1,
    };
  };

  const exportDrawList = (args) => {
    const t = tools();
    return unwrap(t.bridge.exportScene({ format: 'canvas-2d', ...(args || {}) }), 'список отрисовки');
  };

  // ---------------------------------------------------------- federation ---
  const ownState = ({ tick } = {}) => {
    const { entities, clock } = runtime();
    const t = Number.isFinite(Number(tick)) ? Number(tick) : (clock && Number.isFinite(clock.tick) ? clock.tick : 0);
    const ents = entities instanceof Map ? [...entities.values()] : [];
    const rows = ents.map((e) => [String(e.id), num(e.x, 4), num(e.y, 4), num(e.h, 4), num(e.yaw, 4), num(e.scale, 4), num(e.radius, 4), String(e.tag)]);
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    return { tick: t, rows };
  };
  const stateHashOf = ({ tick } = {}) => {
    const { tick: t, rows } = ownState({ tick });
    const src = JSON.stringify({ tick: t, rows });
    const hi = cyrb53(src, 0x89abcde).toString(16).padStart(14, '0');
    const lo = cyrb53(src, 0x1234567).toString(16).padStart(14, '0');
    return { tick: t, stateHash: `cyrb53x2:${hi}:${lo}`, entities: rows.length };
  };
  const stateHash = (args) => stateHashOf(args || {});
  const syncTick = (args = {}) => {
    const own = stateHashOf(args);
    const peer = args.peerStateHash ?? null;
    return { ...own, peerStateHash: peer, inSync: peer == null ? null : peer === own.stateHash };
  };
  const verifyPeer = (args = {}) => {
    const own = stateHashOf(args);
    const peerTick = Number(args.peerTick);
    const peerHash = args.peerStateHash;
    if (!Number.isFinite(peerTick) || typeof peerHash !== 'string' || !peerHash) {
      throw new RatCoreError('RC-712', 'verifyPeer: нужны peerTick и peerStateHash', 'Пример: { peerTick: 60, peerStateHash: "cyrb53x2:…" }.');
    }
    if (peerTick !== own.tick) {
      throw new RatCoreError('RC-604', `verifyPeer: тик пира ${peerTick} ≠ наш ${own.tick}`, 'Сверься на одном тике (lockstep).');
    }
    if (peerHash !== own.stateHash) {
      throw new RatCoreError('RC-604', 'verifyPeer: stateHash расходится — рассинхрон мира', 'Откат к последнему общему тику (rollback) или новая синхронизация.');
    }
    return { inSync: true, tick: own.tick, stateHash: own.stateHash };
  };
  const peerInfo = () => {
    const { entities, clock } = runtime();
    return {
      protocol: 'ratcore-bridge/1',
      engine: 'ratcore',
      transports: ['inproc', 'postmessage', 'file', 'ws*'],
      tick: clock && Number.isFinite(clock.tick) ? clock.tick : 0,
      entities: entities instanceof Map ? entities.size : 0,
      note: 'inproc — мост в тот же процесс; file — папки comms/bridges/<peer>/{in,out}; ws — опциональный локальный сервер.',
    };
  };

  const geometry3d = { exportMesh: exportMeshPayload, exportObj, exportGltf, importObj, importGltf };
  return {
    threejs: { ...geometry3d, exportScene: (args) => unwrap(tools().bridge.exportScene({ format: 'three-json', ...(args || {}) }), 'сцена') },
    godot4: { ...geometry3d, exportScene: (args) => unwrap(tools().bridge.exportScene({ format: 'godot-tscn', ...(args || {}) }), 'сцена') },
    canvas2d: { exportMap, worldToScreen, exportDrawList },
    federation: { stateHash, syncTick, verifyPeer, peerInfo },
  };
}
