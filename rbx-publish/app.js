/* ============================================================
   rbx-publish/app.js — страница RBX Publish.
   • превью .rbxl/.rbxlx прямо в браузере (three.js, свой
     орбит-контроль под палец и мышь);
   • публикация через официальный Open Cloud API Roblox;
   • при блокировке CORS — локальный прокси (proxy.py) или
     готовая команда curl.
   ============================================================ */

import * as THREE from './vendor/three.module.js';
import { parsePlaceBlob } from './lib/parse.js';

const $ = (id) => document.getElementById(id);

const fileInput = $('file');
const demoBtn = $('demo');
const fileInfo = $('file-info');
const canvas = $('view');
const stageEmpty = $('stage-empty');
const statsEl = $('stats');
const partInfoEl = $('part-info');
const warningsEl = $('parse-warnings');
const apiKeyEl = $('api-key');
const universeEl = $('universe-id');
const placeEl = $('place-id');
const publishBtn = $('publish');
const pubResult = $('pub-result');
const pubFallback = $('pub-fallback');
const curlCmd = $('curl-cmd');
const copyCurlBtn = $('copy-curl');
const hideFallbackBtn = $('hide-fallback');

/* ---------- three.js: сцена, камера, свет ---------- */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fb8d8);
scene.fog = new THREE.Fog(0x8fb8d8, 800, 4000);

const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 20000);
const root = new THREE.Group();
scene.add(root);

const hemi = new THREE.HemisphereLight(0xffffff, 0x3a4048, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.15);
sun.position.set(0.6, 1, 0.35);
scene.add(sun);

/* ---------- Орбит-контроль (палец + мышь) ---------- */

const orbit = {
  target: new THREE.Vector3(0, 0, 0),
  theta: Math.PI * 0.25,
  phi: Math.PI * 0.32,
  radius: 120,
  goal: {
    target: new THREE.Vector3(0, 0, 0),
    theta: Math.PI * 0.25,
    phi: Math.PI * 0.32,
    radius: 120,
  },
};

function clampPhi(v) {
  return Math.min(Math.PI - 0.06, Math.max(0.06, v));
}

function applyOrbit() {
  const { target, theta, phi, radius } = orbit;
  const sinPhi = Math.sin(phi);
  camera.position.set(
    target.x + radius * sinPhi * Math.sin(theta),
    target.y + radius * Math.cos(phi),
    target.z + radius * sinPhi * Math.cos(theta),
  );
  camera.lookAt(target);
}

const pointers = new Map();
let pinchDist = 0;
let tapStart = null;

function pointerDistance() {
  const pts = [...pointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: Date.now() });
  if (pointers.size === 2) pinchDist = pointerDistance();
  if (pointers.size === 1) tapStart = { x: e.clientX, y: e.clientY, t: Date.now() };
});

canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });

  if (pointers.size === 1) {
    orbit.goal.theta -= dx * 0.0062;
    orbit.goal.phi = clampPhi(orbit.goal.phi - dy * 0.0062);
  } else if (pointers.size === 2) {
    const d = pointerDistance();
    if (pinchDist > 0 && d > 0) {
      orbit.goal.radius = Math.min(12000, Math.max(6, orbit.goal.radius * (pinchDist / d)));
    }
    pinchDist = d;
    // Панорама двумя пальцами — сдвиг цели в плоскости экрана.
    const dist = Math.hypot(dx, dy);
    if (dist > 0 && dist < 80) {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      const k = orbit.goal.radius * 0.0016;
      orbit.goal.target.addScaledVector(right, -dx * k);
      orbit.goal.target.addScaledVector(up, dy * k);
    }
  }
});

function endPointer(e) {
  const rec = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (
    rec &&
    pointers.size === 0 &&
    tapStart &&
    Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 9 &&
    Date.now() - tapStart.t < 450
  ) {
    pickAt(e.clientX, e.clientY);
  }
  tapStart = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  orbit.goal.radius = Math.min(12000, Math.max(6, orbit.goal.radius * Math.exp(e.deltaY * 0.0012)));
}, { passive: false });

/* ---------- Выбор детали по тапу ---------- */

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function pickAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(root.children, false);
  if (!hits.length) {
    partInfoEl.textContent = '';
    return;
  }
  const data = hits[0].object.userData;
  const f = (n) => (Number.isFinite(n) ? n.toFixed(1) : '?');
  const pos = `${f(data.p[0])}, ${f(data.p[1])}, ${f(data.p[2])}`;
  const size = `${f(data.size[0])}×${f(data.size[1])}×${f(data.size[2])}`;
  partInfoEl.textContent = `${data.name} (${data.cls}) · позиция ${pos} · размер ${size}`;
}

/* ---------- Геометрия ---------- */

function wedgeGeometry(size) {
  const [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const A = [-w, -h, -d];
  const B = [w, -h, -d];
  const C = [w, -h, d];
  const D = [-w, -h, d];
  const E = [-w, h, -d];
  const F = [w, h, -d];
  const tris = [
    A, B, C, A, C, D, // низ
    A, B, F, A, F, E, // вертикальная спинка (z = -d)
    E, F, C, E, C, D, // скос
    A, D, E, // левый торец
    B, F, C, // правый торец
  ];
  const positions = new Float32Array(tris.length * 3);
  tris.forEach((v, i) => {
    positions[i * 3] = v[0];
    positions[i * 3 + 1] = v[1];
    positions[i * 3 + 2] = v[2];
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const geometryCache = new Map();
function geometryFor(part) {
  const isWedge = part.cls === 'WedgePart' || part.cls === 'CornerWedgePart';
  const key = (isWedge ? 'w' : 'b') + part.size.map((n) => Math.round(n * 100) / 100).join(',');
  let geo = geometryCache.get(key);
  if (!geo) {
    geo = isWedge
      ? wedgeGeometry(part.size)
      : new THREE.BoxGeometry(part.size[0], part.size[1], part.size[2]);
    geometryCache.set(key, geo);
  }
  return geo;
}

function matrixFor(part) {
  const m = new THREE.Matrix4();
  const e = m.elements;
  const R = part.r;
  const p = part.p;
  e[0] = R[0]; e[1] = R[3]; e[2] = R[6]; e[3] = 0;
  e[4] = R[1]; e[5] = R[4]; e[6] = R[7]; e[7] = 0;
  e[8] = R[2]; e[9] = R[5]; e[10] = R[8]; e[11] = 0;
  e[12] = p[0]; e[13] = p[1]; e[14] = p[2]; e[15] = 1;
  return m;
}

/* ---------- Отрисовка сцены ---------- */

let grid = null;
let axes = null;

function disposeMaterial(mat) {
  if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
  else if (mat) mat.dispose();
}

function clearRoot() {
  for (const child of [...root.children]) {
    root.remove(child);
    if (child.material) disposeMaterial(child.material);
    // геометрия кэшируется по размеру — не удаляем здесь
  }
  if (grid) {
    scene.remove(grid);
    grid.geometry.dispose();
    disposeMaterial(grid.material);
    grid = null;
  }
  if (axes) {
    scene.remove(axes);
    axes.geometry.dispose();
    disposeMaterial(axes.material);
    axes = null;
  }
}

function renderScene(sceneData) {
  clearRoot();
  const parts = sceneData.parts;
  if (!parts.length) return null;

  const box = new THREE.Box3();
  const matCache = new Map();

  for (const part of parts) {
    const opacity = 1 - part.transparency;
    const matKey = `${part.color.join(',')}|${opacity.toFixed(2)}`;
    let mat = matCache.get(matKey);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({
        color: new THREE.Color(
          part.color[0] / 255,
          part.color[1] / 255,
          part.color[2] / 255,
        ),
        transparent: part.transparency > 0.001,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: part.transparency <= 0.001,
      });
      matCache.set(matKey, mat);
    }
    const mesh = new THREE.Mesh(geometryFor(part), mat);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(matrixFor(part));
    mesh.matrixWorldNeedsUpdate = true;
    mesh.userData = {
      name: part.name,
      cls: part.cls,
      p: part.p,
      size: part.size,
    };
    root.add(mesh);
    box.expandByObject(mesh);
  }

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z, 20);

  grid = new THREE.GridHelper(span * 3, 30, 0x55708a, 0x3d5064);
  grid.position.set(center.x, box.min.y - 0.5, center.z);
  scene.add(grid);

  axes = new THREE.AxesHelper(Math.min(span * 0.35, 30));
  axes.position.set(center.x, box.min.y, center.z);
  scene.add(axes);

  scene.fog.near = span * 2;
  scene.fog.far = span * 8;

  // Камера — на подлёте к карте.
  orbit.target.copy(center);
  orbit.goal.target.copy(center);
  orbit.goal.radius = Math.max(span * 1.35, 24);
  orbit.radius = orbit.goal.radius * 2.4;
  orbit.theta = orbit.goal.theta;
  orbit.phi = orbit.goal.phi;
  applyOrbit();

  return { span, center, box };
}

/* ---------- Цикл кадра ---------- */

function resize() {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  if (canvas.width !== w * renderer.getPixelRatio() || canvas.height !== h * renderer.getPixelRatio()) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}

function frame() {
  resize();
  // Плавное следование за целью (без физики — чистая интерполяция).
  orbit.theta += (orbit.goal.theta - orbit.theta) * 0.16;
  orbit.phi += (orbit.goal.phi - orbit.phi) * 0.16;
  orbit.radius += (orbit.goal.radius - orbit.radius) * 0.14;
  orbit.target.lerp(orbit.goal.target, 0.16);
  applyOrbit();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- Загрузка файла ---------- */

let currentFile = null;

function fmtSize(bytes) {
  if (bytes < 1024) return bytes + ' Б';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
  return (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
}

async function loadFile(file) {
  currentFile = file;
  fileInfo.innerHTML = `<b>${escapeHtml(file.name)}</b> · ${fmtSize(file.size)} · превью считается локально`;
  stageEmpty.classList.add('gone');
  statsEl.textContent = 'Читаю файл…';
  partInfoEl.textContent = '';
  warningsEl.textContent = '';
  hideResult();

  try {
    const t0 = performance.now();
    const data = await parsePlaceBlob(file);
    const ms = Math.round(performance.now() - t0);

    const built = renderScene(data);
    const s = data.stats;
    const bits = [
      `частей: ${s.parts}`,
      `моделей: ${s.models}`,
      `скриптов: ${s.scripts}`,
      `клинов: ${s.wedges}`,
      `мешей: ${s.meshes}`,
      `террейн: ${s.terrain}`,
      `инстансов: ${s.total}`,
    ];
    if (s.hiddenParts) bits.push(`в хранилищах (не показаны): ${s.hiddenParts}`);
    statsEl.textContent = bits.join(' · ') + ` · разбор ${ms} мс`;

    if (!built) {
      statsEl.textContent += ' · нет части для показа';
      stageEmpty.classList.remove('gone');
      stageEmpty.textContent = 'В файле нет частей с геометрией';
    }

    const notes = data.warnings.slice(0, 6);
    if (data.warnings.length > 6) notes.push(`… и ещё ${data.warnings.length - 6}`);
    warningsEl.textContent = notes.join('\n');
  } catch (err) {
    statsEl.textContent = '';
    stageEmpty.classList.remove('gone');
    stageEmpty.textContent = 'Не удалось разобрать файл';
    warningsEl.textContent = String(err && err.message ? err.message : err);
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files && fileInput.files[0];
  if (file) loadFile(file);
});

demoBtn.addEventListener('click', async () => {
  try {
    const res = await fetch('samples/sample.rbxlx');
    const blob = await res.blob();
    loadFile(new File([blob], 'sample.rbxlx', { type: 'application/xml' }));
  } catch (err) {
    warningsEl.textContent = 'Демо не открылось: ' + err.message;
  }
});

/* ---------- Публикация ---------- */

function showResult(text, ok) {
  pubResult.textContent = text;
  pubResult.classList.add('show');
  pubResult.classList.toggle('ok', Boolean(ok));
  pubResult.classList.toggle('err', !ok);
}

function hideResult() {
  pubResult.classList.remove('show', 'ok', 'err');
}

function publishUrl(universeId, placeId, versionType) {
  return (
    `https://apis.roblox.com/universes/v1/${universeId}/places/${placeId}/versions` +
    `?versionType=${versionType}`
  );
}

function contentTypeFor(file) {
  return file.name.toLowerCase().endsWith('.rbxlx') ? 'application/xml' : 'application/octet-stream';
}

function curlFor(url, key, file) {
  return (
    `curl --location --request POST '${url}' \\\n` +
    `  --header 'x-api-key: ${key}' \\\n` +
    `  --header 'Content-Type: ${contentTypeFor(file)}' \\\n` +
    `  --data-binary @${file.name}`
  );
}

function showFallback(url, key, file) {
  curlCmd.textContent = curlFor(url, key, file);
  pubFallback.classList.remove('gone');
}

async function publish() {
  const key = apiKeyEl.value.trim();
  const universeId = universeEl.value.trim();
  const placeId = placeEl.value.trim();
  const versionType = document.querySelector('input[name="vtype"]:checked').value;

  if (!currentFile) {
    showResult('Сначала открой файл (.rbxl / .rbxlx).', false);
    return;
  }
  if (!key) {
    showResult('Введи API-ключ Open Cloud (create.roblox.com/credentials → Create API Key).', false);
    return;
  }
  if (!/^\d+$/.test(universeId) || !/^\d+$/.test(placeId)) {
    showResult('Universe ID и Place ID — только цифры (найди их на Creator Dashboard).', false);
    return;
  }

  const url = publishUrl(universeId, placeId, versionType);
  const ct = contentTypeFor(currentFile);
  const body = await currentFile.arrayBuffer();

  publishBtn.disabled = true;
  publishBtn.textContent = 'Публикую…';
  pubFallback.classList.add('gone');

  try {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'x-api-key': key, 'Content-Type': ct },
        body,
      });
    } catch (directErr) {
      // CORS или сеть: пробуем локальный прокси (proxy.py), если страница открыта через него.
      res = await fetch('/publish', {
        method: 'POST',
        headers: {
          'X-Publish-Url': url,
          'X-Api-Key': key,
          'Content-Type': ct,
          'X-Rbx-Publish': '1',
        },
        body,
      });
      if (!res.headers.get('X-Rbx-Publish')) {
        showResult(
          'Прямой запрос к apis.roblox.com заблокирован браузером (CORS), а локального прокси нет.\n' +
            'Ниже — два рабочих способа опубликовать этот файл.',
          false,
        );
        showFallback(url, key, currentFile);
        return;
      }
      void directErr;
    }

    const text = await res.text();
    if (res.ok) {
      let msg = `HTTP ${res.status}\n${text}`;
      try {
        const json = JSON.parse(text);
        if (json.version) msg = `Готово! Опубликована версия ${json.version} (${versionType}).\n${text}`;
      } catch { /* не JSON — оставляем как есть */ }
      showResult(msg, true);
    } else {
      showResult(`Ошибка HTTP ${res.status}\n${text}`, false);
      // Нет доступа к ключу/игре (401/403) или прокси не смог дойти
      // до Roblox (5xx) — даём запасной путь: curl или инструкцию.
      if (res.status === 401 || res.status === 403 || res.status >= 500) {
        showFallback(url, key, currentFile);
      }
    }
  } catch (err) {
    showResult(
      'Не удалось связаться с Roblox: ' + (err && err.message ? err.message : err) +
        '\nПроверь интернет; если это CORS — используй прокси или curl ниже.',
      false,
    );
    showFallback(url, key, currentFile);
  } finally {
    publishBtn.disabled = false;
    publishBtn.textContent = 'Опубликовать файл';
  }
}

publishBtn.addEventListener('click', publish);

copyCurlBtn.addEventListener('click', async () => {
  const text = curlCmd.textContent;
  try {
    await navigator.clipboard.writeText(text);
    copyCurlBtn.textContent = 'Скопировано ✓';
    setTimeout(() => { copyCurlBtn.textContent = 'Скопировать curl'; }, 1600);
  } catch {
    showResult('Скопируй команду вручную из поля выше.', false);
  }
});

hideFallbackBtn.addEventListener('click', () => {
  pubFallback.classList.add('gone');
});
