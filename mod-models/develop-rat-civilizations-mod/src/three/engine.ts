import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { applyAccessories, buildRigs, type Rig } from "./animals";
import { buildItemModels, type ItemModel } from "./items";
import { animDuration, eyesShut, poseRig } from "./animations";
import { buildDioramaBase } from "./scenery";
import { ParticleSystem } from "./particles";
import { P } from "./vox";
import {
  ANIM_MAP,
  type AnimId,
  type CoatId,
  type ItemId,
  type RoleId,
  type SpeciesId,
} from "../data";

export type StageMode = "bestiary" | "pantry";

export interface StageCallbacks {
  onShotEnd: () => void;
}

interface ItemPresentation {
  lift: number;
  scale: number;
  spin: number;
  bob: number;
  phase: number;
}

const ITEM_PRESENTATION: Record<ItemId, ItemPresentation> = {
  cheese_wedge: { lift: 0.66, scale: 1.28, spin: 0.42, bob: 0.05, phase: 0.2 },
  cheese_block: { lift: 0.56, scale: 1.03, spin: 0.66, bob: 0.045, phase: 1.1 },
  golden_cheese: { lift: 0.6, scale: 1.12, spin: 0.4, bob: 0.05, phase: 2.0 },
  rat_feed: { lift: 0.56, scale: 1.02, spin: 0.36, bob: 0.05, phase: 0.6 },
  mouse_feed: { lift: 0.6, scale: 1.02, spin: 0.55, bob: 0.05, phase: 2.6 },
  cat_food: { lift: 0.58, scale: 1.12, spin: 0.4, bob: 0.045, phase: 1.6 },
  tuna_can: { lift: 0.64, scale: 1.25, spin: 0.3, bob: 0.05, phase: 0.9 },
  peanut: { lift: 0.96, scale: 1.8, spin: 0.7, bob: 0.055, phase: 2.2 },
  feed_bowl: { lift: 0.58, scale: 1.12, spin: 0.48, bob: 0.045, phase: 0.4 },
};

const COAT_KEYS: CoatId[] = ["ash", "black", "sand", "ginger", "lilac"];
const ITEM_KEYS: ItemId[] = [
  "cheese_wedge",
  "cheese_block",
  "golden_cheese",
  "rat_feed",
  "mouse_feed",
  "cat_food",
  "tuna_can",
  "peanut",
  "feed_bowl",
];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Diorama {
  private container: HTMLElement;
  private callbacks: StageCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private canvas: HTMLCanvasElement;
  private ro: ResizeObserver;
  private envRT: THREE.WebGLRenderTarget;
  private raf = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  // time / state
  private time = 0; // ambient clock (motes)
  private playTime = 0; // only advances while playing
  private animTime = 0;
  private playing = true;
  private anim: AnimId = "IDLE";
  private shotFired = false;
  private mode: StageMode = "bestiary";
  private species: SpeciesId = "rat";
  private role: RoleId = "worker";
  private coat: CoatId = "ash";
  private activeItem: ItemId = "cheese_wedge";

  // objects
  private rigs: Record<CoatId, Rig>;
  private activeRig: Rig;
  private poses = new Map<Rig, Float32Array>();
  private models: Record<string, ItemModel>;
  private wrappers = new Map<ItemId, { group: THREE.Group; def: ItemPresentation }>();
  private particles: ParticleSystem;
  private motes: THREE.Points;
  private motePhases: Float32Array;

  // view
  private width = 1;
  private height = 1;
  private userInteracted = false;
  private resetTween: {
    t: number;
    fromPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toPos: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null = null;

  // effects
  private fxAcc = 0;
  private fxAcc2 = 0;
  private fxFlags = new Set<string>();
  private tmpA = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: StageCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = "display:block;width:100%;height:100%;outline:none;";
    this.canvas.setAttribute("aria-label", "Интерактивная 3D-сцена: воксельные обитатели и предметы");
    this.canvas.setAttribute("role", "img");
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 70);

    // soft studio environment + warm key light
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envRT = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.envRT.texture;
    (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.26;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfff4e4, 0x9c866a, 0.6);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff0da, 2.65);
    key.position.set(4.6, 8.6, 5.2);
    key.target.position.set(0, 0.85, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -3.4;
    key.shadow.camera.right = 3.4;
    key.shadow.camera.top = 3.6;
    key.shadow.camera.bottom = -3.2;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 22;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 3.5;
    this.scene.add(key);
    this.scene.add(key.target);

    const fill = new THREE.DirectionalLight(0xcfddf5, 0.42);
    fill.position.set(-5.2, 3.0, 2.6);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffd9b4, 0.5);
    rim.position.set(-2.2, 4.2, -6.2);
    this.scene.add(rim);

    // diorama base
    this.scene.add(buildDioramaBase());

    // rigs (one per coat)
    this.rigs = buildRigs();
    for (const key2 of COAT_KEYS) {
      const rig = this.rigs[key2];
      rig.root.visible = false;
      rig.root.rotation.y = Math.PI + 0.5;
      rig.root.position.set(0, 0, -0.05);
      this.scene.add(rig.root);
      this.poses.set(rig, new Float32Array(rig.nodes.length * 9));
    }
    this.activeRig = this.rigs.ash;

    // item models
    this.models = buildItemModels();
    for (const id of ITEM_KEYS) {
      const model = this.models[id];
      if (!model) continue;
      const def = ITEM_PRESENTATION[id];
      const group = new THREE.Group();
      group.position.set(0, def.lift, 0);
      group.rotation.y = def.spin;
      group.visible = false;
      model.group.scale.setScalar(P * def.scale);
      group.add(model.group);
      this.scene.add(group);
      this.wrappers.set(id, { group, def });
    }

    this.particles = new ParticleSystem(this.scene, 96);

    // drifting dust motes for ambience
    const moteTex = Diorama.makeMoteTexture();
    const moteGeo = new THREE.BufferGeometry();
    const count = 150;
    const motePos = new Float32Array(count * 3);
    this.motePhases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.3 + Math.random() * 2.7;
      motePos[i * 3] = Math.cos(a) * r;
      motePos[i * 3 + 1] = 0.2 + Math.random() * 4.0;
      motePos[i * 3 + 2] = Math.sin(a) * r;
      this.motePhases[i] = Math.random() * Math.PI * 2;
    }
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      map: moteTex,
      color: 0xfff1d9,
      size: 0.06,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.motes = new THREE.Points(moteGeo, moteMat);
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);

    // orbit controls
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.rotateSpeed = 0.62;
    this.controls.zoomSpeed = 0.8;
    this.controls.panSpeed = 0.7;
    this.controls.minDistance = 3.4;
    this.controls.maxDistance = 13;
    this.controls.minPolarAngle = 0.34;
    this.controls.maxPolarAngle = 1.52;
    this.controls.target.set(0, 0.9, 0);
    this.controls.addEventListener("start", () => {
      this.userInteracted = true;
      this.resetTween = null;
    });

    this.resize();
    this.fitCamera(false);
    this.setSpecimen("rat", "worker", "ash");
    this.play("IDLE");

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.tick();
  }

  private static makeMoteTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.4, "rgba(255,255,255,0.7)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ── Public API ───────────────────────────────────────────────────── */

  setScene(mode: StageMode): void {
    this.mode = mode;
    this.fxAcc = 0;
    this.fxAcc2 = 0;
    this.syncVisibility();
  }

  setSpecimen(species: SpeciesId, role: RoleId, coat: CoatId): void {
    const next = this.rigs[coat];
    if (!next) return;
    const changed = next !== this.activeRig;
    this.species = species;
    this.role = role;
    this.coat = coat;
    this.activeRig = next;
    if (changed) {
      next.cur.fill(0);
      this.animTime = 0;
      this.shotFired = false;
      this.fxFlags.clear();
      this.fxAcc = 0;
      this.fxAcc2 = 0;
    }
    this.syncVisibility();
  }

  setItem(id: ItemId, variant?: number): void {
    if (!this.models[id]) return;
    const entry = this.wrappers.get(id);
    if (!entry) return;
    if (id !== this.activeItem) {
      entry.group.rotation.y = entry.def.spin;
    }
    this.activeItem = id;
    if (variant !== undefined) this.models[id].setVariant?.(variant);
    this.syncVisibility();
  }

  play(anim: AnimId): void {
    this.anim = anim;
    this.animTime = 0;
    this.shotFired = false;
    this.fxAcc = 0;
    this.fxAcc2 = 0;
    this.fxFlags.clear();
  }

  setPaused(paused: boolean): void {
    this.playing = !paused;
  }

  resetView(): void {
    this.userInteracted = false;
    this.fitCamera(true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.envRT.dispose();
    this.particles.clear();
    this.renderer.dispose();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }

  /* ── View helpers ─────────────────────────────────────────────────── */

  private syncVisibility(): void {
    for (const key of COAT_KEYS) {
      this.rigs[key].root.visible = this.mode === "bestiary" && key === this.coat;
    }
    this.wrappers.forEach(({ group }, id) => {
      group.visible = this.mode === "pantry" && id === this.activeItem;
    });
  }

  private computeHome(): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const aspect = this.width / Math.max(1, this.height);
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const dist = THREE.MathUtils.clamp(1.72 / Math.sin(Math.min(vHalf, hHalf)), 4.4, 15);
    const az = -0.62;
    const el = 0.3;
    const target = new THREE.Vector3(0.02, 0.82, 0.04);
    const pos = new THREE.Vector3(
      target.x + dist * Math.cos(el) * Math.sin(az),
      target.y + dist * Math.sin(el),
      target.z + dist * Math.cos(el) * Math.cos(az),
    );
    return { pos, target };
  }

  private fitCamera(animate: boolean): void {
    const home = this.computeHome();
    if (animate) {
      this.resetTween = {
        t: 0,
        fromPos: this.camera.position.clone(),
        fromTarget: this.controls.target.clone(),
        toPos: home.pos,
        toTarget: home.target,
      };
      return;
    }
    this.resetTween = null;
    this.camera.position.copy(home.pos);
    this.controls.target.copy(home.target);
    this.controls.update();
  }

  private resize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.userInteracted && !this.resetTween) {
      this.fitCamera(false);
    }
  }

  private applyPose(rig: Rig, target: Float32Array, k: number): void {
    const cur = rig.cur;
    for (let i = 0; i < cur.length; i++) {
      cur[i] += (target[i] - cur[i]) * k;
    }
    const nodes = rig.nodes;
    for (let n = 0; n < nodes.length; n++) {
      const o = n * 9;
      const base = rig.base[n];
      const node = nodes[n];
      node.position.set(base.p.x + cur[o], base.p.y + cur[o + 1], base.p.z + cur[o + 2]);
      node.rotation.set(base.r.x + cur[o + 3], base.r.y + cur[o + 4], base.r.z + cur[o + 5]);
      node.scale.set(base.s.x + cur[o + 6], base.s.y + cur[o + 7], base.s.z + cur[o + 8]);
    }
  }

  /* ── Effects ──────────────────────────────────────────────────────── */

  private anonPos(name: string, out: THREE.Vector3): THREE.Vector3 {
    const a = this.activeRig.anchors[name];
    if (!a) return out.set(0, 0.5, 0);
    return a.getWorldPosition(out);
  }

  private dustPaws(count: number, spread: number): void {
    const p = this.anonPos("paws", this.tmpA);
    p.y = 0.035;
    p.x += rnd(-0.1, 0.1);
    p.z += rnd(-0.08, 0.08);
    this.particles.spawn("dust", p, { count, spread, size: 0.07, sizeEnd: 0.26 });
  }

  private emitEffects(dt: number, tn: number): void {
    const rig = this.activeRig;
    const ps = this.particles;
    const a = this.tmpA;
    const tick = (slot: 1 | 2, every: number, fn: () => void) => {
      let acc = (slot === 1 ? this.fxAcc : this.fxAcc2) + dt;
      while (acc >= every) {
        acc -= every;
        fn();
      }
      if (slot === 1) this.fxAcc = acc;
      else this.fxAcc2 = acc;
    };
    const once = (key: string, cond: boolean): boolean => {
      if (!cond || this.fxFlags.has(key)) return false;
      this.fxFlags.add(key);
      return true;
    };
    const king = this.role === "king";

    switch (this.anim) {
      case "IDLE":
        if (king) {
          tick(1, 0.42, () => {
            this.anonPos("crown", a);
            a.x += rnd(-0.16, 0.16);
            a.y += rnd(0.02, 0.14);
            a.z += rnd(-0.16, 0.16);
            ps.spawn("spark", a, { count: 1, color: "#ffe08a", speed: 0.28, life: 0.95, size: 0.085, sizeEnd: 0.015 });
          });
        }
        break;
      case "WALK":
        tick(1, 0.42, () => this.dustPaws(1, 0.2));
        break;
      case "RUN":
        tick(1, 0.13, () => this.dustPaws(2, 0.26));
        break;
      case "DIG":
        tick(1, 0.13, () => this.dustPaws(2, 0.3));
        break;
      case "BUILD":
        tick(1, 0.5, () => this.dustPaws(1, 0.22));
        if (once("build-spark", tn > 0.46 && tn < 0.62)) {
          this.anonPos("head", a);
          a.y -= 0.05;
          a.z += 0.28;
          ps.spawn("spark", a, { count: 4, color: "#fff0c0", speed: 0.55, life: 0.5, size: 0.075, sizeEnd: 0.012 });
        }
        break;
      case "EAT":
        tick(1, 0.22, () => {
          rig.bowl.getWorldPosition(a);
          a.y += 0.46;
          a.x += rnd(-0.08, 0.08);
          a.z += rnd(-0.08, 0.08);
          ps.spawn("crumb", a, { count: 2 });
        });
        tick(2, 0.72, () => {
          this.anonPos("mouth", a);
          a.y += rnd(0.04, 0.16);
          a.x += rnd(-0.06, 0.06);
          ps.spawn("heart", a, { count: 1, size: 0.09 });
        });
        break;
      case "SLEEP":
        tick(1, 0.78, () => {
          this.anonPos("head", a);
          a.x += rnd(-0.16, 0.06);
          a.y += rnd(0.26, 0.38);
          a.z += rnd(-0.02, 0.16);
          ps.spawn("zzz", a, { count: 1 });
        });
        break;
      case "ATTACK":
        if (once("attack-burst", tn > (this.species === "cat" ? 0.34 : 0.26))) {
          const paw = this.species === "cat";
          this.anonPos(paw ? "paws" : "mouth", a);
          if (paw) {
            a.y += 0.3;
            a.x += rnd(-0.14, 0.14);
            a.z += rnd(0.06, 0.2);
          }
          ps.spawn("spark", a, { count: 7, color: "#ffe7ab", speed: 1.25, life: 0.5, size: 0.1, sizeEnd: 0.014 });
        }
        break;
      case "HURT":
        if (once("hurt-burst", tn > 0.06)) {
          this.anonPos("head", a);
          a.y += 0.16;
          ps.spawn("spark", a, { count: 4, color: "#ffd4c4", speed: 0.8, life: 0.4, size: 0.08, sizeEnd: 0.01 });
        }
        break;
      case "DEATH":
        if (once("death-puff", tn > 0.74)) {
          this.anonPos("back", a);
          a.y = 0.12;
          ps.spawn("dust", a, { count: 5, spread: 0.3, size: 0.1, sizeEnd: 0.36, life: 0.95 });
        }
        break;
      default:
        break;
    }
  }

  private updateMotes(dt: number): void {
    const pos = this.motes.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const speed = 0.018 + ((i % 7) / 7) * 0.03;
      const y = pos.getY(i) + dt * speed;
      pos.setY(i, y > 4.25 ? 0.15 : y);
      pos.setX(i, pos.getX(i) + Math.sin(this.time * 0.23 + this.motePhases[i]) * 0.02 * dt);
      pos.setZ(i, pos.getZ(i) + Math.cos(this.time * 0.19 + this.motePhases[i] * 1.3) * 0.02 * dt);
    }
    pos.needsUpdate = true;
  }

  /* ── Frame loop ───────────────────────────────────────────────────── */

  private tick = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;

    const info = ANIM_MAP[this.anim];
    const dur = animDuration(this.anim);
    if (this.playing) {
      this.playTime += dt;
      this.animTime += dt;
      if (this.animTime >= dur) {
        if (info.loop) {
          this.animTime %= dur;
        } else {
          this.animTime = dur;
          if (!info.hold && !this.shotFired) {
            this.shotFired = true;
            queueMicrotask(() => {
              if (!this.disposed) this.callbacks.onShotEnd();
            });
          }
        }
      }
    }
    const clamped = Math.min(this.animTime, dur);
    const tn = info.loop ? (clamped / dur) % 1 : clamped / dur;

    if (this.mode === "bestiary") {
      const rig = this.activeRig;
      const pose = this.poses.get(rig);
      if (pose) {
        poseRig(rig, pose, this.anim, tn, this.role);
        const k = dt > 0 ? 1 - Math.exp(-dt * (this.anim === "RUN" ? 26 : 23)) : 0;
        this.applyPose(rig, pose, k);
      }
      applyAccessories({
        rig,
        role: this.role,
        crownOn: this.role === "king",
        soldierOn: this.role === "soldier",
        propOn: this.anim === "BUILD",
        bowlOn: this.anim === "EAT",
        closedEyes: eyesShut(this.anim, tn),
      });
      if (this.playing) this.emitEffects(dt, tn);
    } else if (this.mode === "pantry") {
      const entry = this.wrappers.get(this.activeItem);
      if (entry) {
        if (this.playing) entry.group.rotation.y += 0.34 * dt;
        entry.group.position.y = entry.def.lift + Math.sin(this.playTime * 1.15 + entry.def.phase) * entry.def.bob;
      }
    }

    this.particles.update(dt, this.time);
    this.updateMotes(dt);

    if (this.resetTween) {
      const tw = this.resetTween;
      tw.t = Math.min(1, tw.t + dt / 0.8);
      const e = tw.t * tw.t * (3 - 2 * tw.t);
      this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
      if (tw.t >= 1) this.resetTween = null;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}
