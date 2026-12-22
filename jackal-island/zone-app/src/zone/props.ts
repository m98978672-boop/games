import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { b as px, buildVoxelGeometry, type Box } from "@/game/voxel";
import type { PropPlacement, PropType, TextPlacement, Wire } from "./builder";

/** Vehicles are drawn in 1/8-block pixels, nose towards +x. */
const UNIT = 1 / 8;
const TIRE = "#1d1d1f";
const HUB = "#6a6258";
const GLASS = "#2f3f4a";
const RUST = "#7f4a29";

const wheel = (x: number, z: number, r = 3): Box[] => [
  px(x - r, 0.7, r * 2, r * 2 - 1.4, 2.4, TIRE, z),
  px(x - r + 0.7, 0, r * 2 - 1.4, r * 2, 2.4, TIRE, z),
  px(x - 1, r - 1, 2, 2, 2.7, HUB, z),
];
const axle = (x: number, z: number, r = 3) => [...wheel(x, z, r), ...wheel(x, -z, r)];

const car = (paint: string, roof = paint): Box[] => [
  px(-16.5, 2.6, 33, 4.2, 13, paint),
  px(-9, 6.8, 18, 3.6, 11.6, GLASS),
  px(-8, 10.2, 15.5, 0.9, 11.8, roof),
  px(-9.4, 6.8, 1, 3.6, 11.8, paint),
  px(-0.8, 6.8, 1, 3.6, 11.8, paint),
  px(-17.2, 3, 1, 1.4, 13.2, "#8f8f8c"),
  px(16.3, 3, 1, 1.4, 13.2, "#8f8f8c"),
  px(16.2, 4.8, 0.7, 1.3, 2.4, "#e9e3c4", 4),
  px(16.2, 4.8, 0.7, 1.3, 2.4, "#e9e3c4", -4),
  px(-16.9, 4.8, 0.7, 1.3, 2, "#a32a1e", 4.4),
  px(-16.9, 4.8, 0.7, 1.3, 2, "#a32a1e", -4.4),
  px(8, 2.5, 6, 1.6, 13.3, RUST),
  px(-14, 2.5, 4, 2.2, 13.3, RUST),
  px(2, 6.7, 9, 0.4, 8, RUST),
  ...axle(-10.5, 5.6, 2.6),
  ...axle(10.5, 5.6, 2.6),
];

const bogie = (x: number): Box[] => [px(x - 8, 2, 16, 3, 15, "#2b2a29"), ...axle(x - 5, 8.4, 3), ...axle(x + 5, 8.4, 3)];

const MODELS: Record<PropType, () => Box[]> = {
  carA: () => car("#a9553a"),
  carB: () => car("#7f9aa3", "#8fa9b1"),
  carC: () => car("#cfc6a8"),
  van: () => [
    px(-17, 4, 34, 13, 15, "#74825e"),
    px(-16.4, 16.8, 32.8, 1, 14.4, "#87936f"),
    px(16.7, 10.5, 0.7, 4.6, 12.6, GLASS),
    px(9, 11, 5, 4, 15.4, GLASS),
    px(-14, 11, 4, 4, 15.4, GLASS),
    px(-6, 11, 5, 4, 15.4, GLASS),
    px(16.8, 5.4, 0.7, 2, 2.2, "#e9e3c4", 5),
    px(16.8, 5.4, 0.7, 2, 2.2, "#e9e3c4", -5),
    px(-17.3, 4, 0.8, 1.6, 15.2, "#3b3b39"),
    px(-10, 3.9, 9, 2, 15.3, RUST),
    ...axle(-10, 6.6, 3.2),
    ...axle(10, 6.6, 3.2),
  ],
  truck: () => [
    px(-27, 4.4, 53, 1.6, 8, "#2d2c2b"),
    px(9, 5.5, 9, 12, 17, "#5f7146"),
    px(9.6, 17.4, 8, 0.8, 16, "#6d7f53"),
    px(18, 5.5, 8, 6.4, 13, "#5f7146"),
    px(17.8, 11.9, 0.6, 4.2, 14.6, GLASS),
    px(11, 11.8, 4.5, 4, 17.3, GLASS),
    px(25.8, 6.6, 0.6, 3.6, 8, "#2a2a28"),
    px(25.4, 6.4, 0.9, 2, 2, "#e9e3c4", 5.4),
    px(25.4, 6.4, 0.9, 2, 2, "#e9e3c4", -5.4),
    px(26, 4, 1.4, 1.6, 17, "#3c3b38"),
    px(-27, 6.6, 34, 1, 18, "#6f5a3c"),
    px(-27, 7.4, 34, 4.4, 1, "#5f7146", 8.6),
    px(-27, 7.4, 34, 4.4, 1, "#5f7146", -8.6),
    px(-27, 7.4, 1, 4.4, 18, "#54653d"),
    px(6, 7.4, 1, 5.4, 18, "#54653d"),
    px(-18, 7.3, 8, 2, 18.6, RUST),
    ...axle(18, 7.4, 3.6),
    ...axle(-12, 7.4, 3.6),
    ...axle(-21, 7.4, 3.6),
  ],
  bus: () => [
    px(-36, 3.4, 72, 8, 20, "#c6a767"),
    px(-36, 11.2, 72, 6.6, 19.6, GLASS),
    px(-36, 17.6, 72, 3.2, 20, "#d9d0b4"),
    px(-36, 6.6, 72, 1.4, 20.3, "#a24a33"),
    ...[-36, -25, -14, -3, 8, 19, 30].map((x) => px(x, 11.2, 1.6, 6.6, 20, "#d9d0b4")),
    px(35.6, 11, 0.8, 6.8, 17, GLASS),
    px(35.7, 5, 0.8, 2, 2.4, "#e9e3c4", 7),
    px(35.7, 5, 0.8, 2, 2.4, "#e9e3c4", -7),
    px(24, 4, 5.5, 13, 20.4, "#8d8a80"),
    px(-20, 3.3, 13, 2.4, 20.4, RUST),
    px(3, 3.3, 9, 1.8, 20.4, RUST),
    px(-30, 20.6, 16, 0.8, 9, RUST),
    ...axle(-22, 8.8, 3.8),
    ...axle(19, 8.8, 3.8),
  ],
  btr: () => [
    px(-29, 5, 56, 6, 19, "#5c6841"),
    px(-27, 11, 48, 4.4, 17, "#66724a"),
    px(27, 6.5, 4, 4, 17, "#525d39"),
    px(21, 11, 4, 2.6, 17, "#525d39"),
    px(0, 15.4, 9, 3.4, 8, "#5c6841"),
    px(9, 16.4, 13, 1, 1, "#2b2c29"),
    px(-18, 15.3, 7, 0.8, 7, "#4c5736"),
    px(12, 15.3, 4, 0.8, 5, "#4c5736", 4),
    px(-12, 8.4, 12, 1.4, 19.4, RUST),
    px(14, 5.6, 9, 1.6, 19.4, RUST),
    ...[-22, -8, 6, 20].flatMap((x) => axle(x, 9, 4.2)),
  ],
  tractor: () => [
    px(-2, 6, 19, 6.4, 7, "#3f6f9a"),
    px(16.6, 6.6, 1, 5, 6, "#2f3234"),
    px(-13, 7, 12, 4, 10, "#9a3a2a"),
    px(-13, 11, 11.4, 7, 11.4, GLASS),
    px(-13.6, 17.8, 12.6, 1.2, 12.4, "#9a3a2a"),
    px(10, 12.4, 1.2, 5, 1.2, "#3a3532"),
    px(2, 9.4, 8, 2, 7.3, RUST),
    ...axle(-9.5, 6.4, 6.4),
    ...axle(12, 5, 3.4),
  ],
  helicopter: () => [
    px(-26, 5, 48, 14, 15, "#66704f"),
    px(-24, 19, 40, 2, 13, "#5a6446"),
    px(21, 6, 7, 10, 13, "#5a6446"),
    px(22, 10, 7, 7.4, 12.4, GLASS),
    px(-14, 20.6, 28, 5, 9, "#59633f"),
    px(12, 21, 4, 3.4, 8, "#2f322c"),
    px(-70, 13, 46, 5, 5, "#66704f"),
    px(-75, 13, 7, 15, 2, "#5a6446"),
    px(-68, 15, 6, 1, 17, "#5a6446"),
    px(-3, 25.6, 3, 4, 3, "#3b3d38"),
    px(-14, 6, 18, 5, 21, "#59633f"),
    px(-8, 11.4, 5, 5, 15.4, GLASS),
    px(4, 11.4, 5, 5, 15.4, GLASS),
    px(-26, 8, 48, 1.2, 15.3, "#d6d0bd"),
    px(-20, 5.4, 12, 3, 15.4, RUST),
    ...axle(-10, 9.6, 2.8),
    ...axle(18, 3, 2),
  ],
  locomotive: () => [
    px(-56, 5, 112, 4, 21, "#2c2b2a"),
    px(-54, 9, 76, 15, 17, "#3f6b4a"),
    px(-54, 24, 76, 2, 14, "#365d40"),
    px(22, 9, 20, 22, 21, "#3f6b4a"),
    px(21, 31, 22, 1.4, 22, "#2f4f38"),
    px(42, 9, 12, 12, 17, "#3f6b4a"),
    px(24, 22, 16, 6, 21.4, GLASS),
    px(-54, 14, 76, 2, 17.4, "#c9a23a"),
    px(22, 14, 20, 2, 21.4, "#c9a23a"),
    px(-40, 26, 6, 3, 6, "#2f322c"),
    px(-20, 25.8, 12, 1.4, 10, RUST),
    px(-52, 9.6, 12, 4, 17.4, RUST),
    px(54, 11, 0.8, 3, 3, "#e9e3c4", 5),
    px(54, 11, 0.8, 3, 3, "#e9e3c4", -5),
    ...bogie(-36),
    ...bogie(36),
  ],
  wagon: () => [
    px(-50, 7, 100, 2, 22, "#3a302a"),
    px(-50, 9, 100, 15, 1.4, "#84492c", 10.6),
    px(-50, 9, 100, 15, 1.4, "#84492c", -10.6),
    px(-50, 9, 1.4, 15, 22, "#743f26"),
    px(48.6, 9, 1.4, 15, 22, "#743f26"),
    ...[-38, -25, -12, 1, 14, 27, 40].map((x) => px(x, 8, 1.6, 16.4, 23.6, "#6a3a23")),
    px(-48, 9, 96, 7, 19, "#4b4642"),
    ...bogie(-36),
    ...bogie(36),
  ],
  tank: () => [
    px(-50, 6, 100, 2, 14, "#2c2b2a"),
    px(-47, 9, 94, 14, 18, "#77736a"),
    px(-46, 11.5, 92, 9, 22, "#77736a"),
    px(-46.5, 7.5, 93, 17, 11, "#8a857a"),
    px(-4, 24, 8, 3.4, 8, "#5f5b53"),
    px(-20, 9, 9, 14.4, 18.6, RUST),
    px(24, 7.4, 6, 17.4, 11.6, RUST),
    px(-47, 15, 94, 1.6, 22.4, "#c9a23a"),
    ...bogie(-36),
    ...bogie(36),
  ],
  coach: () => [
    px(-58, 6, 116, 3, 20, "#2c2b2a"),
    px(-58, 9, 116, 18, 22, "#4c6b45"),
    px(-58, 27, 116, 2, 19, "#7b7a72"),
    ...[-50, -40, -30, -20, -10, 0, 10, 20, 30, 40].map((x) => px(x, 17, 6, 6, 22.4, GLASS)),
    px(-58, 14, 116, 1.4, 22.4, "#c9a23a"),
    px(50, 9, 5, 16, 22.4, "#3c5636"),
    px(-36, 9, 14, 3.4, 22.5, RUST),
    px(8, 28.8, 20, 0.6, 14, RUST),
    ...bogie(-42),
    ...bogie(42),
  ],
  boat: () => [
    px(-16, 0, 30, 4, 10, "#6a7d86"),
    px(14, 1, 5, 4, 6, "#6a7d86"),
    px(-15, 3.6, 28, 1.6, 7.6, "#4b3d2c"),
    px(-6, 4, 2, 2, 9, "#8b7a5e"),
    px(4, 4, 2, 2, 9, "#8b7a5e"),
    px(-12, 0, 8, 2.4, 10.3, RUST),
  ],
  bumper: () => [
    px(-7, 0.6, 14, 2, 10.6, "#26262a"),
    px(-6, 2.4, 12, 3.6, 8.6, "#c39a2c"),
    px(-2, 5.8, 3, 3.6, 7, "#3a2c28"),
    px(4, 6, 0.8, 3, 3, "#26262a"),
    px(-6, 5.8, 0.7, 16, 0.7, "#8c8c88"),
    px(-3, 2.6, 6, 1.6, 9, RUST),
  ],
  bench: () => [
    px(-1.6, 3.4, 4, 0.8, 14, "#7d6748"),
    px(-2, 4, 0.8, 4.4, 14, "#6d583c"),
    px(-1.4, 0, 3.4, 3.4, 1.4, "#8d8b84", 5),
    px(-1.4, 0, 3.4, 3.4, 1.4, "#8d8b84", -5),
  ],
};

/** Bounds of a model in block units, used by the walking collision layer. */
export function propBounds(type: PropType) {
  const boxes = MODELS[type]();
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const [x, y, w, h, d, , z = 0] of boxes) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x + w);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y + h);
    minZ = Math.min(minZ, z - d / 2);
    maxZ = Math.max(maxZ, z + d / 2);
  }
  return { minX: minX * UNIT, maxX: maxX * UNIT, minY: minY * UNIT, maxY: maxY * UNIT, minZ: minZ * UNIT, maxZ: maxZ * UNIT };
}

/** One instanced mesh per vehicle type. */
export function buildProps(list: PropPlacement[], material: THREE.Material) {
  const group = new THREE.Group();
  const byType = new Map<PropType, PropPlacement[]>();
  for (const p of list) byType.set(p.type, [...(byType.get(p.type) ?? []), p]);
  const dummy = new THREE.Object3D();
  for (const [type, items] of byType) {
    const mesh = new THREE.InstancedMesh(buildVoxelGeometry(MODELS[type](), UNIT), material, items.length);
    items.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** The flying Mi-8: body plus a separately spinning rotor. */
export function buildFlyingHelicopter(material: THREE.Material) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(buildVoxelGeometry(MODELS.helicopter(), UNIT), material));
  const rotor = new THREE.Mesh(
    buildVoxelGeometry([px(-58, 0, 116, 0.8, 3.4, "#2e302c"), px(-1.7, 0.1, 3.4, 0.8, 116, "#2e302c")], UNIT),
    material,
  );
  rotor.position.set(-1.5 * UNIT, 29.6 * UNIT, 0);
  const tail = new THREE.Mesh(buildVoxelGeometry([px(-9, -0.6, 18, 1.2, 0.6, "#2e302c"), px(-0.6, -9, 1.2, 18, 0.6, "#2e302c")], UNIT), material);
  tail.position.set(-72 * UNIT, 26 * UNIT, 0.3);
  group.add(rotor, tail);
  return { group, rotor, tail };
}

/** Red-and-white barrier arm, pivot at the origin. */
export function buildBarrier(material: THREE.Material) {
  const boxes: Box[] = [px(-5, -1.4, 5, 3, 3, "#4a4a48")];
  for (let i = 0; i < 10; i++) boxes.push(px(i * 5.6, -0.7, 5.6, 1.4, 1.2, i % 2 ? "#e8e4da" : "#c02e22"));
  return new THREE.Mesh(buildVoxelGeometry(boxes, UNIT), material);
}

/* ───────────────────────── lettering ───────────────────────── */

const FONT: Record<string, string> = {
  А: "01110 10001 10001 11111 10001 10001 10001",
  Б: "11111 10000 10000 11110 10001 10001 11110",
  В: "11110 10001 10001 11110 10001 10001 11110",
  Г: "11111 10000 10000 10000 10000 10000 10000",
  Д: "00110 01010 01010 01010 01010 11111 10001",
  Е: "11111 10000 10000 11110 10000 10000 11111",
  Ж: "10101 10101 01110 00100 01110 10101 10101",
  И: "10001 10001 10011 10101 11001 10001 10001",
  Й: "10101 10001 10011 10101 11001 10001 10001",
  К: "10001 10010 10100 11000 10100 10010 10001",
  Л: "00111 01001 01001 01001 01001 01001 10001",
  М: "10001 11011 10101 10101 10001 10001 10001",
  Н: "10001 10001 10001 11111 10001 10001 10001",
  О: "01110 10001 10001 10001 10001 10001 01110",
  П: "11111 10001 10001 10001 10001 10001 10001",
  Р: "11110 10001 10001 11110 10000 10000 10000",
  С: "01110 10001 10000 10000 10000 10001 01110",
  Т: "11111 00100 00100 00100 00100 00100 00100",
  У: "10001 10001 10001 01111 00001 10001 01110",
  Ч: "10001 10001 10001 01111 00001 00001 00001",
  Ш: "10101 10101 10101 10101 10101 10101 11111",
  Щ: "101010 101010 101010 101010 101010 111111 000001",
  Ы: "100001 100001 111001 100101 100101 100101 111001",
  Ь: "10000 10000 11110 10001 10001 10001 11110",
  Э: "01110 10001 00001 00111 00001 10001 01110",
  Я: "01111 10001 10001 01111 00101 01001 10001",
  З: "01110 10001 00001 00110 00001 10001 01110",
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110",
  "3": "11110 00001 00001 01110 00001 00001 11110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "9": "01110 10001 10001 01111 00001 00010 01100",
};

function letterBoxes(text: string, color: string): Box[] {
  const boxes: Box[] = [];
  let x = 0;
  for (const ch of text) {
    const rows = FONT[ch]?.split(" ");
    if (!rows) {
      x += 3;
      continue;
    }
    rows.forEach((row, r) => {
      for (const run of row.matchAll(/1+/g)) boxes.push(px(x + run.index, 6 - r, run[0].length, 1, 1.2, color));
    });
    x += rows[0].length + 1;
  }
  const shift = (x - 1) / 2;
  for (const b of boxes) b[0] -= shift;
  return boxes;
}

/** All signs of the map merged into a single mesh. */
export function buildTexts(list: TextPlacement[], material: THREE.Material) {
  const matrix = new THREE.Matrix4();
  const parts = list.map((t) => {
    const g = buildVoxelGeometry(letterBoxes(t.text, t.color), t.unit);
    g.applyMatrix4(matrix.makeRotationY(t.yaw));
    g.applyMatrix4(matrix.makeTranslation(t.x, t.y, t.z));
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, material);
  parts.forEach((g) => g.dispose());
  mesh.castShadow = true;
  return mesh;
}

export function buildWires(list: Wire[]) {
  const pos: number[] = [];
  const SEGMENTS = 14;
  for (const { from, to, sag } of list) {
    for (let i = 0; i < SEGMENTS; i++) {
      for (const t of [i / SEGMENTS, (i + 1) / SEGMENTS]) {
        pos.push(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1f2224, transparent: true, opacity: 0.8 }));
}
