import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** [x, y, width, height, depth, colour, zCentre] in pixel units. x/y is the lower-left corner. */
export type Box = [number, number, number, number, number, string, number?];
export type V3 = [number, number, number];

export const b = (x: number, y: number, w: number, h: number, d: number, color: string, z = 0): Box => [
  x,
  y,
  w,
  h,
  d,
  color,
  z,
];

const tmpColor = new THREE.Color();

/** Merges pixel boxes into a single vertex-coloured geometry (one draw call per part). */
export function buildVoxelGeometry(boxes: Box[], unit: number, pivot: V3 = [0, 0, 0]) {
  const geoms = boxes.map(([x, y, w, h, d, color, z = 0], i) => {
    // tiny growth per box so later boxes win instead of z-fighting
    const e = i * 0.0035;
    const geo = new THREE.BoxGeometry(w + e, h + e, d + e);
    geo.translate(x + w / 2, y + h / 2, z);
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    tmpColor.set(color);
    for (let v = 0; v < pos.count; v++) {
      const nx = nor.getX(v);
      const ny = nor.getY(v);
      const px = pos.getX(v);
      const py = pos.getY(v);
      const pz = pos.getZ(v);
      if (Math.abs(nx) > 0.5) uv.setXY(v, pz / 16, py / 16);
      else if (Math.abs(ny) > 0.5) uv.setXY(v, px / 16, pz / 16);
      else uv.setXY(v, px / 16, py / 16);
      const shade = ny > 0.5 ? 1.08 : ny < -0.5 ? 0.72 : Math.abs(nx) > 0.5 ? 0.86 : 0.98;
      colors[v * 3] = tmpColor.r * shade;
      colors[v * 3 + 1] = tmpColor.g * shade;
      colors[v * 3 + 2] = tmpColor.b * shade;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.translate(-pivot[0], -pivot[1], -pivot[2]);
    geo.scale(unit, unit, unit);
    return geo;
  });
  const merged = mergeGeometries(geoms, false)!;
  geoms.forEach((g) => g.dispose());
  merged.computeBoundingSphere();
  return merged;
}

export type Materials = ReturnType<typeof createMaterials>;

export function createMaterials(grain: THREE.Texture) {
  return {
    voxel: new THREE.MeshLambertMaterial({ vertexColors: true, map: grain }),
    glass: new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: grain,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
    hurt: new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: grain,
      color: 0xff7070,
      emissive: 0x6a0000,
    }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
}

export function voxelMesh(geo: THREE.BufferGeometry, mat: THREE.Material, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
