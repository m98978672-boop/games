import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { clearCharacterCache } from "@/game/characters";
import { Effects } from "@/game/effects";
import { clearGeometryCache } from "@/game/rig";
import { grainTexture } from "@/game/textures";
import { createMaterials } from "@/game/voxel";
import type { WeaponDef } from "@/game/weapons";
import { Ambience, Atmosphere, type Weather } from "./atmosphere";
import { B, COLLIDE, blockHex } from "./blocks";
import { ModelCollision } from "./collision";
import { textureIcon } from "./blockTextures";
import { G } from "./builder";
import { Creatures } from "./creatures";
import { POIS, START, radiationAt, radiationDamage } from "./pois";
import { QuestGivers, type QuestGiver } from "./questGivers";
import { buildBarrier, buildFlyingHelicopter, buildProps, buildTexts, buildWires } from "./props";
import { Rides } from "./rides";
import { Survival, chestLoot, RECIPES, type Inventory, type ItemId, type Stations } from "./survival";
import { hotbarLayout, ITEM_NAMES } from "./items";
import { ARTIFACT, Story, type QuestDialogue, type StorySnapshot } from "./story";
import { readSurvivalSave, writeSurvivalSave } from "./survivalSave";
import { ViewModel } from "./viewmodel";
import { CHUNK, CHUNKS_X, CHUNKS_Z, D, H, W, meshChunk, shatter } from "./voxels";
import { createVoxelMaterials } from "./voxelMaterial";
import { Walker } from "./walker";
import { breathe, generateWorld, type Progress, type World } from "./worldgen";
import { ZoneSfx } from "./zoneSound";

export type Mode = "orbit" | "walk";

export interface ZoneHud {
  mode: Mode;
  x: number;
  z: number;
  /** compass heading in degrees, 0 = north */
  heading: number;
  radiation: number;
  /** index of the place the walker is in */
  place: number | null;
  /** nearby NPC that can be talked to with F */
  nearbyGiver: string | null;
  weapon: number;
  ammo: number;
  capacity: number;
  reloading: number;
  hp: number;
  kills: number;
  /** looking through a sniper scope */
  scoped: boolean;
  /** выбранный слот хотбара 0..8 (клавиши 1–9) */
  hotbar: number;
  /** станок рядом с игроком: верстак или печь/костёр */
  station: "none" | "table" | "furnace";
}

export interface ZoneEvents {
  onHud: (hud: ZoneHud) => void;
  onSelect: (index: number | null) => void;
  onMode: (mode: Mode) => void;
  /** walking is paused while the pointer is free */
  onLock: (locked: boolean) => void;
  onHurt: () => void;
  onDeath: () => void;
  onInventory: (inventory: Inventory) => void;
  onMessage: (text: string) => void;
  onStory?: (story: StorySnapshot) => void;
  onDialogue?: (dialogue: QuestDialogue | null) => void;
}

export const MAX_HP = 20;

interface ChunkMeshes {
  solid: THREE.Mesh;
  cutout: THREE.Mesh;
  water: THREE.Mesh;
}

interface Rocket {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const EMPTY = new THREE.BufferGeometry();
const OVERVIEW: [azimuth: number, elevation: number] = [-20, 42];
const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

export class Zone {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 1, 2, 2600);
  private controls: OrbitControls;
  private timer = new THREE.Timer();
  private voxelMats = createVoxelMaterials();
  private mats = createMaterials(grainTexture());
  private viewMats = createMaterials(grainTexture());
  private atmosphere: Atmosphere;
  private ambience!: Ambience;
  private effects: Effects;
  private rides!: Rides;
  private creatures!: Creatures;
  private questGivers!: QuestGivers;
  private walker!: Walker;
  private view: ViewModel;
  private sfx = new ZoneSfx();
  private survival = new Survival();
  private hotbarIndex = 0;
  /** секунда последнего выстрела игрока — стража следит, «прекратил» ли ты огонь */
  private lastPlayerShot = -1e9;
  /** после смерти столько секунд никто не атакует (экран «Вы погибли!») */
  private diedT = 0;

  /** позиции всех костров мира — для живых угольков и дымка */
  private campfires: [number, number, number][] = [];
  private emberIn = 0;
  private story = new Story();
  private dialogue: QuestDialogue | null = null;
  private artifactFound = false;
  private openedChests = new Set<string>();
  private changedBlocks = new Map<string, number>();
  private unsubscribeVoxels: (() => void) | null = null;
  private world!: World;
  private chunks: ChunkMeshes[] = [];
  private dirty = new Set<number>();
  private outer = new THREE.Group();
  private barriers: THREE.Mesh[] = [];
  private heli!: ReturnType<typeof buildFlyingHelicopter>;
  private labels: HTMLButtonElement[] = [];
  private labelWidths: number[] = [];
  private flash = new THREE.PointLight(0xffb050, 0, 14, 1.8);

  private resizer: ResizeObserver;
  private abort = new AbortController();
  private size = new THREE.Vector2(1, 1);
  private shift = new THREE.Vector2();
  private time = 0;
  private hudTimer = 0;
  private cullTimer = 0;
  private ready = false;
  private disposed = false;

  private mode: Mode = "orbit";
  private selected: number | null = null;
  private idle = true;
  private fly: { fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; t: number; dur: number } | null = null;

  // walking state
  private locked = false;
  private keys = new Set<string>();
  private look = new THREE.Vector2();
  private stick = new THREE.Vector2();
  private touchJump = false;
  private touchRun = false;
  private trigger = false;
  private aiming = false;
  private aim = 0;
  private kick = 0;
  private shake = 0;
  private hp = MAX_HP;
  private calm = 0;
  private radiationDose = 0;
  private kills = 0;
  private lastSpawn = START;
  private shadowAt = new THREE.Vector2(1e9, 1e9);
  private strideMark = 0;
  private growlIn = 3;
  private cawIn = 6;
  private rockets: Rocket[] = [];
  private pending: { at: THREE.Vector3; t: number }[] = [];
  private forward = new THREE.Vector3();
  private right = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  private constructor(
    private container: HTMLElement,
    labelLayer: HTMLElement,
    private events: ZoneEvents,
  ) {
    const touch = isTouch();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.25 : 1.6));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.autoClear = false;
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.touchAction = "none";
    container.appendChild(el);

    const big = !touch && this.renderer.capabilities.maxTextureSize >= 8192;
    this.atmosphere = new Atmosphere(this.scene, this.voxelMats.uniforms, big ? 4096 : 2048);
    this.effects = new Effects(this.scene);
    this.view = new ViewModel(this.viewMats);
    this.view.onShot = (def) => this.shoot(def);
    this.view.onEvent = (e) => {
      if (e.sfx) this.sfx.action(e.sfx);
      if (e.casings) for (let i = 0; i < e.casings.count; i++) this.ejectCasing(e.casings.kind);
    };
    this.view.onEmpty = () => this.sfx.action("click");
    this.scene.add(this.flash);

    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 900;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.zoomToCursor = true;
    this.controls.enabled = false;

    POIS.forEach((p, i) => {
      const label = document.createElement("button");
      label.type = "button";
      label.className = "zone-label";
      const icon = document.createElement("img");
      icon.src = textureIcon(p.icon);
      icon.alt = "";
      const name = document.createElement("span");
      name.textContent = p.name;
      label.append(icon, name);
      label.setAttribute("aria-label", p.name);
      label.addEventListener("click", () => this.select(i), { signal: this.abort.signal });
      labelLayer.appendChild(label);
      this.labels.push(label);
    });

    this.resize();
    this.resizer = new ResizeObserver(() => {
      if (this.size.x === container.clientWidth && this.size.y === container.clientHeight) return;
      this.resize();
      if (this.mode === "orbit" && this.ready) this.goTo(this.selected, 0);
    });
    this.resizer.observe(container);
  }

  /** resolves once the whole map is generated and meshed */
  static async create(container: HTMLElement, labelLayer: HTMLElement, events: ZoneEvents, progress: Progress, cancelled: () => boolean) {
    const zone = new Zone(container, labelLayer, events);
    try {
      await zone.build(progress, cancelled);
    } catch (e) {
      zone.dispose();
      throw e;
    }
    if (cancelled()) {
      zone.dispose();
      return null;
    }
    zone.start();
    return zone;
  }

  private async build(progress: Progress, cancelled: () => boolean) {
    this.world = await generateWorld(progress);
    this.restoreSurvival(); // сначала вернуть поставленные игроком блоки…
    this.collectCampfires(); // …и только потом собирать список костров
    this.unsubscribeVoxels = this.world.voxels.onChange((x, y, z, _oldId, id) => {
      this.changedBlocks.set(`${x},${y},${z}`, id);
      if (id === B.campfire) this.campfires.push([x, y, z]);
      else if (_oldId === B.campfire) this.campfires = this.campfires.filter(([cx, cy, cz]) => cx !== x || cy !== y || cz !== z);
    });
    for (let i = 0; i < CHUNKS_X * CHUNKS_Z; i++) {
      this.meshChunkAt(i);
      if (i % 5 === 0) {
        progress(0.45 + (i / (CHUNKS_X * CHUNKS_Z)) * 0.5, "Собираем чанки");
        await breathe();
        if (cancelled()) return;
      }
    }
    progress(0.97, "Расставляем технику");
    await breathe();

    const { builder, voxels } = this.world;
    this.ambience = new Ambience(builder);
    this.rides = new Rides(this.mats.voxel);
    const models = new ModelCollision(builder.props);
    this.creatures = new Creatures(voxels, this.mats.voxel, models);
    this.questGivers = new QuestGivers(voxels, this.mats, models);
    this.walker = new Walker(voxels, models);
    this.heli = buildFlyingHelicopter(this.mats.voxel);
    this.scene.add(
      buildProps(builder.props, this.mats.voxel),
      buildTexts(builder.texts, this.mats.voxel),
      buildWires(builder.wires),
      this.ambience.group,
      this.rides.group,
      this.creatures.group,
      this.questGivers.group,
      this.heli.group,
    );
    for (const [x, yaw] of [[191.6, 0], [201.4, Math.PI]]) {
      const arm = buildBarrier(this.mats.voxel);
      arm.position.set(x, G + 2.1, 369.5);
      arm.rotation.y = yaw;
      this.barriers.push(arm);
      this.scene.add(arm);
    }
    // plain land around the map, only visible (through the fog) while walking
    const land = new THREE.MeshLambertMaterial({ color: 0x5f7f38 });
    for (const [x, z, w, d] of [[W / 2, -500, 2400, 1000], [W / 2, D + 500, 2400, 1000], [-500, D / 2, 1000, D], [W + 500, D / 2, 1000, D]]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), land);
      plane.position.set(x, G + 0.9, z);
      this.outer.add(plane);
    }
    this.outer.visible = false;
    this.scene.add(this.outer);
  }

  private start() {
    this.ready = true;
    this.bindInput();
    this.atmosphere.setWalking(false);
    this.atmosphere.focusShadow(W / 2, D / 2, 272);
    this.renderer.shadowMap.needsUpdate = true;
    this.events.onStory?.(this.story.snapshot());
    // Initialise the orbit camera as a fallback for the optional map view.
    this.goTo(null, 0);
    (window as unknown as { __z: Zone }).__z = this; // DEBUG-HOOK
    this.timer.connect(document);
    this.renderer.setAnimationLoop((t) => this.frame(t));
    // The story has a fixed spawn. The player can open the map later, but is
    // never asked to choose a location before the first quest beat.
    this.selected = null;
    this.lastSpawn = START;
    this.walk();
  }

  /* ───────────────────────── public API ───────────────────────── */

  get map() {
    return this.world.map;
  }

  select(i: number | null) {
    if (this.mode === "walk") return;
    this.selected = i;
    this.goTo(i, 1.7);
    this.events.onSelect(i);
  }

  /** starts walking at the selected place, or at the checkpoint */
  walk() {
    const at = this.selected ?? START;
    this.closeDialogue();
    this.lastSpawn = at;
    this.mode = "walk";
    this.fly = null;
    this.controls.enabled = false;
    this.outer.visible = true;
    this.hp = MAX_HP;
    this.respawn();
    this.camera.fov = 74;
    this.camera.near = 0.08;
    this.camera.far = 1500;
    this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.atmosphere.setWalking(true);
    this.ambience.setWalking(true, this.size.y);
    this.labels.forEach((l) => (l.style.visibility = "hidden"));
    this.shadowAt.set(1e9, 1e9);
    this.sfx.unlock();
    this.events.onMode("walk");
    this.lock();
  }

  /** back to the bird's-eye view */
  leave() {
    if (this.mode === "orbit") return;
    this.closeDialogue();
    this.mode = "orbit";
    this.keys.clear();
    this.trigger = this.aiming = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.outer.visible = false;
    this.controls.enabled = true;
    this.camera.fov = 46;
    this.camera.near = 2;
    this.camera.far = 2600;
    this.camera.updateProjectionMatrix();
    this.camera.rotation.order = "XYZ";
    this.atmosphere.setWalking(false);
    this.ambience.setWalking(false, this.size.y);
    this.atmosphere.focusShadow(W / 2, D / 2, 272);
    this.renderer.shadowMap.needsUpdate = true;
    for (const c of this.chunks) c.solid.visible = c.cutout.visible = c.water.visible = true;
    // rise from where the walker stood
    const eye = this.walker.eye(new THREE.Vector3());
    this.controls.target.copy(eye);
    this.camera.position.copy(eye).add(new THREE.Vector3(0, 14, 16));
    this.events.onMode("orbit");
    this.goTo(this.selected, 2.2);
  }

  /** must be called from a click: browsers only allow it then */
  lock() {
    this.sfx.unlock();
    if (isTouch()) {
      this.locked = true;
      this.events.onLock(true);
      return;
    }
    const el = this.renderer.domElement;
    const request = () => el.requestPointerLock() as unknown as Promise<void> | undefined;
    request()?.catch?.(() => {
      // Chrome запрещает перехватывать курсор сразу после выхода по Esc
      // (пауза ~1.25 с) — без повтора игрок застревал на оверлее «Идти».
      window.setTimeout(() => {
        if (this.mode !== "walk" || document.pointerLockElement === el) return;
        request()?.catch?.(() => this.events.onLock(false));
      }, 1300);
    });
  }

  setWeather(w: Weather) {
    this.atmosphere.setWeather(w);
  }

  setSound(on: boolean) {
    this.sfx.enabled = on;
  }

  getInventory() {
    return this.survival.snapshot();
  }

  getStory() {
    return this.story.snapshot();
  }

  closeDialogue() {
    this.dialogue = null;
    this.events.onDialogue?.(null);
  }

  private persistSurvival() {
    if (!this.world) return;
    const blocks: number[] = [];
    for (const [key, id] of this.changedBlocks) {
      const [x, y, z] = key.split(",").map(Number);
      blocks.push(x, y, z, id);
    }
    writeSurvivalSave({ inventory: this.survival.snapshot(), openedChests: [...this.openedChests], blocks, story: this.story.snapshot() });
  }

  private restoreSurvival() {
    const saved = readSurvivalSave();
    if (!saved) return;
    for (const [item, count] of Object.entries(saved.inventory)) {
      if (count !== undefined) this.survival.inventory[item as ItemId] = count;
    }
    // Apply player/explosion edits before the initial chunk meshes are built.
    for (let i = 0; i + 3 < saved.blocks.length; i += 4) {
      const [x, y, z, id] = saved.blocks.slice(i, i + 4);
      if (!this.world.voxels.inside(x, z) || y < 0 || y >= H || id >= 255) continue;
      this.changedBlocks.set(`${x},${y},${z}`, id);
      this.world.voxels.set(x, y, z, id);
    }
    let removed = false;
    for (const key of saved.openedChests) {
      const [x, y, z] = key.split(",").map(Number);
      if (!this.world.voxels.inside(x, z) || y < 0 || y >= H) continue;
      this.openedChests.add(key);
      if (this.world.voxels.get(x, y, z) !== B.chest) continue;
      this.world.voxels.set(x, y, z, 0);
      this.changedBlocks.set(key, 0);
      removed = true;
    }
    this.story.restore(saved.story ?? { step: 0, completed: false });
    const story = this.story.snapshot();
    this.artifactFound = story.step === 2 || story.step === 3;
    if (this.artifactFound) this.survival.inventory.artifact = 1;
    else this.survival.inventory.artifact = 0;
    // Restore the quest prop if an older save removed it before the objective.
    if (story.step <= 1) {
      let y = this.world.voxels.top(ARTIFACT.x, ARTIFACT.z);
      if (this.world.voxels.get(ARTIFACT.x, y, ARTIFACT.z) === B.corium) y--;
      if (y >= 0) this.world.voxels.set(ARTIFACT.x, y + 1, ARTIFACT.z, B.corium);
    }
    if (removed || saved.blocks.length) this.world.voxels.computeLight();
  }

  /** Один проход по миру при сборке: все костры — природные и поставленные. */
  private collectCampfires() {
    const { voxels } = this.world;
    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        for (let y = 0; y < H; y++) {
          if (voxels.get(x, y, z) === B.campfire) this.campfires.push([x, y, z]);
        }
      }
    }
  }

  /** Живой огонь: искры и редкий дымок над ближайшими кострами. */
  private updateCampfires(dt: number) {
    this.emberIn -= dt;
    if (this.emberIn > 0) return;
    this.emberIn = 0.1;
    const at = this.mode === "walk" ? this.walker.pos : this.camera.position;
    for (const [x, y, z] of this.campfires) {
      const dx = x + 0.5 - at.x;
      const dz = z + 0.5 - at.z;
      if (dx * dx + dz * dz > 289) continue; // 17 м
      if (this.world.voxels.get(x, y, z) !== B.campfire) continue; // костёр сломали — искры не врут
      const base = new THREE.Vector3(
        x + 0.5 + (Math.random() - 0.5) * 0.4,
        y + 0.5,
        z + 0.5 + (Math.random() - 0.5) * 0.4,
      );
      const up = new THREE.Vector3((Math.random() - 0.5) * 0.4, 1, (Math.random() - 0.5) * 0.4).normalize();
      this.effects.flame(base, up, 2, 1.4);
      if (Math.random() < 0.16) this.effects.smoke(base.clone().add(new THREE.Vector3(0, 0.35, 0)), 1, 0.6);
    }
  }

  /** Какие станки есть рядом с игроком: верстак (B.crafting) и печь/костёр (B.campfire). */
  private nearStations(): Stations {
    const p = this.mode === "walk" ? this.walker.pos : this.controls.target;
    const stations: Stations = { table: false, furnace: false };
    const x0 = Math.floor(p.x) - 4;
    const x1 = Math.floor(p.x) + 4;
    const z0 = Math.floor(p.z) - 4;
    const z1 = Math.floor(p.z) + 4;
    const y0 = Math.max(0, Math.floor(p.y) - 3);
    const y1 = Math.min(H - 1, Math.floor(p.y) + 3);
    for (let x = x0; x <= x1 && !(stations.table && stations.furnace); x++) {
      for (let z = z0; z <= z1 && !(stations.table && stations.furnace); z++) {
        if (!this.world.voxels.inside(x, z)) continue;
        for (let y = y0; y <= y1; y++) {
          const id = this.world.voxels.get(x, y, z);
          if (id === B.crafting) stations.table = true;
          else if (id === B.campfire) stations.furnace = true;
        }
      }
    }
    return stations;
  }

  /** Слот хотбара 0..8: клавиши 1–9 и клик по слоту. */
  selectHotbar(i: number) {
    this.hotbarIndex = Math.max(0, Math.min(8, i));
    this.sfx.action("click");
    const layout = hotbarLayout(this.survival.snapshot());
    const held = layout[this.hotbarIndex];
    this.events.onMessage(held ? `${ITEM_NAMES[held]} — слот ${this.hotbarIndex + 1}` : `Слот ${this.hotbarIndex + 1} пуст`);
    this.report();
  }

  craft(id: string) {
    const recipe = RECIPES.find((r) => r.id === id);
    const stations = this.nearStations();
    const block = recipe ? this.survival.craftBlock(recipe, stations) : "materials";
    const done = this.survival.craft(id, stations);
    if (done) {
      this.persistSurvival();
      this.events.onInventory(this.getInventory());
      this.events.onMessage("Крафт выполнен");
      this.sfx.action("click");
    } else if (block === "station") {
      this.events.onMessage(recipe?.station === "table" ? "Нужен верстак рядом" : "Нужна печь или костёр рядом");
    } else this.events.onMessage("Не хватает ресурсов");
    return done;
  }

  useItem(item: ItemId) {
    if (item === "medkit" || item === "cookedFood") {
      if (this.survival.count(item) < 1 || this.hp >= MAX_HP) {
        this.events.onMessage(item === "medkit" ? "Аптечка не нужна" : "Еды нет или здоровье полное");
        return false;
      }
      this.survival.inventory[item] = this.survival.count(item) - 1;
      this.hp = Math.min(MAX_HP, this.hp + (item === "medkit" ? 6 : 3));
      this.persistSurvival();
      this.events.onInventory(this.getInventory());
      this.events.onMessage(item === "medkit" ? "Здоровье восстановлено" : "Поел");
      return true;
    }
    if (item !== "campfire" && item !== "chest" && item !== "cactus") return false;
    if (this.survival.count(item) < 1) return false;
    const tx = Math.floor(this.camera.position.x + this.forward.x * 2);
    const ty = Math.floor(this.camera.position.y + this.forward.y * 2);
    const tz = Math.floor(this.camera.position.z + this.forward.z * 2);
    if (
      !this.world.voxels.inside(tx, tz) || ty < 0 || ty >= H ||
      this.world.voxels.get(tx, ty, tz) !== 0 ||
      !COLLIDE[this.world.voxels.get(tx, ty - 1, tz)] ||
      Math.hypot(tx + 0.5 - this.walker.pos.x, tz + 0.5 - this.walker.pos.z) < 0.8
    ) {
      this.events.onMessage("Здесь нельзя поставить предмет: нужна опора");
      return false;
    }
    this.world.voxels.set(tx, ty, tz, item === "campfire" ? B.campfire : item === "chest" ? B.chest : B.cactus);
    this.survival.inventory[item] = this.survival.count(item) - 1;
    this.touchChunks(tx - 1, tz - 1, tx + 1, tz + 1);
    this.persistSurvival();
    this.events.onInventory(this.getInventory());
    this.events.onMessage("Предмет поставлен");
    return true;
  }

  /** F: open a chest, cook at a fire, use a workbench, or mine a block. */
  interact() {
    if (this.mode !== "walk" || this.dialogue) return;
    const giver = this.questGivers.nearest(this.walker.pos);
    if (giver) {
      this.talkTo(giver);
      return;
    }
    const hit = this.world.voxels.raycast(this.camera.position, this.forward, 4.5);
    if (!hit) {
      this.events.onMessage("Ничего не найдено");
      return;
    }
    if (hit.id === B.chest) {
      this.lootChest(hit.x, hit.y, hit.z);
      return;
    }
    if (hit.id === B.campfire) {
      if (this.survival.cook()) {
        this.persistSurvival();
        this.events.onInventory(this.getInventory());
        this.events.onMessage("Еда приготовлена на костре");
      } else this.events.onMessage("Нужны консервы");
      return;
    }
    if (hit.id === B.crafting) {
      this.events.onMessage("Верстак: открой рюкзак клавишей I");
      return;
    }
    this.mine(hit.x, hit.y, hit.z, hit.id);
  }

  private talkTo(giver: QuestGiver) {
    const step = this.story.current;
    let text = giver.dialogue;
    if (step?.kind === "talk" && step.target === giver.id) {
      if (step.id === "return" && !this.artifactFound) {
        text = "Сначала принеси артефакт из Рыжего леса. Без него разговор закончить нельзя.";
      } else if (this.story.talk(giver.id)) {
        if (step.id === "return") {
          this.artifactFound = false;
          this.survival.inventory.artifact = Math.max(0, this.survival.count("artifact") - 1);
          this.survival.add("ammo", 12);
          this.survival.add("medkit", 1);
          text = "Готово. Артефакт принят, награда в твоём рюкзаке. Зона ещё подаст нам сигнал.";
        } else {
          const next = this.story.current;
          text = step.id === "briefing"
            ? `Хорошо. ${next?.text ?? ""}`
            : step.id === "ranger"
              ? `Понял. ${next?.text ?? ""}`
              : text;
        }
        this.afterStoryChange(step.id === "return" ? "Миссия выполнена: артефакт передан, награда в рюкзаке" : `Цель обновлена: ${this.story.current?.title ?? "маршрут завершён"}`);
      }
    } else if (step?.kind === "talk") {
      text = `Сейчас твоя цель: ${step.title}. ${step.text}`;
    }
    this.trigger = this.aiming = false;
    this.dialogue = { name: giver.name, text };
    this.events.onDialogue?.(this.dialogue);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private lootChest(x: number, y: number, z: number, remove = true) {
    const key = `${x},${y},${z}`;
    if (this.openedChests.has(key)) return;
    this.openedChests.add(key);
    const loot = chestLoot(x, z);
    for (const [item, count] of Object.entries(loot)) if (count) this.survival.add(item as ItemId, count);
    if (remove) {
      this.world.voxels.set(x, y, z, 0);
      this.touchChunks(x - 1, z - 1, x + 1, z + 1);
    }
    this.persistSurvival();
    this.events.onInventory(this.getInventory());
    this.events.onMessage("Ящик открыт: добыча в рюкзаке");
    this.sfx.glass();
  }

  private mine(x: number, y: number, z: number, id: number) {
    if (id === B.bedrock || id === B.water) return;
    if (id === B.corium && x === ARTIFACT.x && z === ARTIFACT.z) {
      this.events.onMessage("Артефакт нельзя добыть обычным способом — подойдите ближе");
      return;
    }
    let drop: ItemId | null = null;
    if ([B.oakLog, B.birchLog, B.pineLog, B.deadLog, B.planks, B.planksOld, B.planksDark].includes(id)) drop = "wood";
    else if (id === B.cactus) drop = "cactus";
    else if ([B.oakLeaves, B.birchLeaves, B.spruceLeaves, B.pineLeaves, B.redLeaves, B.tallGrass, B.wormwood].includes(id)) drop = "fiber";
    else if ([B.stone, B.gravel, B.concrete, B.concreteDark, B.brick].includes(id)) drop = "stone";
    else if (id === B.sand) drop = "sand";
    else if (id === B.oreIron) drop = "iron_ore";
    else if (id === B.barrel || id === B.rust || id === B.metalRust) drop = "scrap";
    this.world.voxels.set(x, y, z, 0);
    if (drop) this.survival.add(drop);
    this.touchChunks(x - 1, z - 1, x + 1, z + 1);
    this.effects.impact(new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5), [blockHex(id)], 5, y);
    this.persistSurvival();
    this.events.onInventory(this.getInventory());
    this.events.onMessage(drop ? `Добыто: ${ITEM_NAMES[drop]}` : "Блок убран");
    this.sfx.step(true);
  }

  weapon(i: number) {
    this.view.select(i);
    this.sfx.action("click");
  }

  reload() {
    this.view.reload();
  }

  touchMove(x: number, y: number) {
    this.stick.set(x, y);
    this.touchRun = Math.hypot(x, y) > 0.92;
  }

  touchLook(dx: number, dy: number) {
    this.look.x += dx * 2.2;
    this.look.y += dy * 2.2;
  }

  touchPress(what: "jump" | "fire", on: boolean) {
    if (what === "jump") this.touchJump = on;
    else this.trigger = on;
  }

  dispose() {
    if (this.disposed) return;
    this.persistSurvival();
    this.disposed = true;
    this.unsubscribeVoxels?.();
    this.unsubscribeVoxels = null;
    this.renderer.setAnimationLoop(null);
    this.abort.abort();
    this.resizer.disconnect();
    this.controls.dispose();
    this.timer.dispose();
    this.sfx.dispose();
    if (document.pointerLockElement) document.exitPointerLock();
    this.labels.forEach((l) => l.remove());
    for (const scene of [this.scene, this.view.scene]) {
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry && mesh.geometry !== EMPTY) mesh.geometry.dispose();
        const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        list.forEach((m) => m.dispose());
      });
    }
    this.voxelMats.dispose();
    this.atmosphere.dispose();
    clearGeometryCache();
    clearCharacterCache();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /* ───────────────────────── chunks ───────────────────────── */

  private meshChunkAt(i: number) {
    const cx = i % CHUNKS_X;
    const cz = Math.floor(i / CHUNKS_X);
    const geo = meshChunk(this.world.voxels, cx, cz);
    const sphere = new THREE.Sphere(new THREE.Vector3((cx + 0.5) * CHUNK, 46, (cz + 0.5) * CHUNK), 54);
    let c = this.chunks[i];
    if (!c) {
      const make = (material: THREE.Material) => {
        const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(EMPTY, material);
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        return mesh;
      };
      c = { solid: make(this.voxelMats.solid), cutout: make(this.voxelMats.cutout), water: make(this.voxelMats.water) };
      c.solid.castShadow = c.cutout.castShadow = true;
      c.cutout.customDepthMaterial = this.voxelMats.cutoutDepth;
      c.water.renderOrder = 2;
      this.chunks[i] = c;
    }
    for (const key of ["solid", "cutout", "water"] as const) {
      const mesh = c[key];
      if (mesh.geometry !== EMPTY) mesh.geometry.dispose();
      const g = geo[key];
      if (g) g.boundingSphere = sphere;
      mesh.geometry = g ?? EMPTY;
    }
  }

  private touchChunks(x0: number, z0: number, x1: number, z1: number) {
    for (let cz = Math.max(0, Math.floor(z0 / CHUNK)); cz <= Math.min(CHUNKS_Z - 1, Math.floor(z1 / CHUNK)); cz++) {
      for (let cx = Math.max(0, Math.floor(x0 / CHUNK)); cx <= Math.min(CHUNKS_X - 1, Math.floor(x1 / CHUNK)); cx++) this.dirty.add(cz * CHUNKS_X + cx);
    }
  }

  /** hides chunks that are lost in the fog anyway */
  private cullChunks() {
    const reach = this.atmosphere.range + 34;
    const { x, z } = this.camera.position;
    this.chunks.forEach((c, i) => {
      const dx = ((i % CHUNKS_X) + 0.5) * CHUNK - x;
      const dz = (Math.floor(i / CHUNKS_X) + 0.5) * CHUNK - z;
      c.solid.visible = c.cutout.visible = c.water.visible = Math.hypot(dx, dz) < reach;
    });
  }

  /* ───────────────────────── orbit camera ───────────────────────── */

  /** part of the screen covered by the HUD */
  private insets() {
    const wide = this.size.x >= 1000;
    return wide
      ? { left: 292, top: 50, bottom: this.selected === null ? 70 : 20 }
      : { left: 0, top: 96, bottom: Math.min(300, this.size.y * 0.36) };
  }

  private poseFor(i: number | null) {
    const ins = this.insets();
    const freeW = Math.max(200, this.size.x - ins.left);
    const freeH = Math.max(180, this.size.y - ins.top - ins.bottom);
    const tanV = Math.tan(THREE.MathUtils.degToRad(46 / 2)) * (freeH / this.size.y);
    const tanH = Math.tan(THREE.MathUtils.degToRad(46 / 2)) * (freeW / this.size.y);
    const [az, el] = (i === null ? OVERVIEW : POIS[i].view).map((d) => (d * Math.PI) / 180);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const target = i === null ? new THREE.Vector3(W / 2, 18, D / 2 + 8) : new THREE.Vector3(...POIS[i].target);
    let dist: number;
    if (i === null) {
      // smallest distance at which every corner of the map fits the free area
      const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
      const up = new THREE.Vector3().crossVectors(dir, right);
      dist = 0;
      for (const x of [0, W]) for (const y of [0, 60]) for (const z of [0, D]) {
        const r = new THREE.Vector3(x, y, z).sub(target);
        const depth = r.dot(dir);
        dist = Math.max(dist, Math.abs(r.dot(right)) / tanH + depth, Math.abs(r.dot(up)) / tanV + depth);
      }
      dist *= this.size.x < this.size.y ? 0.8 : 0.84;
    } else {
      dist = (POIS[i].view[2] * 0.42) / Math.min(tanV * 1.15, tanH * 0.78);
    }
    return { target, pos: target.clone().addScaledVector(dir, Math.min(dist, 890)) };
  }

  private goTo(i: number | null, dur: number) {
    const { target, pos } = this.poseFor(i);
    this.idle = true;
    if (dur <= 0) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.fly = null;
      return;
    }
    this.fly = { fromPos: this.camera.position.clone(), toPos: pos, fromTarget: this.controls.target.clone(), toTarget: target, t: 0, dur };
  }

  private updateOrbit(dt: number) {
    const { camera, controls } = this;
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      camera.position.lerpVectors(f.fromPos, f.toPos, k);
      // hop over buildings when travelling between places
      camera.position.y += Math.sin(k * Math.PI) * Math.min(90, f.fromPos.distanceTo(f.toPos) * 0.16);
      controls.target.lerpVectors(f.fromTarget, f.toTarget, k);
      if (f.t >= 1) this.fly = null;
    } else if (this.idle) {
      const offset = this.tmp.copy(camera.position).sub(controls.target);
      offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * (this.selected === null ? 0.018 : 0.03));
      camera.position.copy(controls.target).add(offset);
    }
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, 0, W);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 4, 90);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, 0, D);
    controls.update(dt);
    camera.position.y = Math.max(camera.position.y, G + 3);

    const ins = this.insets();
    const k = 1 - Math.exp(-dt * 5);
    this.shift.x += (-ins.left / 2 - this.shift.x) * k;
    this.shift.y += ((ins.bottom - ins.top) / 2 - this.shift.y) * k;
    camera.setViewOffset(this.size.x, this.size.y, this.shift.x, this.shift.y, this.size.x, this.size.y);
    camera.updateMatrixWorld();
    this.placeLabels();
  }

  private placeLabels() {
    const compact = this.size.x < 700;
    const left = this.insets().left;
    const taken: [x: number, y: number, w: number][] = [];
    const items = POIS.map((p, i) => {
      const v = new THREE.Vector3(p.target[0], p.label, p.target[2]).project(this.camera);
      const el = this.labels[i];
      el.classList.toggle("zone-label-compact", compact);
      const w = compact ? 26 : (this.labelWidths[i] ||= el.offsetWidth);
      return { el, z: v.z, w, x: ((v.x + 1) / 2) * this.size.x, y: ((1 - v.y) / 2) * this.size.y, on: v.z < 1 && i !== this.selected };
    }).sort((a, b) => a.z - b.z);
    for (const it of items) {
      const visible = it.on && it.x - it.w / 2 > left && it.x + it.w / 2 < this.size.x && it.y > 74 && it.y < this.size.y;
      it.el.style.visibility = visible ? "visible" : "hidden";
      if (!visible) continue;
      let y = it.y;
      for (let k = 0; k < 6 && taken.some(([tx, ty, tw]) => Math.abs(tx - it.x) < (tw + it.w) / 2 + 3 && Math.abs(ty - y) < 27); k++) y -= 9;
      taken.push([it.x, y, it.w]);
      it.el.style.transform = `translate(${it.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  /* ───────────────────────── walking ───────────────────────── */

  private respawn() {
    const [x, z, heading] = POIS[this.lastSpawn].spawn;
    this.walker.spawn(x, z, heading);
    this.calm = 0;
    this.radiationDose = 0;
    this.hp = MAX_HP;
    this.kick = 0;
  }

  private hurt(damage: number): boolean {
    this.hp = Math.max(0, this.hp - damage);
    this.calm = 0;
    this.shake = Math.max(this.shake, 0.1);
    this.sfx.ouch();
    this.events.onHurt();
    if (this.hp > 0) return false;
    this.hp = MAX_HP;
    // Пока на экране «Вы погибли!» стража не добивает, а после — опускает оружие.
    this.diedT = 2.8;
    this.creatures.standDown();
    this.events.onDeath();
    this.respawn();
    return true;
  }

  private updateWalk(dt: number) {
    const { walker, camera, keys } = this;
    const active = this.locked;
    const zoom = this.view.def.optic === true ? 4 : 1.12;
    this.aim += ((this.aiming && active && !this.view.reloading ? 1 : 0) - this.aim) * Math.min(1, dt * 11);
    const fov = 74 / (1 + (zoom - 1) * this.aim);

    const turn = active ? 0.0021 * (fov / 74) : 0;
    walker.yaw -= this.look.x * turn;
    walker.pitch = THREE.MathUtils.clamp(walker.pitch - this.look.y * turn, -1.54, 1.54);
    const axis = (plus: string[], minus: string[]) => (plus.some((k) => keys.has(k)) ? 1 : 0) - (minus.some((k) => keys.has(k)) ? 1 : 0);
    const fwd = active ? axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]) - this.stick.y : 0;
    const side = active ? axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]) + this.stick.x : 0;
    const run = keys.has("ShiftLeft") || keys.has("ShiftRight") || this.touchRun;
    walker.update(dt, fwd, side, active && (keys.has("Space") || this.touchJump), run && this.aim < 0.5);

    this.kick *= Math.exp(-dt * 7);
    this.shake *= Math.exp(-dt * 5);
    walker.eye(camera.position);
    camera.rotation.order = "YXZ";
    camera.rotation.set(
      walker.pitch + this.kick + (Math.random() - 0.5) * this.shake,
      walker.yaw + (Math.random() - 0.5) * this.shake,
      0,
    );
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.getWorldDirection(this.forward);
    this.right.crossVectors(this.forward, THREE.Object3D.DEFAULT_UP).normalize();

    const light = this.world.voxels.brightness(camera.position.x, camera.position.y, camera.position.z);
    const day = 1 - this.atmosphere.darkness * 0.55;
    this.view.update(dt, active && this.trigger, this.look, walker.bob, walker.travelled, this.aim, light * day);
    this.look.set(0, 0);

    // footsteps
    if (walker.travelled - this.strideMark > (run ? 2.3 : 1.65)) {
      this.strideMark = walker.travelled;
      const id = this.world.voxels.get(Math.floor(walker.pos.x), Math.floor(walker.pos.y - 0.5), Math.floor(walker.pos.z));
      this.sfx.step(id === B.grass || id === B.dead || id === B.podzol || id === B.moss || id === B.farm);
    }

    // A campfire is the safe zone: radiation pauses and normal regeneration
    // resumes next to it. The fire is not a weapon or an explosion trigger.
    let warm = false;
    const wx = Math.floor(walker.pos.x), wz = Math.floor(walker.pos.z);
    for (let dy = -2; dy <= 1; dy++) for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      if (this.world.voxels.get(wx + dx, Math.floor(walker.pos.y - 1) + dy, wz + dz) === B.campfire && dx * dx + dz * dz <= 16) warm = true;
    }
    if (warm && this.hp < MAX_HP && !active) this.hp = Math.min(MAX_HP, this.hp + dt * 1.6);

    // Geiger counter and real background dose. The counter used to be only a
    // visual effect; now a dangerous field also removes HP and can kill.
    const dose = warm ? 0 : radiationAt(walker.pos.x, walker.pos.z);
    if (Math.random() < dt * 0.9 * Math.sqrt(dose / 0.12)) this.sfx.geiger();

    const doseDamage = active ? radiationDamage(dose, dt) : 0;
    if (!active) this.radiationDose = 0;
    else if (doseDamage > 0) {
      this.calm = 0;
      this.radiationDose += doseDamage;
      // Apply whole HP ticks so the hurt flash and sound do not fire every
      // frame. At the reactor this becomes a quick death; hot spots are slower.
      if (this.radiationDose >= 1) {
        const amount = Math.floor(this.radiationDose);
        this.radiationDose -= amount;
        if (this.hurt(amount)) return;
      }
    } else {
      this.radiationDose = 0;
      this.calm += dt;
      if (this.calm > 5) this.hp = Math.min(MAX_HP, this.hp + dt * 1.6);
    }
    this.growlIn -= dt;
    if (this.growlIn < 0) {
      this.growlIn = 3 + Math.random() * 5;
      if (this.creatures.list.some((c) => c.info.hostile && !c.dead && c.pos.distanceTo(walker.pos) < 20)) this.sfx.growl();
    }

    // the sharp shadow map follows the walker in coarse steps
    const sx = Math.round(walker.pos.x / 24) * 24;
    const sz = Math.round(walker.pos.z / 24) * 24;
    if (sx !== this.shadowAt.x || sz !== this.shadowAt.y) {
      this.shadowAt.set(sx, sz);
      this.atmosphere.focusShadow(sx, sz, 96);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.cullTimer -= dt;
    if (this.cullTimer <= 0) {
      this.cullTimer = 0.3;
      this.cullChunks();
    }
  }

  private muzzle(out: THREE.Vector3) {
    const aside = 0.2 * (1 - this.aim);
    return out.copy(this.camera.position).addScaledVector(this.forward, 1.1).addScaledVector(this.right, aside).addScaledVector(THREE.Object3D.DEFAULT_UP, -0.16);
  }

  private ejectCasing(kind: "brass" | "shell" | "big") {
    const pos = this.camera.position.clone().addScaledVector(this.forward, 0.55).addScaledVector(this.right, 0.28);
    pos.y -= 0.16;
    const vel = this.right.clone().multiplyScalar(1.7).addScaledVector(THREE.Object3D.DEFAULT_UP, 2);
    this.effects.casing(pos, vel, this.walker.pos.y, kind, 0.42);
    this.sfx.casing();
  }

  private shoot(def: WeaponDef) {
    this.lastPlayerShot = this.time;
    const f = def.fire;
    this.sfx.shot(def.sound);
    const punch = { magnum: 0.035, shotgun: 0.045, sniper: 0.05, heavy: 0.016, rifle: 0.011, pistol: 0.014, smg: 0.007, mg: 0.008, minigun: 0.004, rocket: 0.03 }[def.sound];
    this.kick += punch * (1 - this.aim * 0.4);
    const from = this.muzzle(new THREE.Vector3());
    this.flash.position.copy(from);
    this.flash.intensity = def.sound === "shotgun" || def.sound === "sniper" ? 26 : 13;
    if (f.mode === "semi" || f.mode === "auto" || f.mode === "minigun") this.ejectCasing(def.sound === "shotgun" ? "shell" : "brass");

    if (f.mode === "rocket") {
      const part = this.view.scene.getObjectByName("rocket") as THREE.Mesh;
      const mesh = new THREE.Mesh(part.geometry, this.mats.voxel);
      mesh.scale.setScalar(0.36);
      mesh.position.copy(from);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), this.forward);
      this.scene.add(mesh);
      this.rockets.push({ mesh, vel: this.forward.clone().multiplyScalar(38), life: 5 });
      this.effects.smoke(from, 8, 1, this.forward.clone().negate());
      return;
    }

    const pellets = f.pellets ?? 1;
    const spread = (pellets > 1 ? 0.075 : f.spread * 0.055) * (1 - this.aim * 0.7);
    const origin = this.camera.position;
    for (let i = 0; i < pellets; i++) {
      const dir = this.forward
        .clone()
        .addScaledVector(this.right, (Math.random() - 0.5) * 2 * spread * Math.random())
        .addScaledVector(THREE.Object3D.DEFAULT_UP, (Math.random() - 0.5) * 2 * spread * Math.random())
        .normalize();
      this.bullet(def, origin, dir, from, i);
    }
  }

  private bullet(def: WeaponDef, origin: THREE.Vector3, dir: THREE.Vector3, from: THREE.Vector3, i: number) {
    const { voxels } = this.world;
    const block = voxels.raycast(origin, dir, 240);
    const prey = this.creatures.raycast(origin, dir, block?.dist ?? 240);
    const dist = prey?.dist ?? block?.dist ?? 240;
    const end = origin.clone().addScaledVector(dir, dist);
    if (i < 4) this.effects.tracer(from, end, 0xffe39a, def.sound === "sniper" ? 0.1 : 0.06, 190);

    if (prey) {
      const c = prey.creature;
      this.effects.impact(end, c.info.colors, 5, c.pos.y);
      if (c.hit(def.fire.damage, this.walker.pos)) {
        this.kills++;
        this.effects.poof(c.center(new THREE.Vector3()));
        this.sfx.hurt(true);
      } else if (i === 0) this.sfx.hurt(false);
      return;
    }
    if (!block) return;
    end.addScaledVector(dir, -0.06);
    this.effects.impact(end, [blockHex(block.id)], def.fire.pellets ? 2 : 5, voxels.floor(end.x, end.z, end.y));
    if (block.id === B.chest) {
      this.explode(new THREE.Vector3(block.x + 0.5, block.y + 0.5, block.z + 0.5), 2.8);
      return;
    }
    if (block.id === B.barrel) {
      this.pending.push({ at: new THREE.Vector3(block.x + 0.5, block.y + 0.5, block.z + 0.5), t: 0.05 });
      return;
    }
    const next = shatter(block.id);
    if (next >= 0) {
      voxels.set(block.x, block.y, block.z, next);
      this.touchChunks(block.x - 1, block.z - 1, block.x + 1, block.z + 1);
      this.persistSurvival();
      this.sfx.glass();
    }
  }

  /** carves a crater, throws debris, relights and remeshes the surroundings */
  private explode(at: THREE.Vector3, radius: number) {
    const { voxels } = this.world;
    const r = Math.ceil(radius) + 1;
    const [cx, cy, cz] = [Math.floor(at.x), Math.floor(at.y), Math.floor(at.z)];
    const debris: string[] = [];
    for (let y = cy - r; y <= cy + r; y++) {
      for (let z = cz - r; z <= cz + r; z++) {
        for (let x = cx - r; x <= cx + r; x++) {
          const id = voxels.get(x, y, z);
          if (!id || y < 2 || id === B.water || id === B.bedrock) continue;
          const d = Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y, z + 0.5 - at.z);
          if (d > radius * (0.76 + Math.random() * 0.36)) continue;
          if (id === B.chest) this.lootChest(x, y, z, false);
          if (id === B.barrel && d > 0.9) this.pending.push({ at: new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5), t: 0.12 + Math.random() * 0.25 });
          else voxels.set(x, y, z, 0);
          if (debris.length < 24) debris.push(blockHex(id));
        }
      }
    }
    const floor = voxels.floor(at.x, at.z, at.y + 1);
    this.effects.explosion(at, floor);
    if (debris.length) this.effects.impact(at, debris, 46, floor);
    voxels.computeLight(cx - r - 15, cz - r - 15, cx + r + 15, cz + r + 15);
    this.touchChunks(cx - r - 15, cz - r - 15, cx + r + 15, cz + r + 15);
    this.renderer.shadowMap.needsUpdate = true;

    const c = new THREE.Vector3();
    for (const mob of this.creatures.list) {
      const d = mob.center(c).distanceTo(at);
      if (mob.dead || d > radius * 2.4) continue;
      if (mob.hit(46 * (1 - d / (radius * 2.6)), at)) {
        this.kills++;
        this.effects.poof(c);
      }
    }
    const d = this.walker.eye(c).distanceTo(at);
    this.shake = Math.max(this.shake, Math.min(0.09, 1.1 / (d + 6)));
    if (d < radius * 1.9) {
      const push = this.walker.pos.clone().sub(at).normalize().multiplyScalar(9);
      this.walker.vel.add(push.setY(Math.abs(push.y) + 4));
      this.hurt(Math.round(13 * (1 - d / (radius * 2.2))));
    }
    this.flash.position.copy(at);
    this.flash.intensity = 90;
    this.sfx.explosion();
    this.persistSurvival();
  }

  private updateRockets(dt: number) {
    this.rockets = this.rockets.filter((r) => {
      const speed = r.vel.length();
      const dir = this.tmp.copy(r.vel).divideScalar(speed);
      const reach = speed * dt + 0.2;
      const block = this.world.voxels.raycast(r.mesh.position, dir, reach);
      const prey = this.creatures.raycast(r.mesh.position, dir, block?.dist ?? reach);
      r.life -= dt;
      if (block || prey || r.life <= 0) {
        const at = r.mesh.position.clone().addScaledVector(dir, prey?.dist ?? block?.dist ?? 0);
        this.scene.remove(r.mesh);
        this.explode(at, 3.6);
        return false;
      }
      r.vel.y -= 2.4 * dt;
      r.mesh.position.addScaledVector(r.vel, dt);
      r.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      r.mesh.rotateX(this.time * 9);
      const tail = r.mesh.position.clone().addScaledVector(dir, -0.4);
      this.effects.flame(tail, dir.clone().negate(), 2, 3);
      this.effects.smoke(tail, 1, 1);
      return true;
    });
    if (!this.pending.length) return;
    const due = this.pending.filter((p) => (p.t -= dt) <= 0);
    this.pending = this.pending.filter((p) => p.t > 0);
    for (const p of due) {
      if (this.world.voxels.get(Math.floor(p.at.x), Math.floor(p.at.y), Math.floor(p.at.z)) === B.barrel) this.explode(p.at, 3);
    }
  }

  /* ───────────────────────── input ───────────────────────── */

  private bindInput() {
    const el = this.renderer.domElement;
    const { signal } = this.abort;
    const touched = () => {
      if (this.mode !== "orbit") return;
      this.idle = false;
      this.fly = null;
    };
    el.addEventListener(
      "pointerdown",
      (e) => {
        this.sfx.unlock();
        touched();
        if (this.mode !== "walk" || e.pointerType === "touch") return;
        if (!this.locked) this.lock();
        else if (e.button === 0) this.trigger = true;
        else if (e.button === 2) this.aiming = true;
      },
      { signal },
    );
    // Pointer Events do not emit another pointerdown for a second mouse
    // button while one is held (notably left fire + right aim). Mouse events
    // fill that gap without changing touch handling.
    el.addEventListener(
      "mousedown",
      (e) => {
        if (this.mode !== "walk" || !this.locked) return;
        if (e.button === 0) this.trigger = true;
        else if (e.button === 2) this.aiming = true;
      },
      { signal },
    );
    const releaseMouse = (e: MouseEvent) => {
      if (e.button === 0) this.trigger = false;
      if (e.button === 2) this.aiming = false;
    };
    window.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "touch") releaseMouse(e);
    }, { signal });
    window.addEventListener("mouseup", releaseMouse, { signal });
    el.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    el.addEventListener(
      "wheel",
      (e) => {
        touched();
        if (this.mode === "walk" && this.locked) this.weapon(this.view.index + (e.deltaY > 0 ? 1 : -1));
      },
      { signal, passive: true },
    );
    window.addEventListener(
      "mousemove",
      (e) => {
        if (this.mode !== "walk" || document.pointerLockElement !== el) return;
        this.look.x += THREE.MathUtils.clamp(e.movementX, -220, 220);
        this.look.y += THREE.MathUtils.clamp(e.movementY, -220, 220);
      },
      { signal },
    );
    document.addEventListener(
      "pointerlockchange",
      () => {
        this.locked = document.pointerLockElement === el;
        if (!this.locked) {
          this.keys.clear();
          this.trigger = this.aiming = false;
        }
        if (this.mode === "walk") this.events.onLock(this.locked);
      },
      { signal },
    );
    window.addEventListener(
      "keydown",
      (e) => {
        this.sfx.unlock();
        if (this.mode !== "walk" || !this.locked || e.ctrlKey || e.metaKey || e.altKey) return;
        this.keys.add(e.code);
        const digit = /^Digit(\d)$/.exec(e.code);
        if (digit) {
          // Классика: 1–9 — слоты хотбара, 0 — десятое оружие.
          const n = Number(digit[1]);
          if (n >= 1 && n <= 9) this.selectHotbar(n - 1);
          else this.weapon(9);
        } else if (e.code === "KeyR") this.reload();
        else if (e.code === "KeyQ") this.weapon(this.view.index - 1);
        else if (e.code === "KeyE") this.weapon(this.view.index + 1);
        else if (e.code === "KeyF") this.interact();
        if (/^(Space|Arrow|Key[WASDQERF]|Digit)/.test(e.code)) e.preventDefault();
      },
      { signal },
    );
    window.addEventListener("keyup", (e) => this.keys.delete(e.code), { signal });
    window.addEventListener("blur", () => this.keys.clear(), { signal });
    window.addEventListener("pagehide", () => this.persistSurvival(), { signal });
  }

  /* ───────────────────────── loop ───────────────────────── */

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.size.set(w, h);
    this.renderer.setSize(w, h);
    this.camera.aspect = this.view.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.view.camera.updateProjectionMatrix();
  }

  private frame(timestamp: number) {
    this.timer.update(timestamp);
    const real = Math.min(this.timer.getDelta(), 0.1);
    const dt = Math.min(real, 0.05);
    this.time += real;
    this.voxelMats.uniforms.uTime.value = this.time;

    if (this.mode === "walk") {
      this.updateWalk(dt);
      this.updateStory(this.walker.pos);
    } else this.updateOrbit(real);

    if (this.atmosphere.update(real, this.camera)) this.renderer.shadowMap.needsUpdate = true;
    this.ambience.update(this.time, this.atmosphere, this.camera);
    this.rides.update(this.time);
    this.diedT = Math.max(0, this.diedT - real);
    const { damage: bite, shots, warns } = this.creatures.update(
      dt,
      this.time,
      this.mode === "walk" && this.locked && this.diedT <= 0 ? this.walker.pos : null,
      this.time - this.lastPlayerShot,
    );
    if (warns.length) {
      // один окрик «Прекрати огонь!» от ближайшего стражника
      let nearest = warns[0];
      for (const w of warns) if (w.distanceToSquared(this.walker.pos) < nearest.distanceToSquared(this.walker.pos)) nearest = w;
      this.sfx.ceasefire(nearest.distanceTo(this.walker.pos));
    }
    this.questGivers.update(this.time);
    if (bite > 0 && this.mode === "walk") this.hurt(bite);
    for (const shot of shots) {
      this.effects.tracer(shot.from, shot.to, shot.exec ? 0xff5a4a : 0xffd27a, shot.exec ? 0.09 : 0.06, 220);
      this.sfx.shot("rifle");
      if (shot.damage > 0) this.hurt(shot.damage);
    }
    this.updateHelicopter();
    this.barriers.forEach((b) => (b.rotation.z = THREE.MathUtils.smoothstep(Math.sin(this.time * 0.35 + 1), -0.1, 0.35) * 1.25));
    this.updateRockets(dt);
    this.updateCampfires(real);
    this.effects.update(dt);
    this.flash.intensity *= Math.exp(-dt * 22);
    this.sfx.ambience(this.time, this.mode === "walk" ? 1 : 0.45, this.atmosphere.precipitation);
    this.cawIn -= real;
    if (this.cawIn < 0) {
      this.cawIn = 7 + Math.random() * 14;
      this.sfx.caw();
    }

    let budget = 3;
    for (const i of this.dirty) {
      if (budget-- === 0) break;
      this.dirty.delete(i);
      this.meshChunkAt(i);
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    // a scoped sniper rifle hides behind its crosshair
    if (this.mode === "walk" && !(this.aim > 0.8 && this.view.def.optic === true)) {
      this.renderer.clearDepth();
      this.renderer.render(this.view.scene, this.view.camera);
    }

    this.hudTimer -= real;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.report();
    }
  }

  private updateStory(at: THREE.Vector3) {
    if (this.mode !== "walk") return;
    const step = this.story.current;
    if (!step || step.kind === "talk") return;

    if (step.kind === "artifact") {
      if (this.artifactFound || Math.hypot(at.x - ARTIFACT.x, at.z - ARTIFACT.z) > 3) return;
      if (!this.story.collectArtifact()) return;
      this.artifactFound = true;
      this.survival.add("artifact");
      const y = this.world.voxels.top(ARTIFACT.x, ARTIFACT.z);
      if (this.world.voxels.get(ARTIFACT.x, y, ARTIFACT.z) === B.corium) {
        this.world.voxels.set(ARTIFACT.x, y, ARTIFACT.z, 0);
        this.touchChunks(ARTIFACT.x - 1, ARTIFACT.z - 1, ARTIFACT.x + 1, ARTIFACT.z + 1);
      }
      this.effects.impact(new THREE.Vector3(ARTIFACT.x + 0.5, y + 0.5, ARTIFACT.z + 0.5), [blockHex(B.corium), blockHex(B.toxic)], 18, Math.max(0, y));
      this.afterStoryChange("Артефакт найден! Следующий сигнал — на блоке №4");
      return;
    }

    const poi = POIS.find((p) => p.id === step.target);
    if (!poi || Math.hypot(at.x - poi.target[0], at.z - poi.target[2]) > poi.radius) return;
    if (!this.story.visit(poi.id)) return;
    const next = this.story.current;
    this.afterStoryChange(next ? `Цель обновлена: ${next.title}` : "Маршрут завершён");
  }

  private afterStoryChange(message: string) {
    this.persistSurvival();
    this.events.onStory?.(this.story.snapshot());
    this.events.onInventory(this.getInventory());
    this.events.onMessage(message);
    this.sfx.action("click");
  }

  private updateHelicopter() {
    const { group, rotor, tail } = this.heli;
    const a = this.time * 0.075;
    const [x, z] = [258 + Math.cos(a) * 108, 168 + Math.sin(a) * 82];
    group.position.set(x, 98 + Math.sin(this.time * 0.4) * 3, z);
    group.rotation.set(0.12, Math.atan2(-Math.cos(a) * 82, -Math.sin(a) * 108), -0.07, "YXZ");
    rotor.rotation.y = this.time * 21;
    tail.rotation.z = this.time * 27;
  }

  private report() {
    const walking = this.mode === "walk";
    const at = walking ? this.walker.pos : this.controls.target;
    let place: number | null = null;
    POIS.forEach((p, i) => {
      const d = Math.hypot(at.x - p.target[0], at.z - p.target[2]);
      if (d < p.radius && (place === null || p.radius < POIS[place].radius)) place = i;
    });
    const dir = walking ? this.forward : this.tmp.copy(this.controls.target).sub(this.camera.position);
    const nearbyGiver = walking ? this.questGivers.nearest(at)?.name ?? null : null;
    this.events.onHud({
      mode: this.mode,
      x: at.x,
      z: at.z,
      heading: ((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360,
      radiation: radiationAt(at.x, at.z) * (0.96 + Math.random() * 0.08),
      place,
      nearbyGiver,
      weapon: this.view.index,
      ammo: this.view.ammo,
      capacity: this.view.def.capacity,
      reloading: this.view.reloading,
      hp: this.hp,
      kills: this.kills,
      scoped: walking && this.aim > 0.8 && this.view.def.optic === true,
      hotbar: this.hotbarIndex,
      station: !walking
        ? "none"
        : (() => {
            const s = this.nearStations();
            return s.table ? "table" : s.furnace ? "furnace" : "none";
          })(),
    });
  }
}
