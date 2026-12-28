import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { parts, lights, keyObjects, scene, tagIndex, partAABB, type PartRec, type RNode, type KeyObject } from './sceneData';
import { buildTextures, materialKind, glowTexture, ladderTexture, waterTexture, type TexKind } from './textures';
import { drawGui, hasGuiContent } from './guiCanvas';

export const LAYERS: { id: string; label: string; on: boolean }[] = [
  { id: 'Map_Lobby', label: 'Map_Lobby', on: true },
  { id: 'Map_Surface', label: 'Map_Surface', on: true },
  { id: 'Map_Tunnels', label: 'Map_Tunnels', on: true },
  { id: 'Map_Underwater', label: 'Map_Underwater', on: true },
  { id: 'Water', label: 'Terrain Water', on: true },
  { id: 'Map_Extraction', label: 'Map_Extraction', on: true },
  { id: 'Traps', label: 'Traps', on: true },
  { id: 'ScareTriggers', label: 'ScareTriggers', on: true },
  { id: 'Waypoints', label: 'Waypoints', on: true },
  { id: 'EnemyPreview', label: 'Враги на спавнах', on: true },
  { id: 'Showcase', label: 'Витрина ассетов', on: true },
  { id: 'Zones', label: 'Невидимые зоны', on: false },
];

const TILE = 8;
const CAT_COLOR: Record<KeyObject['cat'], string> = { quest: '#e8b24a', room: '#d8d2a8', trap: '#e2553c', scare: '#b58cf0', exit: '#7fd67a', enemy: '#ff7a5c', tool: '#8fd0e0', info: '#b9c2a0' };

// ---------------------------------------------------------------- unit geometries
function triGeo(tris: number[][][]) {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const t of tris) for (const v of t) { pos.push(v[0], v[1], v[2]); uv.push(v[0] + v[2] + 1, v[1] + 0.5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
const A = [-0.5, -0.5, -0.5], B = [0.5, -0.5, -0.5], C = [0.5, -0.5, 0.5], D = [-0.5, -0.5, 0.5], E = [-0.5, 0.5, 0.5], F = [0.5, 0.5, 0.5], T = [0.5, 0.5, -0.5];
const PROTO = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  sphere: new THREE.SphereGeometry(0.5, 12, 8).toNonIndexed(),
  cylX: new THREE.CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2).toNonIndexed(),
  cylY: new THREE.CylinderGeometry(0.5, 0.5, 1, 12).toNonIndexed(),
  wedge: triGeo([[A, B, C], [A, C, D], [D, C, F], [D, F, E], [A, E, F], [A, F, B], [A, D, E], [B, F, C]]),
  corner: triGeo([[A, B, C], [A, C, D], [B, T, C], [A, T, B], [A, D, T], [D, C, T]]),
};

function protoFor(p: PartRec): [THREE.BufferGeometry, number[]] {
  const [sx, sy, sz] = p.size;
  if (p.mesh === 'Sphere') return [PROTO.sphere, p.size];
  if (p.mesh === 'Head') return [PROTO.cylY, [sy * 1.25, sy * 1.25, sz * 1.25]];
  switch (p.shape) {
    case 'Ball': { const d = Math.min(sx, sy, sz); return [PROTO.sphere, [d, d, d]]; }
    case 'Cylinder': { const d = Math.min(sy, sz); return [PROTO.cylX, [sx, d, d]]; }
    case 'Wedge': return [PROTO.wedge, p.size];
    case 'CornerWedge': return [PROTO.corner, p.size];
    default: return [PROTO.box, p.size];
  }
}
function matrixOf(pos: number[], r: number[], s: number[], out = new THREE.Matrix4()) {
  return out.set(r[0] * s[0], r[1] * s[1], r[2] * s[2], pos[0], r[3] * s[0], r[4] * s[1], r[5] * s[2], pos[1], r[6] * s[0], r[7] * s[1], r[8] * s[2], pos[2], 0, 0, 0, 1);
}
const tmpColor = new THREE.Color();
function bakedGeometry(p: PartRec, offset?: THREE.Vector3) {
  const [proto, s] = protoFor(p);
  const g = proto.clone();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  if (proto === PROTO.box) {
    const dims = [[s[2], s[1]], [s[2], s[1]], [s[0], s[2]], [s[0], s[2]], [s[0], s[1]], [s[0], s[1]]];
    for (let i = 0; i < uv.count; i++) { const d = dims[Math.floor(i / 6)]; uv.setXY(i, (uv.getX(i) * d[0]) / TILE, (uv.getY(i) * d[1]) / TILE); }
  } else {
    const k = Math.max(s[0], s[1], s[2]) / TILE;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k * 2, uv.getY(i) * k);
  }
  const m = matrixOf(p.pos, p.rot, s);
  if (offset) m.premultiply(new THREE.Matrix4().makeTranslation(-offset.x, -offset.y, -offset.z));
  g.applyMatrix4(m);
  tmpColor.setRGB(p.color[0] / 255, p.color[1] / 255, p.color[2] / 255, THREE.SRGBColorSpace);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = tmpColor.r; col[i * 3 + 1] = tmpColor.g; col[i * 3 + 2] = tmpColor.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export interface ViewerCallbacks { onSelect: (node: RNode | null) => void; onHover: (label: string | null) => void }

export class Viewer {
  renderer: THREE.WebGLRenderer;
  scene3 = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(48, 1, 1, 3000);
  controls: OrbitControls;
  groups: Record<string, THREE.Group> = {};
  private cutHidden: THREE.Object3D[] = [];
  private groundMats: THREE.Material[] = [];
  private tickers: ((t: number, dt: number) => void)[] = [];
  private labels: { el: HTMLDivElement; pos: THREE.Vector3; layer: string; far: number; w: number }[] = [];
  private proxies: THREE.Mesh[] = [];
  private mats = new Map<string, THREE.Material>();
  private tex = buildTextures();
  private hemi!: THREE.HemisphereLight;
  private moon!: THREE.DirectionalLight;
  private selBox = new THREE.Box3Helper(new THREE.Box3(), 0xffd24a);
  private raf = 0;
  private clock = new THREE.Clock();
  private fly: { t: number; fromP: THREE.Vector3; toP: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3 } | null = null;
  private idleAt = 0;
  private disposed = false;
  private guiRedraw: (() => void)[] = [];
  retro = true;
  showLabels = true;
  cutaway = true;
  autoRotate = true;

  constructor(private container: HTMLElement, private labelLayer: HTMLElement, private cb: ViewerCallbacks) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none' });
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxDistance = 900;
    this.controls.minDistance = 4;
    this.controls.autoRotateSpeed = 0.22;
    this.controls.addEventListener('start', () => { this.idleAt = performance.now() + 25000; this.fly = null; });

    for (const l of LAYERS) { const g = new THREE.Group(); g.name = l.id; g.visible = l.on; this.groups[l.id] = g; this.scene3.add(g); }
    this.selBox.visible = false;
    this.scene3.add(this.selBox);

    this.buildSky();
    this.buildParts();
    this.buildWater();
    this.buildLights();
    this.buildEnemyPreviews();
    this.buildKeyObjects();
    this.setLightMode('night');
    this.setCutaway(true);
    this.resetView(false);
    this.bindPointer();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.resize();
    document.fonts?.ready.then(() => { if (!this.disposed) this.guiRedraw.forEach((f) => f()); });
    const loop = () => { if (this.disposed) return; this.raf = requestAnimationFrame(loop); this.frame(); };
    loop();
    this.dispose = () => { this.disposed = true; cancelAnimationFrame(this.raf); ro.disconnect(); this.controls.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); this.labelLayer.innerHTML = ''; };
  }
  dispose: () => void;

  // ------------------------------------------------------------ materials
  private mat(kind: TexKind | 'neon', variant = '') {
    const key = kind + variant;
    let m = this.mats.get(key);
    if (!m) {
      m = kind === 'neon'
        ? new THREE.MeshBasicMaterial({ vertexColors: true })
        : new THREE.MeshLambertMaterial({ map: this.tex[kind], vertexColors: true });
      this.mats.set(key, m);
    }
    return m;
  }
  private soloMat(p: PartRec, opacity: number) {
    const kind = materialKind(p.material);
    const color = new THREE.Color().setRGB(p.color[0] / 255, p.color[1] / 255, p.color[2] / 255, THREE.SRGBColorSpace);
    const transparent = opacity < 1;
    if (kind === 'neon' || kind === 'force') return new THREE.MeshBasicMaterial({ color, transparent, opacity, depthWrite: !transparent });
    return new THREE.MeshLambertMaterial({ color, map: kind === 'glass' ? null : this.tex[kind as TexKind], transparent, opacity, depthWrite: !transparent });
  }
  private soloMesh(p: PartRec, material: THREE.Material, offset?: THREE.Vector3) {
    const [proto, s] = protoFor(p);
    const mesh = new THREE.Mesh(proto, material);
    matrixOf(p.pos, p.rot, s, mesh.matrix);
    if (offset) mesh.matrix.premultiply(new THREE.Matrix4().makeTranslation(-offset.x, -offset.y, -offset.z));
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  // ------------------------------------------------------------ sky & ambient
  private buildSky() {
    this.scene3.background = new THREE.Color(0x05080a);
    this.scene3.fog = new THREE.FogExp2(0x070c0d, 0.0016);
    this.hemi = new THREE.HemisphereLight(0xa9bcdc, 0x6a5c48, 2);
    this.moon = new THREE.DirectionalLight(0xbfd0ff, 1.4);
    this.moon.position.set(-220, 380, 160);
    this.scene3.add(this.hemi, this.moon);
    const n = 900;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(Math.random() * 0.96 + 0.02), r = 1900;
      pos.set([Math.cos(u) * Math.sin(v) * r, Math.cos(v) * r, Math.sin(u) * Math.sin(v) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8e6, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
    this.scene3.add(stars);
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xdfe8ff, fog: false, transparent: true, opacity: 0.9 }));
    moon.position.set(-700, 1100, 500);
    moon.scale.setScalar(260);
    this.scene3.add(moon);
    this.tickers.push((t) => { stars.rotation.y = t * 0.004; });

    // fireflies over the jungle clearing
    const fn = 70;
    const fpos = new Float32Array(fn * 3);
    const seed = Array.from({ length: fn }, () => [10 + (Math.random() - 0.5) * 110, 2 + Math.random() * 9, (Math.random() - 0.5) * 110, Math.random() * 6.28]);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    const flies = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xc8ff7a, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.groups.Map_Surface.add(flies);
    this.tickers.push((t) => {
      for (let i = 0; i < fn; i++) {
        const s = seed[i];
        fpos[i * 3] = s[0] + Math.sin(t * 0.3 + s[3]) * 3;
        fpos[i * 3 + 1] = s[1] + Math.sin(t * 0.5 + s[3] * 2) * 1.2;
        fpos[i * 3 + 2] = s[2] + Math.cos(t * 0.27 + s[3]) * 3;
      }
      fg.attributes.position.needsUpdate = true;
      (flies.material as THREE.PointsMaterial).opacity = 0.55 + Math.sin(t * 1.3) * 0.3;
    });
  }

  // ------------------------------------------------------------ parts
  private buildParts() {
    // rectangles of tunnel floors → foliage standing above them is hidden in cutaway mode
    const floorRects = parts.filter((p) => p.surface === 'Floor' && p.layer !== 'Map_Lobby').map((p) => partAABB(p));
    const overTunnel = (p: PartRec) => floorRects.some((r) => p.pos[0] > r.min[0] - 6 && p.pos[0] < r.max[0] + 6 && p.pos[2] > r.min[2] - 6 && p.pos[2] < r.max[2] + 6);
    const buckets = new Map<string, THREE.BufferGeometry[]>();
    const showcase = new Map<RNode, PartRec[]>();
    const ladder = ladderTexture();
    const heartParts: THREE.Mesh[] = [];

    for (const p of parts) {
      const isShow = p.layer === 'Assets' || p.layer === 'Enemies';
      const g = this.groups[isShow ? 'Showcase' : p.layer];
      if (!g) continue;
      if (isShow && p.top) { if (!showcase.has(p.top)) showcase.set(p.top, []); showcase.get(p.top)!.push(p); continue; }
      this.addGuiPlane(p, g);
      const own = p.node.t ?? [];
      if (p.transparency >= 0.98) { if (own.length) this.addZone(p, own); continue; }
      const kind = materialKind(p.material);
      if (own.includes('MainRotor') || own.includes('TailRotor')) {
        const pivot = new THREE.Group();
        pivot.position.set(p.pos[0], p.pos[1], p.pos[2]);
        pivot.add(this.soloMesh(p, this.soloMat(p, 1), new THREE.Vector3(...p.pos)));
        g.add(pivot);
        const main = own.includes('MainRotor');
        this.tickers.push((_t, dt) => { if (main) pivot.rotation.y += dt * 1.1; else pivot.rotateOnAxis(new THREE.Vector3(...[p.rot[0], p.rot[3], p.rot[6]]), dt * 2.2); });
        continue;
      }
      if (kind === 'force') {
        const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(`rgb(${p.color.join(',')})`), transparent: true, opacity: p.node.n === 'BlastZone' ? 0.05 : 0.16, depthWrite: false, side: THREE.DoubleSide });
        const m = this.soloMesh(p, fm);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(p.shape === 'Ball' ? new THREE.SphereGeometry(0.5, 8, 6) : PROTO.box), new THREE.LineBasicMaterial({ color: fm.color, transparent: true, opacity: p.node.n === 'BlastZone' ? 0.25 : 0.8 }));
        m.add(edges);
        g.add(m);
        const phase = p.pos[0] * 0.1;
        if (p.node.n !== 'BlastZone') this.tickers.push((t) => { fm.opacity = 0.12 + (Math.sin(t * 1.6 + phase) * 0.5 + 0.5) * 0.14; });
        continue;
      }
      if (p.shape === 'Truss') {
        const mat = new THREE.MeshLambertMaterial({ map: ladder.clone(), color: 0x9a7a54, alphaTest: 0.5, side: THREE.DoubleSide });
        mat.map!.repeat.set(1, p.size[1] / 2);
        mat.map!.needsUpdate = true;
        g.add(this.soloMesh(p, mat));
        continue;
      }
      if (p.transparency > 0.02 || kind === 'glass') {
        const mesh = this.soloMesh(p, this.soloMat(p, 1 - p.transparency));
        g.add(mesh);
        if (p.node.n.includes('LeafCover')) this.cutHidden.push(mesh);
        continue;
      }
      if (p.tags.includes('CursedHeart')) {
        const mesh = this.soloMesh(p, this.soloMat(p, 1));
        g.add(mesh);
        if (p.node.n === 'HeartCore') heartParts.push(mesh);
        continue;
      }
      let bucket = 'main';
      if (p.surface === 'Ceiling') bucket = 'ceil';
      else if (p.surface === 'Ground') bucket = 'ground';
      else if (p.tags.includes('Foliage') && overTunnel(p)) bucket = 'over';
      const key = `${p.layer}|${bucket}|${kind}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(bakedGeometry(p));
    }

    for (const [key, geos] of buckets) {
      const [layer, bucket, kind] = key.split('|');
      const merged = mergeGeometries(geos, false);
      geos.forEach((x) => x.dispose());
      let material = this.mat(kind as TexKind | 'neon');
      if (bucket === 'ground') { material = material.clone(); this.groundMats.push(material); }
      const mesh = new THREE.Mesh(merged, material);
      mesh.matrixAutoUpdate = false;
      if (bucket === 'ground') mesh.renderOrder = 2;
      this.groups[layer].add(mesh);
      if (bucket === 'ceil' || bucket === 'over') this.cutHidden.push(mesh);
    }

    // CursedHeart: slow pulse
    for (const h of heartParts) {
      const base = h.matrix.clone();
      this.tickers.push((t) => { const s = 1 + Math.pow(Math.max(0, Math.sin(t * 2.6)), 6) * 0.22; h.matrix.copy(base).multiply(new THREE.Matrix4().makeScale(s, s, s)); });
    }

    // showcase: every template gets its own slowly turning group + pedestal
    const sg = this.groups.Showcase;
    const pedestalMat = new THREE.MeshLambertMaterial({ color: 0x6a6e52, map: this.tex.metal });
    let minX = Infinity, maxX = -Infinity, zRow = 0;
    for (const [top, list] of showcase) {
      const box = new THREE.Box3();
      for (const p of list) { const b = partAABB(p); box.expandByPoint(new THREE.Vector3(...b.min)); box.expandByPoint(new THREE.Vector3(...b.max)); }
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const grp = new THREE.Group();
      grp.position.copy(center);
      for (const p of list) {
        if (p.transparency < 0.98) grp.add(this.soloMesh(p, this.soloMat(p, 1 - p.transparency), center));
        this.addGuiPlane(p, grp, center);
      }
      sg.add(grp);
      const isEnemy = top._layer === 'Enemies';
      const speed = isEnemy ? 0.25 : 0.5;
      const phase = center.x;
      this.tickers.push((t) => { grp.rotation.y = isEnemy ? Math.sin(t * speed + phase) * 0.7 : t * speed + phase; if (!isEnemy) grp.position.y = center.y + Math.sin(t * 1.1 + phase) * 0.12; });
      const pr = Math.max(1.6, Math.max(size.x, size.z) * 0.7);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 1.1, 0.6, 12), pedestalMat);
      ped.position.set(center.x, isEnemy ? -0.3 : 0.3, center.z);
      sg.add(ped);
      if (!isEnemy) { const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, box.min.y - 0.9, 6), pedestalMat); stem.position.set(center.x, (box.min.y - 0.9) / 2 + 0.3, center.z); sg.add(stem); }
      minX = Math.min(minX, center.x); maxX = Math.max(maxX, center.x); zRow = center.z;
    }
    if (isFinite(minX)) {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX + 16, 1, 14), new THREE.MeshLambertMaterial({ color: 0x3c3f2e, map: this.tex.concrete }));
      plat.position.set((minX + maxX) / 2, -0.8, zRow);
      sg.add(plat);
      for (let i = 0; i < 3; i++) {
        const sl = new THREE.PointLight(0xffe2b0, 420, 46, 1.5);
        sl.position.set(minX + ((maxX - minX) * (i + 0.5)) / 3, 13, zRow + 7);
        sg.add(sl);
      }
    }
  }

  // SurfaceGui → textured plane on the given face
  private addGuiPlane(p: PartRec, group: THREE.Object3D, offset?: THREE.Vector3) {
    const gui = p.node.ch?.find((c) => c.c === 'SurfaceGui');
    if (!gui || !hasGuiContent(gui)) return;
    const [sx, sy, sz] = p.size;
    const face = gui.p?.Face as string;
    const dims: Record<string, [number, number]> = { Front: [sx, sy], Back: [sx, sy], Left: [sz, sy], Right: [sz, sy], Top: [sx, sz], Bottom: [sx, sz] };
    const [fw, fh] = dims[face] ?? [sx, sy];
    const scale = Math.min(gui.p?.PixelsPerStud ?? 50, 640 / Math.max(fw, fh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(16, Math.round(fw * scale));
    canvas.height = Math.max(16, Math.round(fh * scale));
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const redraw = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); drawGui(ctx, gui, canvas.width, canvas.height); tex.needsUpdate = true; };
    redraw();
    this.guiRedraw.push(redraw);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xd8d8d8 }));
    const local = new THREE.Matrix4();
    const e = 0.04;
    if (face === 'Front') local.makeRotationY(Math.PI).setPosition(0, 0, -sz / 2 - e);
    else if (face === 'Back') local.setPosition(0, 0, sz / 2 + e);
    else if (face === 'Right') local.makeRotationY(Math.PI / 2).setPosition(sx / 2 + e, 0, 0);
    else if (face === 'Left') local.makeRotationY(-Math.PI / 2).setPosition(-sx / 2 - e, 0, 0);
    else if (face === 'Top') local.makeRotationX(-Math.PI / 2).setPosition(0, sy / 2 + e, 0);
    else local.makeRotationX(Math.PI / 2).setPosition(0, -sy / 2 - e, 0);
    matrixOf(p.pos, p.rot, [1, 1, 1], mesh.matrix).multiply(local);
    if (offset) mesh.matrix.premultiply(new THREE.Matrix4().makeTranslation(-offset.x, -offset.y, -offset.z));
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 3;
    group.add(mesh);
  }

  private addZone(p: PartRec, tags: string[]) {
    const colors: Record<string, number> = { CrawlZone: 0xffa040, WaterVolume: 0x40a0ff, AirPocket: 0x80ffe0, TrapTrigger: 0xff4040, DamageZone: 0xff2020, ExitTrigger: 0x60ff60, RoomZone: 0x8a8660, StartZoneVolume: 0x60ff60, ExtractionZone: 0x60c0ff, AmbushZone: 0xff6040, HeliBoardZone: 0x60c0ff };
    const tagName = tags.find((t) => colors[t]) ?? '';
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(PROTO.box), new THREE.LineBasicMaterial({ color: colors[tagName] ?? 0xaaaaaa, transparent: true, opacity: tagName === 'RoomZone' ? 0.25 : 0.7 }));
    matrixOf(p.pos, p.rot, p.size, line.matrix);
    line.matrixAutoUpdate = false;
    this.groups.Zones.add(line);
  }

  // ------------------------------------------------------------ water
  private buildWater() {
    const wt = waterTexture();
    for (const w of scene.water) {
      if (w.material !== 'Water') continue;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x1f5a5e, transparent: true, opacity: 0.4, depthWrite: false }));
      matrixOf(w.cf.p, w.cf.r, w.size, body.matrix);
      body.matrixAutoUpdate = false;
      body.renderOrder = 4;
      const tex = wt.clone();
      tex.repeat.set(w.size[0] / 10, w.size[2] / 10);
      tex.needsUpdate = true;
      const top = new THREE.Mesh(new THREE.PlaneGeometry(w.size[0], w.size[2]), new THREE.MeshBasicMaterial({ map: tex, color: 0x5fb0a8, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
      top.rotation.x = -Math.PI / 2;
      top.position.set(w.cf.p[0], w.cf.p[1] + w.size[1] / 2 + 0.02, w.cf.p[2]);
      top.renderOrder = 5;
      this.groups.Water.add(body, top);
      this.tickers.push((t) => { tex.offset.set(t * 0.015, Math.sin(t * 0.2) * 0.05 + t * 0.008); });
    }
  }

  // ------------------------------------------------------------ lights
  private buildLights() {
    const glow = glowTexture();
    const world = lights.filter((l) => l.enabled && l.layer !== 'Assets' && l.layer !== 'Enemies');
    const ranked = [...world].filter((l) => !l.spot).sort((a, b) => b.range * b.brightness - a.range * a.brightness).slice(0, 16);
    for (const l of world) {
      const color = new THREE.Color().setRGB(l.color[0] / 255, l.color[1] / 255, l.color[2] / 255, THREE.SRGBColorSpace);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      sprite.position.set(l.pos[0], l.pos[1], l.pos[2]);
      const base = Math.max(2.6, l.range * 0.42);
      sprite.scale.setScalar(base);
      const g = this.groups[l.layer] ?? this.scene3;
      g.add(sprite);
      let pl: THREE.PointLight | null = null;
      const intensity = l.brightness * 170;
      if (ranked.includes(l)) {
        pl = new THREE.PointLight(color, intensity, l.range * 3.2, 1.5);
        pl.position.copy(sprite.position);
        g.add(pl);
      }
      const phase = l.pos[0] * 0.37 + l.pos[2] * 0.11;
      const heart = l.owner.n === 'HeartCore';
      if (l.flicker || heart) {
        this.tickers.push((t) => {
          const f = heart ? 0.6 + Math.pow(Math.max(0, Math.sin(t * 2.6)), 6) * 0.9 : 0.86 + Math.sin(t * 7.3 + phase) * 0.06 + Math.sin(t * 13.1 + phase * 2) * 0.05 + Math.sin(t * 2.1 + phase) * 0.05;
          sprite.scale.setScalar(base * f);
          if (pl) pl.intensity = intensity * f;
        });
      }
      if (l.spot && (l.owner.t ?? []).includes('Searchlight')) {
        const r = l.owner.p!.CFrame.r;
        const dir = new THREE.Vector3(-r[2], -r[5], -r[8]);
        const len = 26;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(0.33) * len, len, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        cone.position.copy(sprite.position).addScaledVector(dir, len / 2);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
        g.add(cone);
        const spot = new THREE.PointLight(0xfff0c8, 150, 60, 1.5);
        spot.position.copy(sprite.position).addScaledVector(dir, len * 0.55);
        g.add(spot);
        this.tickers.push((t) => { (cone.material as THREE.MeshBasicMaterial).opacity = 0.06 + Math.sin(t * 0.7) * 0.015; });
      }
    }
  }

  // ------------------------------------------------------------ enemy previews on spawn points
  private buildEnemyPreviews() {
    const templates = new Map<string, { geos: Map<string, THREE.BufferGeometry>; eyes: number[][] }>();
    const byTop = new Map<RNode, PartRec[]>();
    for (const p of parts) if (p.layer === 'Enemies' && p.top) { if (!byTop.has(p.top)) byTop.set(p.top, []); byTop.get(p.top)!.push(p); }
    for (const [top, list] of byTop) {
      const hrp = list.find((p) => p.node.n === 'HumanoidRootPart')!;
      let minY = Infinity;
      for (const p of list) if (p.transparency < 0.98) minY = Math.min(minY, partAABB(p).min[1]);
      const origin = new THREE.Vector3(hrp.pos[0], minY, hrp.pos[2]);
      const groups = new Map<string, THREE.BufferGeometry[]>();
      const eyes: number[][] = [];
      for (const p of list) {
        if (p.transparency >= 0.98) continue;
        const kind = materialKind(p.material);
        const k = kind === 'neon' ? 'neon' : (kind as string);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k)!.push(bakedGeometry(p, origin));
        if (p.node.n === 'Eye') eyes.push([p.pos[0] - origin.x, p.pos[1] - origin.y, p.pos[2] - origin.z]);
      }
      const geos = new Map<string, THREE.BufferGeometry>();
      for (const [k, arr] of groups) geos.set(k, mergeGeometries(arr, false));
      templates.set(top.n, { geos, eyes });
    }
    const glow = glowTexture();
    const spawns = tagIndex.get('EnemySpawn') ?? [];
    spawns.forEach((s, i) => {
      const tpl = templates.get(s.a?.EnemyType as string);
      if (!tpl || !s.p?.CFrame) return;
      const grp = new THREE.Group();
      for (const [k, geo] of tpl.geos) grp.add(new THREE.Mesh(geo, this.mat(k as TexKind | 'neon')));
      for (const e of tpl.eyes) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff2a1a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.position.set(e[0], e[1], e[2]);
        sp.scale.setScalar(1.6);
        grp.add(sp);
      }
      const pos = s.p.CFrame.p as number[];
      grp.position.set(pos[0], pos[1] - 0.15, pos[2]);
      const yaw0 = ((i * 2.399) % 6.283);
      const monster = s.a?.EnemyType === 'Monster_TunnelHorror';
      this.tickers.push((t) => {
        grp.rotation.y = yaw0 + Math.sin(t * 0.4 + i) * 0.35;
        if (monster) grp.scale.set(1, 1 + Math.sin(t * 1.4 + i) * 0.025, 1);
      });
      this.groups.EnemyPreview.add(grp);
    });
  }

  // ------------------------------------------------------------ labels + picking proxies
  private buildKeyObjects() {
    const proxyMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    for (const k of keyObjects) {
      const layer = k.layer === 'Assets' || k.layer === 'Enemies' ? 'Showcase' : k.layer;
      if (!this.groups[layer]) continue;
      const min = new THREE.Vector3(...k.min), max = new THREE.Vector3(...k.max);
      const size = max.clone().sub(min).max(new THREE.Vector3(1.5, 1.5, 1.5));
      const center = min.clone().add(max).multiplyScalar(0.5);
      const proxy = new THREE.Mesh(PROTO.box, proxyMat);
      proxy.position.copy(center);
      proxy.scale.copy(size);
      proxy.userData = { key: k, layer };
      this.groups[layer].add(proxy);
      this.proxies.push(proxy);
      const el = document.createElement('div');
      el.className = 'lbl';
      el.textContent = k.label;
      el.style.setProperty('--c', CAT_COLOR[k.cat]);
      el.onclick = (ev) => { ev.stopPropagation(); this.select(k.node, true); };
      this.labelLayer.appendChild(el);
      const big = k.cat === 'room' || k.cat === 'exit' || k.node.n === 'Helicopter_UH1' || k.node.n === 'TunnelEntrance';
      const top = k.cat === 'room' ? center.clone().setY(Math.min(max.y, center.y + 6)) : new THREE.Vector3(center.x, max.y + 0.8, center.z);
      this.labels.push({ el, pos: top, layer, far: big ? 1200 : k.cat === 'quest' || k.cat === 'trap' || k.cat === 'scare' ? 330 : 190, w: k.label.length * 6.3 + 16 });
    }
    this.labels.sort((p, q) => q.far - p.far); // приоритет при отсеве перекрытий
  }

  private bindPointer() {
    const el = this.renderer.domElement;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let down = { x: 0, y: 0 };
    const pick = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      const hits = ray.intersectObjects(this.proxies.filter((p) => this.groups[p.userData.layer].visible), false);
      if (!hits.length) return null;
      hits.sort((a, b) => a.object.scale.lengthSq() - b.object.scale.lengthSq() || a.distance - b.distance);
      return hits[0].object.userData.key as KeyObject;
    };
    let last = 0;
    el.addEventListener('pointermove', (ev) => {
      const now = performance.now();
      if (now - last < 60 || ev.buttons) return;
      last = now;
      const k = pick(ev);
      el.style.cursor = k ? 'pointer' : 'grab';
      this.cb.onHover(k ? k.label : null);
    });
    el.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY }; });
    el.addEventListener('pointerup', (ev) => {
      if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 5) return;
      const k = pick(ev);
      this.select(k ? k.node : null, false);
    });
  }

  // ------------------------------------------------------------ public API
  select(node: RNode | null, focus: boolean, bounds?: { min: number[]; max: number[] } | null) {
    this.cb.onSelect(node);
    const b = bounds ?? (node ? keyObjects.find((k) => k.node === node) : null);
    if (!b) { this.selBox.visible = false; return; }
    this.selBox.box.set(new THREE.Vector3(...b.min).subScalar(0.3), new THREE.Vector3(...b.max).addScalar(0.3));
    this.selBox.visible = true;
    if (focus) this.focusBounds(b.min, b.max);
  }
  focusBounds(min: number[], max: number[], dirHint?: THREE.Vector3) {
    const a = new THREE.Vector3(...min), b = new THREE.Vector3(...max);
    const center = a.clone().add(b).multiplyScalar(0.5);
    const radius = Math.max(4, b.distanceTo(a) / 2);
    const dir = dirHint ?? this.camera.position.clone().sub(this.controls.target).normalize();
    if (dir.y < 0.5) { dir.y = 0.62; dir.normalize(); }
    const aspect = this.camera.aspect;
    const dist = (radius / Math.tan((this.camera.fov * Math.PI) / 360)) * (aspect < 1 ? 1.25 / aspect : 1.15);
    this.fly = { t: 0, fromP: this.camera.position.clone(), toP: center.clone().addScaledVector(dir, Math.min(dist, 850)), fromT: this.controls.target.clone(), toT: center };
    this.idleAt = performance.now() + 25000;
  }
  resetView(animate = true) {
    const dir = new THREE.Vector3(-0.32, 0.62, 0.72).normalize();
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    const target = new THREE.Vector3(200, -24, 38);
    const pos = target.clone().addScaledVector(dir, aspect < 1 ? 600 : 315);
    if (animate) {
      this.fly = { t: 0, fromP: this.camera.position.clone(), toP: pos, fromT: this.controls.target.clone(), toT: target };
      this.idleAt = performance.now() + 8000;
      return;
    }
    this.controls.target.copy(target);
    this.camera.position.copy(pos);
  }
  setLayer(id: string, on: boolean) { if (this.groups[id]) this.groups[id].visible = on; }
  setCutaway(on: boolean) {
    this.cutaway = on;
    for (const o of this.cutHidden) o.visible = !on;
    for (const m of this.groundMats) { m.transparent = on; m.opacity = on ? 0.2 : 1; m.depthWrite = !on; m.needsUpdate = true; }
  }
  setLightMode(mode: 'night' | 'editor') {
    const night = mode === 'night';
    this.hemi.intensity = night ? 4.4 : 8.5;
    this.moon.intensity = night ? 2.6 : 4.2;
    (this.scene3.fog as THREE.FogExp2).density = night ? 0.0011 : 0.0005;
    (this.scene3.background as THREE.Color).set(night ? 0x060a0c : 0x1a2226);
    (this.scene3.fog as THREE.FogExp2).color.set(night ? 0x080e10 : 0x1a2226);
  }
  setRetro(on: boolean) { this.retro = on; this.resize(); }
  setLabels(on: boolean) { this.showLabels = on; this.labelLayer.style.display = on ? '' : 'none'; }
  setAutoRotate(on: boolean) { this.autoRotate = on; this.idleAt = 0; }

  private resize() {
    if (this.container.clientWidth === 0) return;
    const w = Math.max(2, this.container.clientWidth), h = Math.max(2, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = this.retro ? Math.min(dpr, 560 / h) : dpr;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    if (this.container.clientWidth === 0) { this.clock.getDelta(); return; } // вкладка скрыта
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    if (this.fly) {
      this.fly.t = Math.min(1, this.fly.t + dt / 0.9);
      const e = 1 - Math.pow(1 - this.fly.t, 3);
      this.camera.position.lerpVectors(this.fly.fromP, this.fly.toP, e);
      this.controls.target.lerpVectors(this.fly.fromT, this.fly.toT, e);
      if (this.fly.t >= 1) this.fly = null;
    }
    this.controls.autoRotate = this.autoRotate && !this.fly && performance.now() > this.idleAt;
    this.controls.update();
    for (const f of this.tickers) f(t, dt);
    this.renderer.render(this.scene3, this.camera);
    if (this.showLabels) this.updateLabels();
  }

  private v = new THREE.Vector3();
  private updateLabels() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    const cam = this.camera.position;
    const placed: number[][] = [];
    for (const l of this.labels) {
      const visible = this.groups[l.layer].visible;
      const d = visible ? cam.distanceTo(l.pos) : Infinity;
      if (d > l.far) { if (l.el.style.display !== 'none') l.el.style.display = 'none'; continue; }
      this.v.copy(l.pos).project(this.camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.05 || Math.abs(this.v.y) > 1.05) { if (l.el.style.display !== 'none') l.el.style.display = 'none'; continue; }
      const sx = ((this.v.x + 1) / 2) * w, sy = ((1 - this.v.y) / 2) * h;
      const x0 = sx - l.w / 2, y0 = sy - 26;
      if (placed.some((r) => x0 < r[2] && x0 + l.w > r[0] && y0 < r[3] && y0 + 19 > r[1])) { if (l.el.style.display !== 'none') l.el.style.display = 'none'; continue; }
      placed.push([x0, y0, x0 + l.w, y0 + 19]);
      l.el.style.display = '';
      l.el.style.transform = `translate(-50%,-100%) translate(${sx}px,${sy}px)`;
      l.el.style.opacity = String(Math.max(0.55, Math.min(1, 1.3 - d / l.far)));
    }
  }
}
