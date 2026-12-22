import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { G } from "./builder";

type P3 = [number, number, number];
interface Beam {
  a: P3;
  b: P3;
  t: number;
  color: string;
}

const beam = (a: P3, b: P3, t: number, color: string): Beam => ({ a, b, t, color });
const X = new THREE.Vector3(1, 0, 0);

/** merges square beams with arbitrary direction into one vertex-coloured geometry */
function beams(list: Beam[]) {
  const color = new THREE.Color();
  const parts = list.map(({ a, b, t, color: hex }) => {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const len = dir.length();
    const g = new THREE.BoxGeometry(len, t, t);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(X, dir.normalize()));
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    color.set(hex);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(colors, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return merged;
}

const block = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): Beam[] => {
  // a box expressed as a beam only works for square sections, so stack slices
  const slices = Math.max(1, Math.round(d / h));
  return Array.from({ length: slices }, (_, i) => {
    const zc = z - d / 2 + ((i + 0.5) * d) / slices;
    return beam([x - w / 2, y + h / 2, zc], [x + w / 2, y + h / 2, zc], h, color);
  });
};

const STEEL = "#b9bdb8";
const YELLOW = "#d9a321";
const RUST = "#8a5330";

/** Everything in the amusement park and on the square that moves. */
export class Rides {
  readonly group = new THREE.Group();
  private wheel: THREE.Mesh;
  private cabins: THREE.InstancedMesh;
  private carousel: THREE.Group;
  private boats: THREE.Mesh[] = [];
  private rings: THREE.Mesh[] = [];
  private nucleus: THREE.Mesh;
  private dummy = new THREE.Object3D();
  private readonly N = 18;
  private readonly R = 12.5;
  private readonly hub = new THREE.Vector3(104.5, G + 16.4, 39.5);

  constructor(material: THREE.Material) {
    const { N, R, hub } = this;

    /* Ferris wheel */
    const list: Beam[] = [beam([0, 0, -2.4], [0, 0, 2.4], 0.7, RUST)];
    const at = (k: number, r: number, z: number): P3 => {
      const a = (k / N) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    };
    for (let k = 0; k < N; k++) {
      for (const z of [-1.1, 1.1]) {
        list.push(beam(at(k, R, z), at(k + 1, R, z), 0.28, STEEL));
        list.push(beam(at(k, R * 0.62, z), at(k + 1, R * 0.62, z), 0.16, STEEL));
        list.push(beam([0, 0, z * 1.6], at(k, R, z), 0.2, k % 3 ? STEEL : RUST));
      }
      list.push(beam(at(k, R, -1.1), at(k, R, 1.1), 0.2, RUST));
    }
    this.wheel = new THREE.Mesh(beams(list), material);
    this.wheel.position.copy(hub);
    this.wheel.castShadow = true;

    const legs: Beam[] = [];
    const low = -hub.y + G + 1;
    for (const z of [-2.6, 2.6]) {
      legs.push(beam([0, 0, z], [-7, low, z * 1.5], 0.55, "#7e8f9a"), beam([0, 0, z], [7, low, z * 1.5], 0.55, "#7e8f9a"));
      legs.push(beam([-3.5, low / 2, z * 1.25], [3.5, low / 2, z * 1.25], 0.35, RUST));
    }
    const support = new THREE.Mesh(beams(legs), material);
    support.position.copy(hub);
    support.castShadow = true;

    const cabin = beams([
      ...block(0, -2.3, 0, 1.7, 0.75, 1.5, YELLOW),
      ...block(0, -0.45, 0, 1.9, 0.18, 1.7, YELLOW),
      beam([-0.7, -1.6, 0], [-0.7, -0.4, 0], 0.1, STEEL),
      beam([0.7, -1.6, 0], [0.7, -0.4, 0], 0.1, STEEL),
      beam([0, -0.4, 0], [0, 0, 0], 0.14, STEEL),
      ...block(0, -1.75, 0, 1.4, 0.2, 1.3, RUST),
    ]);
    this.cabins = new THREE.InstancedMesh(cabin, material, N);
    this.cabins.castShadow = true;
    this.cabins.frustumCulled = false;

    /* chain carousel */
    this.carousel = new THREE.Group();
    const top: Beam[] = [beam([0, 0, 0], [0, 6.4, 0], 0.7, "#8fa6b0")];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      top.push(beam([0, 6.2, 0], [c * 5, 6.8, s * 5], 0.22, k % 2 ? "#c23f2e" : "#e2dcc8"));
      top.push(beam([c * 5, 6.8, s * 5], [c * 5.9, 1.9, s * 5.9], 0.07, STEEL));
      top.push(...block(c * 5.9, 1.5, s * 5.9, 0.7, 0.3, 0.7, k % 2 ? YELLOW : "#4f86a0"));
    }
    this.carousel.add(new THREE.Mesh(beams(top), material));
    this.carousel.position.set(125.5, G + 1, 38.5);

    /* swing boats */
    const frame: Beam[] = [];
    for (const x of [0, 7]) {
      for (const z of [-2, 2]) frame.push(beam([x - 1.6, 0, z], [x, 6, z], 0.3, "#7e8f9a"), beam([x + 1.6, 0, z], [x, 6, z], 0.3, "#7e8f9a"));
      frame.push(beam([x, 6, -2], [x, 6, 2], 0.3, RUST));
    }
    const frames = new THREE.Mesh(beams(frame), material);
    frames.position.set(75.5, G + 1, 31.5);
    frames.castShadow = true;
    for (const x of [0, 7]) {
      const boat = new THREE.Mesh(
        beams([
          beam([-1.3, -4.8, 0], [0, 0, -1.2], 0.12, STEEL),
          beam([1.3, -4.8, 0], [0, 0, 1.2], 0.12, STEEL),
          ...block(0, -5.2, 0, 3.2, 0.6, 1.2, x ? "#c23f2e" : "#4f86a0"),
          ...block(-1.8, -4.8, 0, 0.7, 0.5, 0.9, YELLOW),
          ...block(1.8, -4.8, 0, 0.7, 0.5, 0.9, YELLOW),
        ]),
        material,
      );
      boat.position.set(75.5 + x, G + 7, 31.5);
      this.boats.push(boat);
      this.group.add(boat);
    }

    /* the atom monument */
    const glow = new THREE.MeshBasicMaterial({ color: 0x9dff7a });
    for (let k = 0; k < 3; k++) {
      const ring: Beam[] = [];
      for (let i = 0; i < 28; i++) {
        const p = (j: number): P3 => [Math.cos((j / 28) * Math.PI * 2) * 4.2, Math.sin((j / 28) * Math.PI * 2) * 1.7, 0];
        ring.push(beam(p(i), p(i + 1), 0.24, "#c7ccd0"));
      }
      const mesh = new THREE.Mesh(beams(ring), material);
      const electron = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), glow);
      electron.name = "electron";
      mesh.add(electron);
      mesh.rotation.z = (k * Math.PI) / 3;
      mesh.position.set(110.5, G + 9.2, 92.5);
      mesh.castShadow = true;
      this.rings.push(mesh);
      this.group.add(mesh);
    }
    this.nucleus = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), glow);
    this.nucleus.position.set(110.5, G + 9.2, 92.5);
    const mast = new THREE.Mesh(beams([beam([110.5, G + 4, 92.5], [110.5, G + 8.6, 92.5], 0.5, "#9aa0a4")]), material);

    this.group.add(this.wheel, support, this.cabins, this.carousel, frames, this.nucleus, mast);
  }

  update(time: number) {
    const spin = time * 0.11;
    this.wheel.rotation.z = spin;
    for (let k = 0; k < this.N; k++) {
      const a = spin + (k / this.N) * Math.PI * 2;
      this.dummy.position.set(this.hub.x + Math.cos(a) * this.R, this.hub.y + Math.sin(a) * this.R, this.hub.z);
      this.dummy.rotation.set(0, 0, Math.sin(time * 1.3 + k * 1.7) * 0.07);
      this.dummy.updateMatrix();
      this.cabins.setMatrixAt(k, this.dummy.matrix);
    }
    this.cabins.instanceMatrix.needsUpdate = true;
    this.carousel.rotation.y = time * 0.22;
    this.boats.forEach((boat, i) => (boat.rotation.z = Math.sin(time * 0.9 + i * 1.4) * 0.3));
    this.rings.forEach((ring, k) => {
      ring.rotation.y = time * 0.35 + (k * Math.PI) / 3;
      const a = time * 2.1 + k * 2;
      ring.children[0].position.set(Math.cos(a) * 4.2, Math.sin(a) * 1.7, 0);
    });
    this.nucleus.rotation.set(time * 0.7, time * 0.9, 0);
  }
}
