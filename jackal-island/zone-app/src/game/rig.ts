import * as THREE from "three";
import { PX } from "./constants";
import { b, buildVoxelGeometry, voxelMesh, type Box, type Materials, type V3 } from "./voxel";
import type { PartName, WeaponDef } from "./weapons";

export type PropName = "speedloader" | "shell1" | "shell2" | "clip" | "rounds";

const PROP_BOXES: Record<PropName, Box[]> = {
  speedloader: [
    ...[0, 1, 2, 3, 4, 5].flatMap((k) => {
      const a = (k / 6) * Math.PI * 2;
      const y = Math.sin(a) * 1.15;
      const z = Math.cos(a) * 1.15;
      return [b(0, y - 0.35, 2.2, 0.7, 0.7, "#e2b341", z), b(2.2, y - 0.25, 0.6, 0.5, 0.5, "#9da3ab", z)];
    }),
    b(-1.4, -1.0, 1.4, 2.0, 2.0, "#1b1c1f"),
    b(-2.2, -0.5, 0.8, 1.0, 1.0, "#3b3e45"),
  ],
  shell1: [b(-1.2, -0.65, 3.0, 1.3, 1.3, "#c23a2b"), b(-1.9, -0.75, 0.7, 1.5, 1.5, "#e2b341")],
  shell2: [b(-1.2, -0.65, 3.0, 1.3, 1.3, "#c23a2b"), b(-1.9, -0.75, 0.7, 1.5, 1.5, "#e2b341")],
  clip: [b(-0.7, -0.4, 0.7, 6, 1.4, "#8d939b"), b(5.0, -0.4, 0.2, 6, 0.3, "#8d939b")],
  rounds: [0, 1, 2, 3, 4].flatMap((i) => [
    b(0, i * 1.1, 5, 0.85, 0.85, "#e2b341"),
    b(5, i * 1.1 + 0.15, 1.6, 0.55, 0.55, "#c0703a"),
  ]),
};

const geomCache = new Map<string, THREE.BufferGeometry>();

function partGeometry(def: WeaponDef, name: PartName) {
  const key = `${def.id}:${name}`;
  let g = geomCache.get(key);
  if (!g) {
    g = buildVoxelGeometry(def.parts[name]!, PX, def.pivots?.[name] ?? [0, 0, 0]);
    geomCache.set(key, g);
  }
  return g;
}

export function propGeometry(name: PropName) {
  const key = `prop:${name}`;
  let g = geomCache.get(key);
  if (!g) {
    g = buildVoxelGeometry(PROP_BOXES[name], PX);
    geomCache.set(key, g);
  }
  return g;
}

export function clearGeometryCache() {
  geomCache.forEach((g) => g.dispose());
  geomCache.clear();
}

/** A weapon instance; its group origin is at the pixel origin of the model. */
export class WeaponModel {
  readonly group = new THREE.Group();
  readonly parts = new Map<PartName, THREE.Mesh>();
  private rest = new Map<PartName, THREE.Vector3>();
  private props = new Map<PropName, THREE.Mesh>();

  readonly def: WeaponDef;

  constructor(def: WeaponDef, mats: Materials, propNames: PropName[] = [], cast = true) {
    this.def = def;
    const names = Object.keys(def.parts) as PartName[];
    for (const name of names) {
      const glass = def.glass?.includes(name);
      const mesh = voxelMesh(partGeometry(def, name), glass ? mats.glass : mats.voxel, cast && !glass);
      mesh.name = name;
      this.parts.set(name, mesh);
    }
    for (const name of names) {
      const mesh = this.parts.get(name)!;
      const pivot: V3 = def.pivots?.[name] ?? [0, 0, 0];
      const parent = def.parents?.[name];
      const parentPivot: V3 = parent ? (def.pivots?.[parent] ?? [0, 0, 0]) : [0, 0, 0];
      const rest = new THREE.Vector3(
        (pivot[0] - parentPivot[0]) * PX,
        (pivot[1] - parentPivot[1]) * PX,
        (pivot[2] - parentPivot[2]) * PX,
      );
      mesh.position.copy(rest);
      this.rest.set(name, rest);
      (parent ? this.parts.get(parent)! : this.group).add(mesh);
    }
    for (const p of propNames) {
      const mesh = voxelMesh(propGeometry(p), mats.voxel, cast);
      mesh.visible = false;
      this.props.set(p, mesh);
      this.group.add(mesh);
    }
  }

  setPart(name: PartName, v: number[] | undefined) {
    const mesh = this.parts.get(name);
    if (!mesh) return;
    const rest = this.rest.get(name)!;
    if (!v) {
      mesh.position.copy(rest);
      mesh.rotation.set(0, 0, 0);
      mesh.visible = true;
      return;
    }
    mesh.position.set(rest.x + v[0] * PX, rest.y + v[1] * PX, rest.z + v[2] * PX);
    mesh.rotation.set(v[3], v[4], v[5]);
    mesh.visible = v[6] > 0.5;
  }

  setProp(name: PropName, v: number[] | undefined) {
    const mesh = this.props.get(name);
    if (!mesh) return;
    if (!v || v[4] < 0.5) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.position.set(v[0] * PX, v[1] * PX, v[2] * PX);
    mesh.rotation.set(0, 0, v[3]);
  }

  /** Current transform of a part in world space (used to drop empty magazines). */
  partWorld(name: PartName) {
    const mesh = this.parts.get(name);
    if (!mesh) return null;
    mesh.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    mesh.matrixWorld.decompose(pos, quat, new THREE.Vector3());
    return { pos, quat, geometry: mesh.geometry, material: mesh.material as THREE.Material };
  }

  pointWorld(p: V3, out = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, false);
    return this.group.localToWorld(out.set(p[0] * PX, p[1] * PX, p[2] * PX));
  }
}
