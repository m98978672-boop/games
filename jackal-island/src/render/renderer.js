// Отрисовка: чанки, камера, персонажи, предметы, оружие в руках и эффекты.
import { CHUNK, PLAYER } from '../core/constants.js';
import { B, BLOCKS } from '../world/blocks.js';
import { meshChunk } from './mesher.js';
import { textureIndex, averageColor, CRACK_STAGES } from './textures.js';
import { createTextureArray, createUniforms, chunkMaterials, modelMaterial } from './materials.js';
import { createEntityModel, createViewModel, handMesh, extrudedIcon, boxesGeometry, headTop } from './models.js';
import { flatIcon } from './icons.js';
import { Sky } from './sky.js';
import { Effects } from './effects.js';
import { ITEMS } from '../game/items.js';
import { heldItem } from '../game/player.js';
import { lookVector } from '../game/combat.js';

const THREE = window.THREE;

const MUZZLE = { pistol: [0, 1.3, -11.5], shotgun: [0, 1.5, -26.5], rifle: [0, 0.75, -22.5], sniper: [0, 0.65, -34.5] };
const AIM_HEIGHT = { pistol: 0.084, shotgun: 0.072, rifle: 0.097, sniper: 0.1 };
const GUN_SCALE = 0.72;
const FLAT_IN_HAND = new Set(['torch', 'lantern', 'ladder', 'flower_red', 'flower_yellow', 'mushroom', 'bed', 'campfire']);
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

// Кубик с текстурами блока — для руки и выброшенных предметов.
function blockCube(blockId, size) {
  const info = BLOCKS[blockId];
  const names = info.tex;
  const h = info.shape === 'slab' ? info.height : 1;
  const faces = [
    { layer: names.side, shade: 0.74, v: [[1, 0, 1], [1, 0, 0], [1, h, 1], [1, h, 0]] },
    { layer: names.side, shade: 0.74, v: [[0, 0, 0], [0, 0, 1], [0, h, 0], [0, h, 1]] },
    { layer: names.top, shade: 1, v: [[0, h, 1], [1, h, 1], [0, h, 0], [1, h, 0]] },
    { layer: names.bottom, shade: 0.55, v: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]] },
    { layer: names.side, shade: 0.88, v: [[0, 0, 1], [1, 0, 1], [0, h, 1], [1, h, 1]] },
    { layer: names.side, shade: 0.88, v: [[1, 0, 0], [0, 0, 0], [1, h, 0], [0, h, 0]] },
  ];
  const pos = [];
  const uv = [];
  const light = [];
  const index = [];
  faces.forEach((face, f) => {
    const layer = textureIndex(face.layer);
    face.v.forEach(([x, y, z], k) => {
      pos.push((x - 0.5) * size, (y - 0.5) * size, (z - 0.5) * size);
      const top = f === 2 || f === 3;
      uv.push(k % 2, top ? (k < 2 ? 1 : 0) : 1 - y, layer);
      light.push(255, 0, face.shade * 255);
    });
    const a = f * 4;
    index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 3));
  geo.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(light), 3, true));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

function setCubeLight(geo, sky, glow) {
  const attr = geo.attributes.aLight;
  for (let i = 0; i < attr.count; i++) {
    attr.array[i * 3] = sky * 255;
    attr.array[i * 3 + 1] = glow * 255;
  }
  attr.needsUpdate = true;
}

function textSprite(text, { color = '#ffffff', bg = 'rgba(0,0,0,0.45)', size = 28, height = 0.3 } = {}) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const font = `bold ${size}px "Tiny5", monospace`;
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 16;
  canvas.height = size + 12;
  g.font = font;
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set((canvas.width / canvas.height) * height, height, 1);
  return sprite;
}

function barSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 8;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(0.8, 0.1, 1);
  sprite.userData.canvas = canvas;
  return sprite;
}

export class Renderer {
  constructor(canvas, settings) {
    THREE.ColorManagement.enabled = false;
    this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov || 75, 1, 0.05, 1000);
    this.camera.rotation.order = 'YXZ';
    this.viewScene = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
    this.texture = createTextureArray();
    this.uniforms = createUniforms();
    this.materials = chunkMaterials(this.texture, this.uniforms);
    this.sky = new Sky(this.scene, this.uniforms);
    this.chunkGroup = new THREE.Group();
    this.entityGroup = new THREE.Group();
    this.scene.add(this.chunkGroup, this.entityGroup);
    this.chunks = new Map();
    this.dirty = new Set();
    this.entityViews = new Map();
    this.itemViews = new Map();
    this.projectileViews = new Map();
    this.fuseViews = new Map();
    this.colors = BLOCKS.map((b) => (b.tex ? averageColor(b.tex.side) : [255, 255, 255]));
    this.colors[B.grass] = averageColor('grass_top');
    this.shake = 0;
    this.bobTime = 0;
    this.bobAmp = 0;
    this.eyeHeight = PLAYER.eye;
    this.fov = settings.fov || 75;
    this.time = 0;
    this.menuAngle = 0.6;
    this.sway = { x: 0, y: 0, yaw: 0, pitch: 0 };

    this.outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }),
    );
    this.outline.visible = false;
    this.scene.add(this.outline);

    this.crackMaterial = this.materials.solid.clone();
    this.crackMaterial.uniforms = { ...this.uniforms, map: { value: this.texture }, uOpacity: { value: 0.85 } };
    this.crackMaterial.defines = { OVERLAY: 1 };
    this.crackMaterial.transparent = true;
    this.crackMaterial.depthWrite = false;
    this.crackMaterial.polygonOffset = true;
    this.crackMaterial.polygonOffsetFactor = -2;
    this.crackMaterial.polygonOffsetUnits = -2;
    this.cracks = Array.from({ length: CRACK_STAGES }, (_, i) => this.crackCube(i));
    this.crack = new THREE.Mesh(this.cracks[0], this.crackMaterial);
    this.crack.visible = false;
    this.scene.add(this.crack);

    this.marker = textSprite('◆', { color: '#ffd23c', bg: null, size: 48, height: 0.05 });
    this.marker.material.depthTest = false;
    this.marker.material.sizeAttenuation = false;
    this.marker.scale.set(0.035, 0.045, 1);
    this.marker.renderOrder = 20;
    this.marker.visible = false;
    this.scene.add(this.marker);

    this.viewMaterial = modelMaterial(this.uniforms, { fog: false });
    this.viewRoot = new THREE.Group();
    this.viewScene.add(this.viewRoot);
    this.viewModel = null;
    this.viewKey = null;
    this.equip = 1;
  }

  crackCube(stage) {
    const geo = blockCube(B.stone, 1.002);
    const uv = geo.attributes.aUv;
    for (let i = 0; i < uv.count; i++) uv.setZ(i, textureIndex(`crack_${stage}`));
    setCubeLight(geo, 1, 1);
    return geo;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, this.settings.quality === 'high' ? 2 : 1);
    this.renderer.setPixelRatio(this.settings.quality === 'low' ? ratio * 0.75 : ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewCamera.aspect = w / h;
    this.viewCamera.updateProjectionMatrix();
  }

  get viewDistance() {
    return this.settings.viewDistance || 8;
  }

  // ——— Мир ———
  setGame(game) {
    this.unsubscribe?.forEach((off) => off());
    this.game = game;
    this.world = game.world;
    for (const chunk of this.chunks.values()) this.disposeChunk(chunk);
    this.chunks.clear();
    this.dirty.clear();
    for (const view of this.entityViews.values()) this.removeEntityView(view);
    this.entityViews.clear();
    for (const map of [this.itemViews, this.projectileViews, this.fuseViews]) {
      for (const view of map.values()) this.scene.remove(view.mesh);
      map.clear();
    }
    this.effects?.clear();
    this.effects ||= new Effects(this.scene, game.world);
    this.effects.world = game.world;
    this.cw = Math.ceil(this.world.w / CHUNK);
    this.cd = Math.ceil(this.world.d / CHUNK);
    this.unsubscribe = this.listen(game);
    this.viewKey = null;
  }

  listen(game) {
    const fx = () => this.effects;
    const color = (id) => this.colors[id] || [128, 128, 128];
    const lightAt = (x, y, z) => this.lightAt(x, y, z);
    return [
      game.on('chunks', ({ keys }) => keys.forEach((k) => this.dirty.add(k))),
      game.on('shot', ({ by, weapon, origin, ends }) => {
        if (by === 'player') {
          const muzzle = this.muzzleWorld(weapon);
          for (let i = 0; i < ends.length; i += weapon === 'shotgun' ? 2 : 1) fx().tracer(muzzle, ends[i]);
          this.viewFlash(weapon);
          const [sky, glow] = lightAt(origin.x, origin.y, origin.z);
          fx().smoke(muzzle.x, muzzle.y, muzzle.z, 1, { size: 0.05, life: 0.5, shade: 0.3 + 0.5 * Math.max(sky, glow), rise: 0.2 });
        } else {
          fx().flash(origin.x, origin.y, origin.z, 0.7);
          for (const end of ends.slice(0, 4)) fx().tracer(origin, end, 0xffc070);
        }
      }),
      game.on('impact', ({ x, y, z, kind, block, nx = 0, ny = 0, nz = 0 }) => {
        if (kind === 'flesh') {
          fx().burst(x, y, z, [170, 20, 20], 7, { speed: 1.6, size: 0.07, life: 0.45, up: 1.5 });
        } else {
          const [sky, glow] = lightAt(x + nx * 0.5, y + ny * 0.5, z + nz * 0.5);
          fx().burst(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05, color(block), 5, { speed: 1.4, size: 0.06, life: 0.5, light: 0.3 + 0.7 * Math.max(sky, glow) });
          fx().flash(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05, 0.16, 0.04);
        }
      }),
      game.on('break', ({ x, y, z, id }) => {
        const [sky, glow] = lightAt(x + 0.5, y + 1.5, z + 0.5);
        fx().burst(x + 0.5, y + 0.5, z + 0.5, color(id), 22, { speed: 2, size: 0.13, life: 0.8, spread: 0.8, light: 0.35 + 0.65 * Math.max(sky, glow) });
      }),
      game.on('dig', ({ x, y, z, id, nx, ny, nz }) => {
        const [sky, glow] = lightAt(x + 0.5 + nx, y + 0.5 + ny, z + 0.5 + nz);
        fx().burst(x + 0.5 + nx * 0.55, y + 0.5 + ny * 0.55, z + 0.5 + nz * 0.55, color(id), 4, { speed: 1, size: 0.08, life: 0.5, spread: 0.6, light: 0.35 + 0.65 * Math.max(sky, glow) });
      }),
      game.on('explosion', ({ x, y, z, radius, destroyed }) => {
        fx().flash(x, y + 0.3, z, radius * 2.2, 0.18);
        fx().flash(x, y + 0.6, z, radius * 1.3, 0.28);
        fx().burst(x, y, z, [255, 150, 40], 40, { speed: 7, size: 0.16, life: 0.5, up: 7, spread: 1 });
        for (const [bx, by, bz, id] of destroyed.slice(0, 40)) {
          fx().burst(bx + 0.5, by + 0.5, bz + 0.5, color(id), 3, { speed: 5, size: 0.18, life: 1.1, up: 7 });
        }
        fx().smoke(x, y + 0.5, z, 26, { size: 0.6, life: 2, shade: 0.25, rise: 1.2 });
        const d = Math.hypot(x - this.camera.position.x, y - this.camera.position.y, z - this.camera.position.z);
        this.shake = Math.max(this.shake, Math.max(0, 1 - d / 30) * 0.09);
      }),
      game.on('laser', ({ from, t }) => {
        const p = game.player;
        fx().laser(from.id, { x: from.x, y: from.y + 1.5, z: from.z }, { x: p.x, y: p.y + 1.1, z: p.z }, t);
      }),
      game.on('playerHurt', ({ amount }) => { this.shake = Math.max(this.shake, Math.min(0.05, 0.012 + amount * 0.006)); }),
      game.on('cook', ({ x, y, z }) => fx().smoke(x + 0.5, y + 0.6, z + 0.5, 8, { size: 0.12, shade: 0.7 })),
      game.on('unlock', () => {
        for (const [x, y, z] of game.features.cage) if (Math.random() < 0.3) fx().burst(x + 0.5, y + 0.5, z + 0.5, [90, 93, 100], 2, { size: 0.1 });
      }),
    ];
  }

  buildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const data = meshChunk(this.world, cx, cz);
    let chunk = this.chunks.get(key);
    if (chunk) this.disposeChunk(chunk);
    chunk = { cx, cz, meshes: [] };
    const sphere = new THREE.Sphere(new THREE.Vector3(cx * CHUNK + 8, 32, cz * CHUNK + 8), 35);
    for (const [part, material, order] of [['solid', this.materials.solid, 0], ['water', this.materials.water, 1]]) {
      const g = data[part];
      if (!g) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
      geo.setAttribute('aUv', new THREE.BufferAttribute(g.uv, 3));
      geo.setAttribute('aLight', new THREE.BufferAttribute(g.light, 3, true));
      geo.setIndex(new THREE.BufferAttribute(g.index, 1));
      geo.boundingSphere = sphere;
      const mesh = new THREE.Mesh(geo, material);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = order;
      this.chunkGroup.add(mesh);
      chunk.meshes.push(mesh);
    }
    this.chunks.set(key, chunk);
  }

  disposeChunk(chunk) {
    for (const mesh of chunk.meshes) {
      this.chunkGroup.remove(mesh);
      mesh.geometry.dispose();
    }
  }

  // Строит недостающие чанки вокруг точки; budget — миллисекунды на кадр.
  updateChunks(x, z, budget = 8) {
    const R = this.viewDistance;
    if (this.offsetsRadius !== R) {
      this.offsets = [];
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= (R + 0.5) ** 2) this.offsets.push([dx, dz]);
      this.offsets.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));
      this.offsetsRadius = R;
    }
    const pcx = Math.floor(x / CHUNK);
    const pcz = Math.floor(z / CHUNK);
    for (const key of this.dirty) {
      const chunk = this.chunks.get(key);
      if (chunk) this.buildChunk(chunk.cx, chunk.cz);
    }
    this.dirty.clear();
    const start = performance.now();
    let missing = 0;
    for (const [dx, dz] of this.offsets) {
      const cx = pcx + dx;
      const cz = pcz + dz;
      if (cx < 0 || cz < 0 || cx >= this.cw || cz >= this.cd || this.chunks.has(`${cx},${cz}`)) continue;
      if (performance.now() - start > budget) { missing++; continue; }
      this.buildChunk(cx, cz);
    }
    for (const [key, chunk] of this.chunks) {
      if ((chunk.cx - pcx) ** 2 + (chunk.cz - pcz) ** 2 > (R + 2.5) ** 2) {
        this.disposeChunk(chunk);
        this.chunks.delete(key);
      }
    }
    return missing;
  }

  lightAt(x, y, z) {
    const w = this.world;
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (!w.inside(bx, by, bz)) return [1, 0];
    let i = w.index(bx, by, bz);
    // Внутри непрозрачного блока света нет — берём клетку выше.
    if (BLOCKS[w.data[i]].opaque && by + 1 < w.h) i += w.area;
    return [w.sky[i] / 15, w.glow[i] / 15];
  }

  // ——— Персонажи ———
  createEntityView(e) {
    const material = modelMaterial(this.uniforms);
    const model = createEntityModel(e.type, material);
    this.entityGroup.add(model.root);
    const view = { type: e.type, model, material, label: null, alert: null, alertText: '', bar: null, barHp: -1, alertTime: 0, state: null };
    if (e.kind === 'npc' && !e.surrendered) {
      view.label = textSprite(e.name, { height: 0.042 });
      view.label.material.sizeAttenuation = false;
      this.entityGroup.add(view.label);
    }
    return view;
  }

  removeEntityView(view) {
    this.entityGroup.remove(view.model.root);
    for (const mesh of Object.values(view.model.parts)) mesh.geometry.dispose();
    view.material.dispose();
    for (const sprite of [view.label, view.alert, view.bar]) {
      if (!sprite) continue;
      this.entityGroup.remove(sprite);
      sprite.material.map.dispose();
      sprite.material.dispose();
    }
  }

  updateEntities(game, dt) {
    const seen = new Set();
    const cam = this.camera.position;
    const maxDist = this.viewDistance * CHUNK;
    for (const e of game.entities) {
      seen.add(e.id);
      let view = this.entityViews.get(e.id);
      if (!view || view.type !== e.type) {
        if (view) this.removeEntityView(view);
        view = this.createEntityView(e);
        this.entityViews.set(e.id, view);
      }
      const dist = Math.hypot(e.x - cam.x, e.z - cam.z);
      const visible = dist < maxDist;
      view.model.root.visible = visible;
      if (view.label) view.label.visible = visible && dist < 30;
      if (view.alert) view.alert.visible = false;
      if (view.bar) view.bar.visible = false;
      if (!visible) continue;
      this.animate(e, view, dt, dist);
    }
    for (const [id, view] of this.entityViews) {
      if (!seen.has(id)) {
        this.removeEntityView(view);
        this.entityViews.delete(id);
      }
    }
  }

  animate(e, view, dt, dist) {
    const { model, material } = view;
    const { parts, root, inner } = model;
    root.position.set(e.x, e.y, e.z);
    root.rotation.y = e.yaw;
    const amp = Math.min(1, e.moveSpeed / 3);
    const s = Math.sin(e.walk * 1.3);
    if (model.human) {
      const aim = e.aimTime || 0;
      parts.legL.rotation.x = s * 0.75 * amp;
      parts.legR.rotation.x = -s * 0.75 * amp;
      let left = -s * 0.6 * amp;
      let right = s * 0.6 * amp;
      let inward = 0;
      if (e.surrendered) {
        left = right = Math.PI * 0.93;
      } else if (model.armed) {
        const angle = Math.PI / 2 + (e.pitch || 0);
        right = lerp(right, angle, aim) + e.recoil * 0.25;
        left = lerp(left, angle * 0.95, aim);
        inward = 0.45 * aim;
      } else if (e.kind === 'npc') {
        const breathe = Math.sin(this.time * 1.6 + e.id) * 0.04;
        left = breathe;
        right = -breathe;
      }
      parts.armL.rotation.set(left, 0, inward);
      parts.armR.rotation.set(right, 0, 0);
      parts.head.rotation.x = (e.pitch || 0) * 0.6;
    } else if (e.type === 'chicken') {
      parts.leg0.rotation.x = s * 0.8 * amp;
      parts.leg1.rotation.x = -s * 0.8 * amp;
      const flap = e.moveSpeed > 2 || !e.onGround ? Math.abs(Math.sin(this.time * 22)) * 1.2 : 0;
      parts.wingL.rotation.z = -flap;
      parts.wingR.rotation.z = flap;
      parts.head.position.z = (-3 + Math.sin(e.walk * 2.6) * amp * 0.8) / 16;
    } else {
      parts.leg0.rotation.x = s * 0.7 * amp;
      parts.leg3.rotation.x = s * 0.7 * amp;
      parts.leg1.rotation.x = -s * 0.7 * amp;
      parts.leg2.rotation.x = -s * 0.7 * amp;
      if (parts.tail) parts.tail.rotation.y = Math.sin(this.time * (e.type === 'wolf' ? 6 : 3) + e.id) * 0.25;
      parts.head.rotation.x = e.type === 'wolf' ? e.recoil * 0.4 : Math.sin(this.time * 0.7 + e.id) * 0.08;
    }
    // Падение после смерти.
    const fall = e.dead ? Math.min(1, e.deadTime * 3.5) : 0;
    inner.rotation.z = fall * (Math.PI / 2);
    inner.position.y = fall * 0.25;

    const [sky, glow] = this.lightAt(e.x, e.y + 1, e.z);
    material.uniforms.uSky.value = sky;
    material.uniforms.uGlow.value = glow;
    material.uniforms.uFlash.value = e.hurtTime > 0 ? 0.55 : 0;

    const top = e.y + headTop(e.type) + 0.18;
    if (view.label) view.label.position.set(e.x, top + 0.2, e.z);
    if (e.kind === 'bandit' && !e.dead) {
      let text = '';
      if (e.ai.state === 'combat') {
        if (view.state !== 'combat') view.alertTime = 1.6;
        if (view.alertTime > 0) { text = '!'; view.alertTime -= dt; }
      } else if (e.ai.seen > 0.15 || e.ai.state === 'investigate') text = '?';
      view.state = e.ai.state;
      if (text && dist < 40) {
        if (view.alertText !== text) {
          if (view.alert) { this.entityGroup.remove(view.alert); view.alert.material.map.dispose(); view.alert.material.dispose(); }
          view.alert = textSprite(text, { color: text === '!' ? '#ff4a3a' : '#ffd23c', bg: null, size: 44, height: 0.075 });
          view.alert.material.sizeAttenuation = false;
          view.alertText = text;
          this.entityGroup.add(view.alert);
        }
        view.alert.visible = true;
        view.alert.position.set(e.x, top + 0.35, e.z);
      }
      if (e.hp < e.maxHp && !e.def.boss && dist < 28) {
        if (!view.bar) { view.bar = barSprite(); this.entityGroup.add(view.bar); }
        if (view.barHp !== e.hp) {
          const g = view.bar.userData.canvas.getContext('2d');
          g.fillStyle = 'rgba(0,0,0,0.6)';
          g.fillRect(0, 0, 64, 8);
          g.fillStyle = '#e2483b';
          g.fillRect(1, 1, Math.max(0, (e.hp / e.maxHp) * 62), 6);
          view.bar.material.map.needsUpdate = true;
          view.barHp = e.hp;
        }
        view.bar.visible = true;
        view.bar.position.set(e.x, top + 0.05, e.z);
      }
    }
  }

  // ——— Предметы, гранаты, фитили ———
  createItemView(key) {
    const info = ITEMS[key];
    let mesh;
    let cube = false;
    if (info?.type === 'block' && !FLAT_IN_HAND.has(key)) {
      mesh = new THREE.Mesh(blockCube(info.block, 0.28), this.materials.solid);
      cube = true;
    } else {
      mesh = extrudedIcon(flatIcon(key) || flatIcon('coin'), modelMaterial(this.uniforms), key === 'coin' ? 0.3 : 0.42);
    }
    this.scene.add(mesh);
    return { mesh, cube, light: -1 };
  }

  updateItems(game) {
    const seen = new Set();
    for (const item of game.items) {
      seen.add(item.id);
      let view = this.itemViews.get(item.id);
      if (!view) {
        view = this.createItemView(item.key);
        this.itemViews.set(item.id, view);
      }
      view.mesh.position.set(item.x, item.y + 0.22 + Math.sin(this.time * 2.4 + item.id) * 0.06, item.z);
      view.mesh.rotation.y = this.time * 1.5 + item.id;
      const [sky, glow] = this.lightAt(item.x, item.y + 0.4, item.z);
      if (view.cube) {
        const code = Math.round(sky * 15) * 16 + Math.round(glow * 15);
        if (code !== view.light) { setCubeLight(view.mesh.geometry, sky, glow); view.light = code; }
      } else {
        view.mesh.material.uniforms.uSky.value = Math.max(sky, 0.25);
        view.mesh.material.uniforms.uGlow.value = glow;
      }
    }
    for (const [id, view] of this.itemViews) {
      if (seen.has(id)) continue;
      this.scene.remove(view.mesh);
      view.mesh.geometry.dispose();
      if (!view.cube) view.mesh.material.dispose();
      this.itemViews.delete(id);
    }
  }

  updateProjectiles(game, dt) {
    const seen = new Set();
    for (const g of game.projectiles) {
      seen.add(g.id);
      let view = this.projectileViews.get(g.id);
      if (!view) {
        const mesh = new THREE.Mesh(boxesGeometry([[-2, -2, -2, 4, 4, 4, '#3f5a2a'], [-2.3, -0.4, -2.3, 4.6, 0.8, 4.6, '#2a3d1c'], [-0.8, 2, -0.8, 1.6, 1, 1.6, '#c9ccd2']], 1 / 26), modelMaterial(this.uniforms));
        this.scene.add(mesh);
        view = { mesh };
        this.projectileViews.set(g.id, view);
      }
      view.mesh.position.set(g.x, g.y + 0.08, g.z);
      view.mesh.rotation.set(g.spin, g.spin * 0.6, 0);
      const [sky, glow] = this.lightAt(g.x, g.y + 0.3, g.z);
      view.mesh.material.uniforms.uSky.value = Math.max(sky, 0.3);
      view.mesh.material.uniforms.uGlow.value = glow;
    }
    for (const [id, view] of this.projectileViews) {
      if (seen.has(id)) continue;
      this.scene.remove(view.mesh);
      this.projectileViews.delete(id);
    }
    const lit = new Set();
    for (const f of game.fuses) {
      const key = `${f.x},${f.y},${f.z}`;
      lit.add(key);
      let view = this.fuseViews.get(key);
      if (!view) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
        mesh.position.set(f.x + 0.5, f.y + 0.5, f.z + 0.5);
        this.scene.add(mesh);
        view = { mesh };
        this.fuseViews.set(key, view);
      }
      view.mesh.material.opacity = Math.sin(f.t * 18) > 0 ? 0.55 : 0;
      if (dt > 0 && Math.random() < 0.3) this.effects.smoke(f.x + 0.5, f.y + 1, f.z + 0.5, 1, { size: 0.08, shade: 0.6, life: 0.8 });
    }
    for (const [key, view] of this.fuseViews) {
      if (lit.has(key)) continue;
      this.scene.remove(view.mesh);
      view.mesh.geometry.dispose();
      view.mesh.material.dispose();
      this.fuseViews.delete(key);
    }
  }

  ambientFx(game) {
    for (const [x, y, z] of game.features.campfires) {
      if (game.world.get(x, y, z) !== B.campfire) continue;
      if (Math.hypot(x - this.camera.position.x, z - this.camera.position.z) > 48) continue;
      if (Math.random() < 0.25) {
        this.effects.add({ x: x + 0.35 + Math.random() * 0.3, y: y + 0.4, z: z + 0.35 + Math.random() * 0.3, vy: 0.6 + Math.random() * 0.7, size: 0.09, life: 0.55, r: 1, g: 0.45 + Math.random() * 0.4, b: 0.1, gravity: -0.4, collide: false });
      }
      if (Math.random() < 0.05) this.effects.smoke(x + 0.5, y + 0.9, z + 0.5, 1, { size: 0.16, shade: 0.4, life: 2.6, rise: 0.7 });
    }
  }

  // ——— Камера ———
  updateCamera(game, dt) {
    const p = game.player;
    const eye = p.sneaking ? PLAYER.sneakEye : PLAYER.eye;
    this.eyeHeight = approach(this.eyeHeight, eye, 14, dt);
    const speed = Math.hypot(p.vx, p.vz);
    const bobTarget = p.onGround && this.settings.bobbing !== false ? Math.min(1, speed / 5) : 0;
    this.bobAmp = approach(this.bobAmp, bobTarget, 8, dt);
    this.bobTime += speed * dt * 1.75;
    const bx = Math.sin(this.bobTime) * 0.04 * this.bobAmp * (1 - p.aim);
    const by = Math.abs(Math.cos(this.bobTime)) * 0.06 * this.bobAmp * (1 - p.aim);
    const cam = this.camera;
    cam.position.set(p.x + Math.cos(p.yaw) * bx, p.y + this.eyeHeight + by - 0.03 * this.bobAmp, p.z - Math.sin(p.yaw) * bx);
    this.shake = approach(this.shake, 0, 7, dt);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    let roll = Math.sin(this.bobTime) * 0.004 * this.bobAmp;
    if (p.dead) {
      roll = 0.6;
      cam.position.y = p.y + 0.35;
    }
    cam.rotation.set(p.pitch + sy, p.yaw + sx, roll);
    const item = heldItem(p);
    const zoom = item?.zoom ? 1 + (item.zoom - 1) * p.aim : 1;
    const base = this.settings.fov || 75;
    this.fov = approach(this.fov, (base * (p.sprinting ? 1.07 : 1)) / zoom, 14, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  // ——— Оружие в руках ———
  setViewModel(key) {
    if (this.viewModel) {
      this.viewRoot.remove(this.viewModel);
      this.viewModel.traverse((o) => o.geometry?.dispose());
    }
    const info = ITEMS[key];
    const group = new THREE.Group();
    this.viewKind = 'hand';
    let mesh = createViewModel(key, this.viewMaterial);
    if (mesh) {
      this.viewKind = key === 'hand' ? 'hand' : info?.type === 'gun' ? 'gun' : info?.type === 'throwable' ? 'throwable' : 'tool';
      if (this.viewKind === 'gun') group.scale.setScalar(GUN_SCALE);
      group.add(mesh);
    } else if (info?.type === 'block' && !FLAT_IN_HAND.has(key)) {
      this.viewKind = 'block';
      mesh = new THREE.Mesh(blockCube(info.block, 0.12), this.materials.solid);
      mesh.rotation.y = Math.PI / 4;
      group.add(mesh);
      const hand = handMesh(this.viewMaterial);
      hand.position.set(0.03, -0.1, 0.08);
      hand.scale.setScalar(0.8);
      group.add(hand);
    } else if (info) {
      this.viewKind = 'icon';
      mesh = extrudedIcon(flatIcon(key) || flatIcon('coin'), this.viewMaterial, 0.2);
      mesh.rotation.y = -0.4;
      group.add(mesh);
      const hand = handMesh(this.viewMaterial);
      hand.position.set(0.05, -0.08, 0.09);
      hand.scale.setScalar(0.8);
      group.add(hand);
    } else {
      group.add(handMesh(this.viewMaterial));
    }
    this.viewModel = group;
    this.viewRoot.add(group);
    this.viewKey = key;
    this.equip = 0;
  }

  // Точка дула в локальных координатах модели (масштаб группы применяется сам).
  muzzleLocal(weapon) {
    const m = MUZZLE[weapon] || MUZZLE.pistol;
    return new THREE.Vector3(m[0] / 40, m[1] / 40, m[2] / 40);
  }

  muzzleWorld(weapon) {
    const p = this.game.player;
    const dir = lookVector(p.yaw, p.pitch);
    const right = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
    const side = 0.18 * (1 - p.aim);
    const cam = this.camera.position;
    const reach = weapon === 'sniper' ? 1.1 : weapon === 'pistol' ? 0.6 : 0.9;
    return {
      x: cam.x + dir.x * reach + right.x * side,
      y: cam.y + dir.y * reach - 0.12 * (1 - p.aim * 0.6),
      z: cam.z + dir.z * reach + right.z * side,
    };
  }

  viewFlash(weapon) {
    if (!this.viewModel || this.viewKind !== 'gun') return;
    const local = this.muzzleLocal(weapon);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.effects.flashTexture, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    sprite.position.copy(local);
    const size = weapon === 'shotgun' ? 0.3 : weapon === 'pistol' ? 0.16 : 0.22;
    sprite.scale.set(size, size, 1);
    sprite.material.rotation = Math.random() * 3;
    this.viewModel.add(sprite);
    setTimeout(() => {
      this.viewModel?.remove(sprite);
      sprite.material.dispose();
    }, 45);
  }

  updateViewModel(game, dt) {
    const p = game.player;
    const slot = p.inventory.slots[p.selected];
    let key = slot ? slot.id : 'hand';
    if (p.meleeSwing > 0) key = p.inventory.has('machete') ? 'machete' : p.inventory.has('knife') ? 'knife' : 'hand';
    if (key !== this.viewKey) this.setViewModel(key);
    this.equip = Math.min(1, this.equip + dt * 5.5);

    const dyaw = Math.atan2(Math.sin(p.yaw - this.sway.yaw), Math.cos(p.yaw - this.sway.yaw));
    const dpitch = p.pitch - this.sway.pitch;
    this.sway.yaw = p.yaw;
    this.sway.pitch = p.pitch;
    this.sway.x = approach(this.sway.x, Math.max(-0.05, Math.min(0.05, dyaw * 0.8)), 9, dt);
    this.sway.y = approach(this.sway.y, Math.max(-0.05, Math.min(0.05, -dpitch * 0.8)), 9, dt);

    const item = ITEMS[key];
    const aim = p.aim;
    const root = this.viewRoot;
    const pos = root.position;
    const rot = root.rotation;
    rot.set(0, 0, 0);
    switch (this.viewKind) {
      case 'gun':
        pos.set(lerp(0.2, 0, aim), lerp(-0.2, -(AIM_HEIGHT[key] || 0.09) * GUN_SCALE, aim), lerp(-0.42, -0.4, aim));
        rot.y = lerp(0.04, 0, aim);
        break;
      case 'tool':
        pos.set(0.34, -0.23, -0.5);
        rot.set(-0.45, -0.35, 0.05);
        break;
      case 'throwable':
        pos.set(0.24, -0.2, -0.42);
        break;
      case 'block':
        pos.set(0.29, -0.22, -0.5);
        break;
      case 'icon':
        pos.set(0.24, -0.16, -0.44);
        break;
      default:
        pos.set(0.34, -0.32, -0.52);
        rot.set(0.35, 0.35, 0);
    }
    const swing = p.meleeSwing > 0 ? 1 - p.meleeSwing / 0.35 : p.swing > 0 ? 1 - p.swing : 0;
    if (swing > 0 && this.viewKind !== 'gun') {
      const k = Math.sin(swing * Math.PI);
      // Голая рука бьёт вперёд и вверх, чтобы не уходить за панель.
      const hand = this.viewKind === 'hand';
      rot.x -= k * (this.viewKind === 'tool' ? 0.95 : hand ? 0.25 : 0.6);
      rot.z += k * 0.3;
      pos.x -= k * 0.1;
      pos.y += hand ? k * 0.07 : 0;
      pos.z -= k * 0.08;
    }
    if (this.viewKind === 'gun') {
      const kick = p.recoilKick;
      pos.z += kick * 0.05 * (1 - aim * 0.4);
      rot.x += kick * (item?.key === 'shotgun' || item?.key === 'sniper' ? 0.22 : 0.09);
      if (p.reloading > 0) {
        const t = Math.sin((1 - p.reloading / p.reloadTotal) * Math.PI);
        pos.y -= t * 0.12;
        rot.x -= t * 0.5;
        rot.z += t * 0.35;
      }
    }
    if (p.using) {
      const t = Math.min(1, p.using.t * 4);
      pos.x = lerp(pos.x, 0.04, t);
      pos.y = lerp(pos.y, -0.14, t) + Math.sin(this.time * 22) * 0.012;
      pos.z = lerp(pos.z, -0.3, t);
    }
    pos.x += Math.sin(this.bobTime) * 0.012 * this.bobAmp * (1 - aim * 0.85) + this.sway.x * (1 - aim * 0.7);
    pos.y += -Math.abs(Math.cos(this.bobTime)) * 0.012 * this.bobAmp * (1 - aim * 0.85) + this.sway.y * (1 - aim * 0.7);
    pos.y -= (1 - this.equip) * 0.3;

    const [sky, glow] = this.lightAt(p.x, p.y + 1.4, p.z);
    this.viewMaterial.uniforms.uSky.value = Math.max(sky, 0.18);
    this.viewMaterial.uniforms.uGlow.value = Math.max(glow, p.recoilKick > 0.6 ? 0.8 : 0);
    if (this.viewKind === 'block') {
      const code = Math.round(sky * 15) * 16 + Math.round(glow * 15);
      if (code !== this.viewLight) {
        setCubeLight(this.viewModel.children[0].geometry, Math.max(sky, 0.18), glow);
        this.viewLight = code;
      }
    } else {
      this.viewLight = -1;
    }
  }

  // ——— Выделение блока и метка цели ———
  updateOverlays(game, objective) {
    const p = game.player;
    const t = !p.dead && !p.targetEntity ? p.target : null;
    const gun = heldItem(p)?.type === 'gun';
    this.outline.visible = !!t && !gun;
    if (t && !gun) {
      const info = BLOCKS[t.id];
      const h = info.shape === 'slab' ? info.height : info.shape === 'cross' ? 0.8 : info.shape === 'torch' ? 0.65 : 1;
      const w = info.shape === 'cross' ? 0.7 : info.shape === 'torch' ? 0.35 : 1;
      this.outline.scale.set(w, h, w);
      this.outline.position.set(t.x + 0.5, t.y + h / 2, t.z + 0.5);
    }
    const m = p.mining;
    this.crack.visible = !!m;
    if (m) {
      const stage = Math.min(CRACK_STAGES - 1, Math.floor(m.progress * CRACK_STAGES));
      this.crack.geometry = this.cracks[stage];
      this.crack.position.set(m.x + 0.5, m.y + 0.5, m.z + 0.5);
    }
    const target = objective?.target;
    const show = !!target && Math.hypot(target.x - p.x, target.z - p.z) > 4;
    this.marker.visible = show;
    if (show) this.marker.position.set(target.x, target.y + 2.6 + Math.sin(this.time * 3) * 0.15, target.z);
  }

  updateAtmosphere(game, dt) {
    const underwater = game.world.isWater(Math.floor(this.camera.position.x), Math.floor(this.camera.position.y), Math.floor(this.camera.position.z));
    const day = this.sky.update(game.clockHour(), this.camera, this.time, underwater);
    const R = this.viewDistance * CHUNK;
    const u = this.uniforms;
    if (underwater) {
      u.uFogColor.value.setRGB(0.05 + 0.08 * day, 0.14 + 0.2 * day, 0.3 + 0.25 * day);
      u.uFogNear.value = 0;
      u.uFogFar.value = 22;
    } else {
      u.uFogNear.value = R * 0.55;
      u.uFogFar.value = R * 0.98;
    }
    this.underwater = underwater;
    u.uTime.value = this.time;
    u.uBrightness.value = (this.settings.brightness || 0) * 0.12;
  }

  // Облёт острова на фоне главного меню.
  updateMenu(game, dt) {
    this.time += dt;
    this.menuAngle += dt * 0.035;
    const cx = 160;
    const cz = 262;
    const r = 62;
    this.camera.position.set(cx + Math.cos(this.menuAngle) * r, 47, cz + Math.sin(this.menuAngle) * r);
    this.camera.lookAt(cx, 24, cz);
    if (this.camera.fov !== 70) {
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
    }
    this.updateAtmosphere(game, dt);
    this.updateChunks(cx, cz, 14);
    this.updateEntities(game, dt);
    this.updateItems(game);
    this.ambientFx(game);
    this.effects.update(dt);
    this.viewRoot.visible = false;
    this.outline.visible = false;
    this.crack.visible = false;
    this.marker.visible = false;
  }

  update(game, dt, objective) {
    this.time += dt;
    this.updateCamera(game, dt);
    this.updateAtmosphere(game, dt);
    this.updateChunks(game.player.x, game.player.z, 7);
    this.updateEntities(game, dt);
    this.updateItems(game);
    this.updateProjectiles(game, dt);
    if (dt > 0) this.ambientFx(game);
    this.effects.update(dt);
    this.updateViewModel(game, dt);
    this.updateOverlays(game, objective);
    const scoped = heldItem(game.player)?.key === 'sniper' && game.player.aim > 0.85;
    this.viewRoot.visible = !game.player.dead && !scoped;
  }

  render() {
    const r = this.renderer;
    r.setClearColor(this.uniforms.uFogColor.value, 1);
    r.clear();
    r.render(this.scene, this.camera);
    if (this.viewRoot.visible) {
      r.clearDepth();
      r.render(this.viewScene, this.viewCamera);
    }
  }

  // Точка мира → экранные координаты (для подсказок над головой).
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }
}
