import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  BLOCK,
  COLS,
  COL_SPACING,
  DISPLAY_X,
  GROUND_Y,
  MOB_X,
  RELOAD_X,
  ROWS,
  ROW_SPACING,
  SHOOTER_X,
  STATION_W,
  stationOrigin,
} from "./constants";
import { blockTextures, glowTexture, mulberry32, signTexture } from "./textures";
import type { Rarity, WeaponDef } from "./weapons";

export type Mood = "day" | "sunset" | "night";

const PRESETS = {
  day: {
    top: "#5a95ee",
    horizon: "#c4e2ff",
    hemiSky: "#e9f4ff",
    hemiGround: "#8d7d63",
    hemi: 1.55,
    ambient: 0.42,
    sun: "#fff0d4",
    sunI: 2.0,
    dir: [-0.42, 0.78, 0.46],
    disc: "#fff6b8",
    glow: 0.25,
    stars: 0,
    cloud: "#ffffff",
  },
  sunset: {
    top: "#47528f",
    horizon: "#ffab6e",
    hemiSky: "#ffcfae",
    hemiGround: "#5d4c4a",
    hemi: 1.45,
    ambient: 0.4,
    sun: "#ffad66",
    sunI: 2.0,
    dir: [-0.72, 0.38, 0.52],
    disc: "#ffd27a",
    glow: 0.7,
    stars: 0.15,
    cloud: "#ffd4c2",
  },
  night: {
    top: "#060a1d",
    horizon: "#1d2b4e",
    hemiSky: "#9db4ff",
    hemiGround: "#2a2a3a",
    hemi: 1.05,
    ambient: 0.42,
    sun: "#b4c6ff",
    sunI: 1.05,
    dir: [0.35, 0.72, 0.5],
    disc: "#dfe6ff",
    glow: 1,
    stars: 1,
    cloud: "#56607f",
  },
} as const;

export const RARITY_COLORS: Record<Rarity, string> = {
  common: "#ffffff",
  uncommon: "#ffff55",
  rare: "#55ffff",
  epic: "#ff7dff",
};

type Buckets = Map<THREE.Material, THREE.BufferGeometry[]>;

/** Axis-aligned block face set with world-space UVs so textures tile on the block grid. */
function addBlockBox(
  buckets: Buckets,
  min: [number, number, number],
  max: [number, number, number],
  top: THREE.Material,
  side: THREE.Material = top,
) {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const cz = (z0 + z1) / 2;
  const face = (
    mat: THREE.Material,
    fw: number,
    fh: number,
    rot: [number, number, number],
    pos: [number, number, number],
    uvOf: (x: number, y: number, z: number) => [number, number],
  ) => {
    const g = new THREE.PlaneGeometry(fw, fh);
    g.rotateX(rot[0]);
    g.rotateY(rot[1]);
    g.translate(...pos);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const [u, v] = uvOf(p.getX(i), p.getY(i), p.getZ(i));
      uv.setXY(i, u / BLOCK, v / BLOCK);
    }
    let list = buckets.get(mat);
    if (!list) buckets.set(mat, (list = []));
    list.push(g);
  };
  face(top, w, d, [-Math.PI / 2, 0, 0], [cx, y1, cz], (x, _y, z) => [x, -z]);
  face(side, w, h, [0, 0, 0], [cx, cy, z1], (x, y) => [x, y]);
  face(side, w, h, [0, Math.PI, 0], [cx, cy, z0], (x, y) => [-x, y]);
  face(side, d, h, [0, Math.PI / 2, 0], [x1, cy, cz], (_x, y, z) => [-z, y]);
  face(side, d, h, [0, -Math.PI / 2, 0], [x0, cy, cz], (_x, y, z) => [z, y]);
}

function flushBuckets(buckets: Buckets, parent: THREE.Object3D, cast = true) {
  for (const [mat, list] of buckets) {
    const merged = mergeGeometries(list, false)!;
    list.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
  }
}

function valueNoise(x: number, z: number) {
  const hash = (ix: number, iz: number) => {
    const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  return (
    (hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u) * (1 - v) + (hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u) * v
  );
}

function nameTag(text: string, color: string) {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = '700 24px "Monocraft", monospace';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 24;
  canvas.height = 40;
  g.font = font;
  g.fillStyle = "rgba(0,0,0,0.45)";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.textBaseline = "middle";
  g.fillStyle = "rgba(0,0,0,0.7)";
  g.fillText(text, 14, 24);
  g.fillStyle = color;
  g.fillText(text, 12, 22);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  sprite.userData.size = [canvas.width * 0.0135, canvas.height * 0.0135];
  return sprite;
}

export class World {
  private sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private ambient = new THREE.AmbientLight(0xffffff, 0.4);
  private sky: THREE.Mesh;
  private skyUniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } };
  private disc: THREE.Mesh;
  private discMat = new THREE.MeshBasicMaterial({ fog: false });
  private stars: THREE.Points;
  private clouds: THREE.Mesh[] = [];
  private cloudMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.82 });
  private glowMat: THREE.PointsMaterial;
  private sparkles: THREE.Points;
  private sparkBase: Float32Array;
  private mood: Mood = "day";
  private sunDir = new THREE.Vector3(...PRESETS.day.dir).normalize();
  private shadowCenter = new THREE.Vector3();
  private fog = new THREE.Fog(0xc4e2ff, 150, 430);
  private tmpColor = new THREE.Color();
  private tags: THREE.Sprite[] = [];

  constructor(private scene: THREE.Scene, defs: WeaponDef[]) {
    scene.fog = this.fog;

    /* lights */
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 3.5;
    scene.add(this.sun, this.sun.target, this.hemi, this.ambient);

    /* sky */
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(460, 32, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyUniforms,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;
          void main(){ float h = normalize(vDir).y; vec3 c = mix(horizon, top, pow(clamp(h*1.6,0.0,1.0),0.7));
          if(h<0.0) c = mix(horizon, horizon*0.6, clamp(-h*3.0,0.0,1.0));
          gl_FragColor = vec4(c,1.0);
          #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), this.discMat);
    scene.add(this.disc);

    const starPos: number[] = [];
    const rnd = mulberry32(5);
    for (let i = 0; i < 700; i++) {
      const a = rnd() * Math.PI * 2;
      const y = 0.05 + rnd() * 0.95;
      const r = Math.sqrt(1 - y * y);
      starPos.push(Math.cos(a) * r * 440, y * 440, Math.sin(a) * r * 440);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, color: 0xffffff, transparent: true, opacity: 0, fog: false }),
    );
    scene.add(this.stars);

    this.buildClouds();

    /* materials */
    const tex = blockTextures();
    const lam = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map });
    const M = {
      grass: lam(tex.grassTop),
      grassSide: lam(tex.grassSide),
      dirt: lam(tex.dirt),
      bricks: lam(tex.bricks),
      smooth: lam(tex.smooth),
      planks: lam(tex.planks),
      log: lam(tex.logSide),
      logTop: lam(tex.logTop),
      leaves: lam(tex.leaves),
      quartz: lam(tex.quartz),
      craftTop: lam(tex.craftTop),
      craftSide: lam(tex.craftSide),
      hay: lam(tex.hay),
    };

    /* ground */
    const groundGeo = new THREE.PlaneGeometry(900, 900);
    groundGeo.rotateX(-Math.PI / 2);
    const guv = groundGeo.attributes.uv;
    for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * (900 / BLOCK), guv.getY(i) * (900 / BLOCK));
    const ground = new THREE.Mesh(groundGeo, M.grass);
    ground.position.y = GROUND_Y - 0.01;
    ground.receiveShadow = true;
    scene.add(ground);

    this.buildStage(M, defs);
    this.buildLandscape(M);

    /* lanterns between columns */
    const glowPos: number[] = [];
    const post: Buckets = new Map();
    const iron = new THREE.MeshLambertMaterial({ color: 0x35373d });
    const lamp = new THREE.MeshBasicMaterial({ color: 0xffd58a });
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c <= COLS; c++) {
        const x = (c - COLS / 2) * COL_SPACING;
        const y = r * BLOCK;
        const z = -r * ROW_SPACING - 2.4;
        addBlockBox(post, [x - 0.22, y, z - 0.22], [x + 0.22, y + 3.1, z + 0.22], M.logTop, M.log);
        addBlockBox(post, [x - 0.45, y + 3.1, z - 0.45], [x + 0.45, y + 3.25, z + 0.45], iron);
        addBlockBox(post, [x - 0.32, y + 3.25, z - 0.32], [x + 0.32, y + 3.85, z + 0.32], lamp);
        addBlockBox(post, [x - 0.42, y + 3.85, z - 0.42], [x + 0.42, y + 4.02, z + 0.42], iron);
        glowPos.push(x, y + 3.55, z);
      }
    }
    flushBuckets(post, scene);
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute("position", new THREE.Float32BufferAttribute(glowPos, 3));
    this.glowMat = new THREE.PointsMaterial({
      map: glowTexture(),
      size: 6,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.3,
    });
    scene.add(new THREE.Points(glowGeo, this.glowMat));

    /* rarity sparkles around the showcase weapons */
    const sp: number[] = [];
    const sc: number[] = [];
    const color = new THREE.Color();
    defs.forEach((def, i) => {
      const n = def.rarity === "epic" ? 26 : def.rarity === "rare" ? 16 : def.rarity === "uncommon" ? 10 : 6;
      const [ox, oy, oz] = stationOrigin(i);
      color.set(RARITY_COLORS[def.rarity]);
      for (let k = 0; k < n; k++) {
        const a = rnd() * Math.PI * 2;
        const rad = 0.9 + rnd() * 1.3;
        sp.push(ox + DISPLAY_X + Math.cos(a) * rad, oy + 1.3 + rnd() * 3.4, oz + Math.sin(a) * rad * 0.7);
        sc.push(color.r, color.g, color.b);
      }
    });
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    sparkGeo.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3));
    this.sparkBase = new Float32Array(sp);
    this.sparkles = new THREE.Points(
      sparkGeo,
      new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.sparkles.frustumCulled = false;
    scene.add(this.sparkles);

    this.applyMood(1);
  }

  private buildClouds() {
    const rnd = mulberry32(17);
    for (let i = 0; i < 46; i++) {
      const parts: THREE.BufferGeometry[] = [];
      const n = 2 + Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) {
        const g = new THREE.BoxGeometry(8 * (1 + Math.floor(rnd() * 3)), 3, 8 * (1 + Math.floor(rnd() * 2)));
        // tiny vertical offset avoids coplanar flicker between overlapping slabs
        g.translate((Math.floor(rnd() * 4) - 2) * 8, k * 0.02, (Math.floor(rnd() * 3) - 1) * 8);
        parts.push(g);
      }
      const mesh = new THREE.Mesh(mergeGeometries(parts)!, this.cloudMat);
      parts.forEach((p) => p.dispose());
      const far = i < 24;
      mesh.position.set(
        (rnd() - 0.5) * 640,
        far ? 30 + rnd() * 45 : 92 + rnd() * 14,
        far ? -240 - rnd() * 130 : (rnd() - 0.6) * 340,
      );
      this.clouds.push(mesh);
      this.scene.add(mesh);
    }
  }

  private buildStage(M: Record<string, THREE.MeshLambertMaterial>, defs: WeaponDef[]) {
    const stage: Buckets = new Map();
    const flat: Buckets = new Map();
    const half = (COLS / 2) * COL_SPACING + 1.5;

    for (let r = 0; r < ROWS; r++) {
      const zc = -r * ROW_SPACING;
      const top = r * BLOCK;
      addBlockBox(stage, [-half, GROUND_Y, zc - ROW_SPACING / 2], [half, top, zc + ROW_SPACING / 2], M.smooth, M.bricks);
    }
    // front steps
    for (let c = 0; c < COLS; c++) {
      const x = (c - (COLS - 1) / 2) * COL_SPACING;
      addBlockBox(stage, [x - 3, GROUND_Y, ROW_SPACING / 2], [x + 3, GROUND_Y + BLOCK / 2, ROW_SPACING / 2 + 2], M.smooth, M.bricks);
    }

    const signGeo = new THREE.PlaneGeometry(1, 1);
    const makeSign = (map: THREE.Texture, w: number, h: number, x: number, y: number, z: number) => {
      const mat = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22 });
      const mesh = new THREE.Mesh(signGeo, mat);
      mesh.scale.set(w, h, 1);
      mesh.position.set(x, y, z);
      mesh.rotation.x = -0.36;
      this.scene.add(mesh);
    };
    const reloadSign = signTexture([{ text: "ПЕРЕЗАРЯДКА", size: 28 }], 256, 48);
    const fireSign = signTexture([{ text: "СТРЕЛЬБА", size: 28, color: "#7a0d06" }], 256, 48);

    defs.forEach((def, i) => {
      const [ox, oy, oz] = stationOrigin(i);
      const hw = STATION_W / 2;
      // plank floor with a log frame
      addBlockBox(flat, [ox - hw, oy - 0.2, oz - 3.9], [ox + hw, oy + 0.025, oz + 3.9], M.planks);
      addBlockBox(flat, [ox - hw - 0.35, oy, oz - 4.25], [ox + hw + 0.35, oy + 0.14, oz - 3.9], M.log);
      addBlockBox(flat, [ox - hw - 0.35, oy, oz + 3.9], [ox + hw + 0.35, oy + 0.14, oz + 4.25], M.log);
      addBlockBox(flat, [ox - hw - 0.35, oy, oz - 3.9], [ox - hw, oy + 0.14, oz + 3.9], M.log);
      addBlockBox(flat, [ox + hw, oy, oz - 3.9], [ox + hw + 0.35, oy + 0.14, oz + 3.9], M.log);
      // showcase pedestal
      addBlockBox(stage, [ox + DISPLAY_X - 1.3, oy, oz - 1.3], [ox + DISPLAY_X + 1.3, oy + 0.95, oz + 1.3], M.quartz);
      addBlockBox(stage, [ox + DISPLAY_X - 0.95, oy + 0.95, oz - 0.95], [ox + DISPLAY_X + 0.95, oy + 1.2, oz + 0.95], M.smooth);
      // crafting table beside the reload demonstrator
      const tx = ox + RELOAD_X - 1.7;
      addBlockBox(stage, [tx - 0.85, oy, oz - 3.35], [tx + 0.85, oy + 1.7, oz - 1.65], M.craftTop, M.craftSide);
      // hay backstop behind the target and a crate of ammo behind the shooter
      addBlockBox(stage, [ox + MOB_X - 0.9, oy, oz - 3.6], [ox + MOB_X + 0.9, oy + 1.5, oz - 2.1], M.hay);
      addBlockBox(stage, [ox + SHOOTER_X - 0.6, oy, oz - 3.3], [ox + SHOOTER_X + 0.6, oy + 0.95, oz - 2.1], M.logTop, M.planks);

      const name = signTexture(
        [
          { text: `${i + 1}. ${def.name}`, size: 28 },
          { text: def.category, size: 16, color: "#5a3208" },
        ],
        256,
        92,
      );
      makeSign(name, 4.6, 1.66, ox + DISPLAY_X, oy + 0.82, oz + 3.55);
      makeSign(reloadSign, 3.4, 0.64, ox + RELOAD_X + 0.7, oy + 0.42, oz + 3.65);
      makeSign(fireSign, 3.4, 0.64, ox + SHOOTER_X + 3.4, oy + 0.42, oz + 3.65);

      const tag = nameTag(def.name, RARITY_COLORS[def.rarity]);
      tag.position.set(ox + DISPLAY_X, oy + 5.4, oz);
      this.scene.add(tag);
      this.tags.push(tag);
    });
    flushBuckets(stage, this.scene);
    flushBuckets(flat, this.scene, false);
  }

  private buildLandscape(M: Record<string, THREE.MeshLambertMaterial>) {
    const cube = new THREE.BoxGeometry(BLOCK, BLOCK, BLOCK);
    const rnd = mulberry32(23);
    const insideStage = (x: number, z: number) => Math.abs(x) < 70 && z > -66 && z < 36;
    const heightAt = (gx: number, gz: number) => {
      const x = gx * BLOCK;
      const z = gz * BLOCK;
      if (insideStage(x, z)) return 0;
      if (z > 10 && Math.abs(x) < 110) return 0;
      const dist = Math.max(Math.abs(x) - 70, -66 - z, 0);
      const n = valueNoise(gx * 0.11, gz * 0.11) * 0.7 + valueNoise(gx * 0.27, gz * 0.27) * 0.3;
      return Math.max(0, Math.floor((n - 0.36) * (6 + dist * 0.2)));
    };

    const grass: THREE.Matrix4[] = [];
    const dirt: THREE.Matrix4[] = [];
    const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
    for (let gx = -70; gx <= 70; gx++) {
      for (let gz = -80; gz <= 30; gz++) {
        const h = heightAt(gx, gz);
        if (!h) continue;
        const low = Math.min(heightAt(gx - 1, gz), heightAt(gx + 1, gz), heightAt(gx, gz - 1), heightAt(gx, gz + 1));
        for (let l = Math.max(0, Math.min(low, h - 1)); l < h; l++) {
          const m = at(gx * BLOCK, GROUND_Y + l * BLOCK + BLOCK / 2, gz * BLOCK);
          (l === h - 1 ? grass : dirt).push(m);
        }
      }
    }

    const logs: THREE.Matrix4[] = [];
    const leaves: THREE.Matrix4[] = [];
    let planted = 0;
    for (let tries = 0; tries < 900 && planted < 70; tries++) {
      const gx = Math.floor((rnd() - 0.5) * 110);
      const gz = Math.floor(rnd() * -70 + 22);
      const x = gx * BLOCK;
      const z = gz * BLOCK;
      if (insideStage(x, z) || (z > -10 && Math.abs(x) < 80)) continue;
      planted++;
      const base = GROUND_Y + heightAt(gx, gz) * BLOCK + BLOCK / 2;
      const trunk = 3 + Math.floor(rnd() * 2);
      for (let k = 0; k < trunk; k++) logs.push(at(x, base + k * BLOCK, z));
      for (let ly = 0; ly < 4; ly++) {
        const rad = ly < 2 ? 2 : 1;
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dz = -rad; dz <= rad; dz++) {
            const corner = Math.abs(dx) === rad && Math.abs(dz) === rad;
            if (corner && (ly === 3 || rnd() > 0.4)) continue;
            if (dx === 0 && dz === 0 && ly < 2) continue;
            leaves.push(at(x + dx * BLOCK, base + (trunk - 2 + ly) * BLOCK, z + dz * BLOCK));
          }
        }
      }
    }

    const instanced = (matrices: THREE.Matrix4[], mat: THREE.Material | THREE.Material[]) => {
      const mesh = new THREE.InstancedMesh(cube, mat, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.computeBoundingSphere();
      mesh.receiveShadow = false;
      this.scene.add(mesh);
    };
    instanced(grass, [M.grassSide, M.grassSide, M.grass, M.dirt, M.grassSide, M.grassSide]);
    instanced(dirt, M.dirt);
    instanced(logs, [M.log, M.log, M.logTop, M.logTop, M.log, M.log]);
    instanced(leaves, M.leaves);

    /* flowers and tall grass */
    const tuft = new THREE.BoxGeometry(1, 1, 1);
    const stems = new THREE.InstancedMesh(tuft, new THREE.MeshLambertMaterial(), 900);
    const color = new THREE.Color();
    const dummy = new THREE.Object3D();
    let n = 0;
    for (let i = 0; i < 2000 && n < 900; i++) {
      const x = (rnd() - 0.5) * 180;
      const z = rnd() * 90 - 50;
      if (Math.abs(x) < 60 && z < 9 && z > -52) continue;
      if (heightAt(Math.round(x / BLOCK), Math.round(z / BLOCK))) continue;
      const flower = rnd() < 0.18;
      const h = flower ? 0.55 : 0.3 + rnd() * 0.5;
      dummy.position.set(x, GROUND_Y + h / 2, z);
      dummy.scale.set(0.14, h, 0.14);
      dummy.updateMatrix();
      stems.setMatrixAt(n, dummy.matrix);
      stems.setColorAt(n, color.set(rnd() < 0.5 ? "#4f8f2e" : "#63a83b"));
      n++;
      if (flower && n < 900) {
        dummy.position.y = GROUND_Y + h + 0.14;
        dummy.scale.set(0.34, 0.3, 0.34);
        dummy.updateMatrix();
        stems.setMatrixAt(n, dummy.matrix);
        stems.setColorAt(n, color.set(["#e0392f", "#f4d02a", "#ffffff", "#6c6cf0"][Math.floor(rnd() * 4)]));
        n++;
      }
    }
    stems.count = n;
    stems.computeBoundingSphere();
    this.scene.add(stems);
  }

  setMood(mood: Mood) {
    this.mood = mood;
  }

  focusShadow(center: THREE.Vector3, half: number) {
    this.shadowCenter.copy(center);
    const cam = this.sun.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half * 0.75;
    cam.bottom = -half * 0.75;
    cam.near = 1;
    cam.far = 260;
    cam.updateProjectionMatrix();
  }

  private applyMood(k: number) {
    const p = PRESETS[this.mood];
    const lerp = (c: THREE.Color, hex: string) => c.lerp(this.tmpColor.set(hex), k);
    const num = (a: number, b: number) => a + (b - a) * k;
    lerp(this.skyUniforms.top.value, p.top);
    lerp(this.skyUniforms.horizon.value, p.horizon);
    this.fog.color.copy(this.skyUniforms.horizon.value);
    lerp(this.hemi.color, p.hemiSky);
    lerp(this.hemi.groundColor, p.hemiGround);
    this.hemi.intensity = num(this.hemi.intensity, p.hemi);
    this.ambient.intensity = num(this.ambient.intensity, p.ambient);
    lerp(this.sun.color, p.sun);
    this.sun.intensity = num(this.sun.intensity, p.sunI);
    lerp(this.discMat.color, p.disc);
    lerp(this.cloudMat.color, p.cloud);
    this.sunDir.lerp(new THREE.Vector3(...p.dir).normalize(), k).normalize();
    this.glowMat.opacity = num(this.glowMat.opacity, p.glow);
    const stars = this.stars.material as THREE.PointsMaterial;
    stars.opacity = num(stars.opacity, p.stars);
    this.stars.visible = stars.opacity > 0.01;
  }

  update(dt: number, time: number, camera: THREE.Camera) {
    this.applyMood(1 - Math.exp(-dt * 2.6));

    this.sun.target.position.copy(this.shadowCenter);
    this.sun.position.copy(this.shadowCenter).addScaledVector(this.sunDir, 90);

    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    // the square sun always stays low on the horizon behind the arena so it can be seen
    this.disc.position.set(-190, 40 + this.sunDir.y * 70, -360);
    this.disc.lookAt(camera.position);

    for (const c of this.clouds) {
      c.position.x += dt * 1.3;
      if (c.position.x > 340) c.position.x = -340;
    }

    // nametags grow with distance so they stay readable from the overview
    for (const tag of this.tags) {
      const k = THREE.MathUtils.clamp(camera.position.distanceTo(tag.position) / 34, 0.85, 2.6);
      const [w, h] = tag.userData.size as [number, number];
      tag.scale.set(w * k, h * k, 1);
    }

    const flicker = 1 + Math.sin(time * 7.3) * 0.04 + Math.sin(time * 13.7) * 0.03;
    this.glowMat.size = 6 * flicker;

    const pos = this.sparkles.geometry.attributes.position as THREE.BufferAttribute;
    const base = this.sparkBase;
    for (let i = 0; i < pos.count; i++) {
      const phase = (time * 0.35 + i * 0.137) % 1;
      pos.setY(i, base[i * 3 + 1] + phase * 0.9 - 0.45);
      pos.setX(i, base[i * 3] + Math.sin(time * 0.9 + i) * 0.14);
    }
    pos.needsUpdate = true;
  }
}
