import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Sfx } from "./audio";
import { clearCharacterCache } from "./characters";
import { COL_SPACING, COLS, ROW_SPACING, ROW_STEP, ROWS, STATION_W } from "./constants";
import { Effects } from "./effects";
import { clearGeometryCache } from "./rig";
import { Station, type StationCtx, type StationHud } from "./station";
import { grainTexture } from "./textures";
import { createMaterials } from "./voxel";
import { WEAPONS } from "./weapons";
import { World, type Mood } from "./world";

export type ViewName = "all" | "gun" | "reload" | "fire";

export interface ArsenalEvents {
  onSelect: (index: number | null, view: ViewName) => void;
  onHud: (hud: StationHud | null) => void;
  onTour: (on: boolean) => void;
}

type Bounds = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];

/** Camera presets: which part of a station to frame (station-local bounds) and from where. */
const VIEWS: Record<ViewName, { dir: [number, number, number]; box: Bounds }> = {
  all: { dir: [0, 0.47, 0.883], box: [-12.4, 12.4, 0, 5.9, -2.6, 3.9] },
  gun: { dir: [0.12, 0.3, 0.946], box: [-11.8, -6.2, 0, 5.6, -1.2, 3.6] },
  reload: { dir: [0.36, 0.36, 0.86], box: [-6.0, 1.0, 0.2, 5.5, -1, 1.4] },
  fire: { dir: [-0.2, 0.34, 0.918], box: [2.3, 12.4, 0.2, 5.5, -1, 1.4] },
};

const OVERVIEW_DIR = new THREE.Vector3(0, Math.sin(0.6), Math.cos(0.6));
/** phones look down more steeply so the arena fills the tall screen */
const OVERVIEW_DIR_PORTRAIT = new THREE.Vector3(0, Math.sin(0.98), Math.cos(0.98));

function corners([x0, x1, y0, y1, z0, z1]: Bounds, origin = new THREE.Vector3()) {
  const out: THREE.Vector3[] = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push(new THREE.Vector3(x, y, z).add(origin));
  return out;
}

export async function loadGameFonts() {
  const sample = "АБВГДабвгд ABCabc 0123456789";
  await Promise.race([
    Promise.all([
      document.fonts.load('400 20px "Monocraft"', sample),
      document.fonts.load('700 20px "Monocraft"', sample),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
}

export class Arsenal {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1400);
  private controls: OrbitControls;
  private timer = new THREE.Timer();
  private world: World;
  private effects: Effects;
  private sfx = new Sfx();
  private stations: Station[];
  private flashLight = new THREE.PointLight(0xffaa44, 0, 16, 1.6);
  private resizer: ResizeObserver;
  private abort = new AbortController();

  private focused: number | null = null;
  private view: ViewName = "all";
  private fly: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    t: number;
    dur: number;
  } | null = null;
  private viewShift = new THREE.Vector2();
  private slow = false;
  private tour = false;
  private tourTimer = 0;
  private time = 0;
  private realTime = 0;
  private hudTimer = 0;
  private shakeAmount = 0;
  private frames = 0;
  private sway = 0;
  private touched = false;
  private down: { x: number; y: number; t: number } | null = null;
  private frustum = new THREE.Frustum();
  private projView = new THREE.Matrix4();
  private size = new THREE.Vector2(1, 1);

  constructor(private container: HTMLElement, private events: ArsenalEvents) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.touchAction = "none";
    container.appendChild(el);

    const mats = createMaterials(grainTexture());
    this.world = new World(this.scene, WEAPONS);
    this.effects = new Effects(this.scene);
    this.scene.add(this.flashLight);

    const ctx: StationCtx = {
      effects: this.effects,
      sfx: this.sfx,
      audible: (i, source) =>
        i === this.focused && !(this.view === "reload" && source === "shooter") && !(this.view === "fire" && source === "demo"),
      flash: (i, pos, power) => {
        if (i !== this.focused) return;
        this.flashLight.position.copy(pos);
        this.flashLight.position.z += 0.5;
        this.flashLight.intensity = power;
      },
      shake: (i, amount) => {
        if (i === this.focused) this.shakeAmount = Math.max(this.shakeAmount, amount);
      },
    };
    this.stations = WEAPONS.map((def, i) => new Station(i, def, mats, this.scene, ctx));

    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 3.5;
    this.controls.maxDistance = 230;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.zoomToCursor = true;

    this.resize();
    this.viewShift.set(-this.insets().left / 2, (this.insets().bottom - this.insets().top) / 2);
    this.resizer = new ResizeObserver(() => {
      // the observer also fires once on subscribe; ignore it so the intro flight survives
      if (this.size.x === container.clientWidth && this.size.y === container.clientHeight) return;
      this.resize();
      this.goTo(0.01);
    });
    this.resizer.observe(container);
    this.bindInput();
    this.goTo(0);
    // cinematic intro: start a bit further away and glide in
    const to = this.camera.position.clone();
    this.camera.position.sub(this.controls.target).multiplyScalar(1.35).add(this.controls.target);
    this.camera.position.x -= 26;
    this.fly = {
      fromPos: this.camera.position.clone(),
      toPos: to,
      fromTarget: this.controls.target.clone(),
      toTarget: this.controls.target.clone(),
      t: 0,
      dur: 2.4,
    };

    this.timer.connect(document);
    this.renderer.setAnimationLoop((ts) => this.frame(ts));
  }

  /* ───────── public API used by the React HUD ───────── */

  private defaultView(): ViewName {
    return this.size.x / this.size.y < 0.85 ? "reload" : "all";
  }

  focus(index: number, view?: ViewName) {
    const n = this.stations.length;
    const i = ((index % n) + n) % n;
    const changed = i !== this.focused;
    // browsing from station to station keeps the chosen camera angle
    this.view = view ?? (this.focused === null ? this.defaultView() : this.view);
    this.focused = i;
    if (changed) {
      this.stations[i].restartDemo();
      this.sfx.unlock();
    }
    this.goTo(1.15);
    this.events.onSelect(i, this.view);
    this.events.onHud(this.stations[i].hud());
  }

  setView(view: ViewName) {
    if (this.focused === null) return;
    this.focus(this.focused, view);
  }

  overview() {
    this.setTour(false);
    this.focused = null;
    this.view = "all";
    this.touched = false;
    this.sway = 0;
    this.goTo(1.4);
    this.events.onSelect(null, this.view);
    this.events.onHud(null);
  }

  /** manual choice from the HUD: stops the auto tour */
  select(index: number) {
    this.setTour(false);
    this.focus(index);
  }

  step(delta: number) {
    this.select(this.focused === null ? (delta > 0 ? 0 : -1) : this.focused + delta);
  }

  fire() {
    if (this.focused === null) return;
    this.sfx.unlock();
    if (this.view === "gun" || this.view === "reload") this.setView("fire");
    this.stations[this.focused].fire();
  }

  reload() {
    if (this.focused === null) return;
    this.sfx.unlock();
    // looking at the demonstrator: replay his reload, otherwise the shooter reloads
    if (this.view === "gun" || this.view === "reload") {
      if (this.view === "gun") this.setView("reload");
      this.stations[this.focused].restartDemo();
      return;
    }
    this.stations[this.focused].reload();
  }

  replayDemo() {
    if (this.focused === null) return;
    this.sfx.unlock();
    this.stations[this.focused].restartDemo();
  }

  setSlow(on: boolean) {
    this.slow = on;
  }

  setSound(on: boolean) {
    this.sfx.enabled = on;
  }

  setMood(mood: Mood) {
    this.world.setMood(mood);
  }

  setTour(on: boolean) {
    if (this.tour === on) return;
    this.tour = on;
    this.tourTimer = 0;
    this.events.onTour(on);
    if (on) this.focus(this.focused === null ? 0 : this.focused, "all");
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.abort.abort();
    this.resizer.disconnect();
    this.controls.dispose();
    this.timer.dispose();
    this.sfx.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
    clearGeometryCache();
    clearCharacterCache();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /* ───────── camera ───────── */

  /** screen space covered by the HUD, so the subject stays centred in the free area */
  private insets() {
    const wide = this.size.x >= 1100;
    const short = this.size.y < 640;
    if (this.focused === null) return { left: 0, top: wide ? 70 : 120, bottom: short ? 70 : 100 };
    return { left: wide ? 334 : 0, top: wide ? 56 : 150, bottom: short ? 130 : wide ? 190 : 200 };
  }

  /**
   * Exact perspective fit: places the camera along `dir` so that every point lands
   * inside the part of the screen that is not covered by the HUD.
   */
  private fit(points: THREE.Vector3[], dir: THREE.Vector3, freeW: number, freeH: number, sink = 0) {
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const tanH = (tan * freeW) / this.size.y;
    const tanV = (tan * freeH) / this.size.y;
    const forward = dir.clone().negate();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward);
    const target = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
    const r = new THREE.Vector3();
    let dist = 10;
    for (let pass = 0; pass < 4; pass++) {
      dist = 0;
      for (const p of points) {
        r.copy(p).sub(target);
        const towards = r.dot(dir);
        dist = Math.max(dist, Math.abs(r.dot(right)) / tanH + towards, Math.abs(r.dot(up)) / tanV + towards);
      }
      // re-centre: perspective makes the near side bigger than the far one
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of points) {
        r.copy(p).sub(target);
        const depth = dist - r.dot(dir);
        const x = r.dot(right) / depth;
        const y = r.dot(up) / depth;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      if (pass < 3) target.addScaledVector(right, ((minX + maxX) / 2) * dist).addScaledVector(up, ((minY + maxY) / 2) * dist);
      // optionally rest the subject on the bottom HUD so the rows in front drop out of frame
      else if (sink) target.addScaledVector(up, Math.max(0, tanV - (maxY - minY) / 2) * sink * dist);
    }
    dist = THREE.MathUtils.clamp(dist * 1.02, 6, 225);
    return { target, pos: target.clone().addScaledVector(dir, dist) };
  }

  private pose() {
    const ins = this.insets();
    const freeW = Math.max(200, this.size.x - ins.left);
    const freeH = Math.max(160, this.size.y - ins.top - ins.bottom);
    if (this.focused !== null) {
      const v = VIEWS[this.view];
      const origin = this.stations[this.focused].group.position;
      const dir = new THREE.Vector3(...v.dir).normalize();
      return this.fit(corners(v.box, origin), dir, freeW, freeH, this.view === "all" ? 0.85 : 0);
    }
    // portrait screens can't fit the whole arena: frame the two middle columns
    const portrait = this.size.x < this.size.y;
    const half = portrait ? 27 : (COLS / 2) * COL_SPACING - 1.2;
    const points: THREE.Vector3[] = [];
    for (let row = 0; row < ROWS; row++) {
      const y = row * ROW_STEP;
      const z = -row * ROW_SPACING;
      points.push(...corners([-half, half, y, y + 5.2, z - 3, z + 4]));
    }
    return this.fit(points, portrait ? OVERVIEW_DIR_PORTRAIT : OVERVIEW_DIR, freeW, freeH);
  }

  private goTo(duration: number) {
    const { target, pos } = this.pose();
    if (this.focused === null) this.world.focusShadow(new THREE.Vector3(0, 5, -22), 70);
    else this.world.focusShadow(this.stations[this.focused].center, 17);
    if (duration <= 0) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.fly = null;
      return;
    }
    this.fly = {
      fromPos: this.camera.position.clone(),
      toPos: pos,
      fromTarget: this.controls.target.clone(),
      toTarget: target,
      t: 0,
      dur: duration,
    };
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.size.set(w, h);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private updateViewShift(dt: number) {
    const ins = this.insets();
    const tx = -ins.left / 2;
    const ty = (ins.bottom - ins.top) / 2;
    const k = 1 - Math.exp(-dt * 5);
    this.viewShift.x += (tx - this.viewShift.x) * k;
    this.viewShift.y += (ty - this.viewShift.y) * k;
    this.camera.setViewOffset(this.size.x, this.size.y, this.viewShift.x, this.viewShift.y, this.size.x, this.size.y);
  }

  /* ───────── input ───────── */

  private pick(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const box = new THREE.Box3();
    let best: { index: number; dist: number; localX: number } | null = null;
    for (const s of this.stations) {
      const p = s.group.position;
      box.min.set(p.x - STATION_W / 2, p.y, p.z - 3.6);
      box.max.set(p.x + STATION_W / 2, p.y + 5.6, p.z + 4.1);
      if (ray.ray.intersectBox(box, hit)) {
        const dist = hit.distanceTo(ray.ray.origin);
        if (!best || dist < best.dist) best = { index: s.index, dist, localX: hit.x - p.x };
      }
    }
    return best;
  }

  private bindInput() {
    const el = this.renderer.domElement;
    const signal = this.abort.signal;
    const interrupt = () => {
      this.fly = null;
      this.touched = true;
      if (this.tour) this.setTour(false);
    };
    el.addEventListener(
      "pointerdown",
      (e) => {
        this.sfx.unlock();
        interrupt();
        this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
      },
      { signal },
    );
    el.addEventListener("wheel", interrupt, { signal, passive: true });
    el.addEventListener(
      "pointerup",
      (e) => {
        const d = this.down;
        this.down = null;
        if (!d || e.button !== 0) return;
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 500) return;
        const hit = this.pick(e.clientX, e.clientY);
        if (!hit) return;
        if (hit.index !== this.focused) {
          this.focus(hit.index, this.defaultView());
          return;
        }
        const region: ViewName = hit.localX < -6.2 ? "gun" : hit.localX < 1.2 ? "reload" : "fire";
        this.setView(region === this.view ? "all" : region);
      },
      { signal },
    );
    el.addEventListener(
      "pointermove",
      (e) => {
        if (e.buttons) {
          el.style.cursor = "grabbing";
          return;
        }
        el.style.cursor = this.pick(e.clientX, e.clientY) ? "pointer" : "grab";
      },
      { signal },
    );
    window.addEventListener("keydown", () => this.sfx.unlock(), { signal });
  }

  /* ───────── main loop ───────── */

  private frame(timestamp: number) {
    this.timer.update(timestamp);
    const delta = this.timer.getDelta();
    const real = Math.min(delta, 0.1);
    const dt = Math.min(delta, 0.05) * (this.slow ? 0.22 : 1);
    this.time += dt;
    this.realTime += real;

    if (this.tour) {
      this.tourTimer += real;
      if (this.tourTimer > 7.5) {
        this.tourTimer = 0;
        this.focus((this.focused ?? -1) + 1, "all");
      }
    }

    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + real / f.dur);
      const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.camera.position.lerpVectors(f.fromPos, f.toPos, k);
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, k);
      if (f.t >= 1) this.fly = null;
    } else if ((this.focused === null && !this.touched) || this.tour) {
      // gentle idle sway
      const next = Math.sin(this.realTime * (this.tour ? 0.35 : 0.16)) * (this.tour ? 0.16 : 0.1);
      const offset = this.camera.position.clone().sub(this.controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), next - this.sway);
      this.camera.position.copy(this.controls.target).add(offset);
      this.sway = next;
    }
    this.controls.update(real);
    this.updateViewShift(real);
    this.camera.updateMatrixWorld();

    this.projView.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);
    const sphere = new THREE.Sphere();
    for (const s of this.stations) {
      sphere.set(s.center, 15);
      s.update(dt, this.time, this.frustum.intersectsSphere(sphere));
    }

    this.effects.update(dt);
    this.world.update(real, this.realTime, this.camera);
    this.flashLight.intensity *= Math.exp(-dt * 24);

    this.hudTimer += real;
    if (this.focused !== null && this.hudTimer > 0.08) {
      this.hudTimer = 0;
      this.events.onHud(this.stations[this.focused].hud());
    }

    let ox = 0;
    let oy = 0;
    if (this.shakeAmount > 0.002) {
      ox = (Math.random() - 0.5) * this.shakeAmount;
      oy = (Math.random() - 0.5) * this.shakeAmount;
      this.camera.position.x += ox;
      this.camera.position.y += oy;
      this.shakeAmount *= Math.exp(-real * 6);
    }
    // the whole-arena view has hundreds of casters: refreshing its shadows less often is invisible but much cheaper
    const lazyShadows = this.focused === null && !this.fly;
    this.renderer.shadowMap.autoUpdate = !lazyShadows;
    if (lazyShadows && this.frames++ % 5 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    this.camera.position.x -= ox;
    this.camera.position.y -= oy;
  }
}
