import * as THREE from "three";
import { mat } from "./vox";

/* World-space props (1 unit = 1 block). The creature stands at y = 0. */

interface BoxOpts {
  rx?: number;
  ry?: number;
  rz?: number;
  cast?: boolean;
  receive?: boolean;
}

function addBox(
  parent: THREE.Object3D,
  color: string,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  o: BoxOpts = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
  mesh.castShadow = o.cast ?? true;
  mesh.receiveShadow = o.receive ?? true;
  parent.add(mesh);
  return mesh;
}

function grassTuft(parent: THREE.Object3D, x: number, z: number, s: number, rot: number, seed: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  parent.add(g);
  const blades: [dx: number, dz: number, h: number, lean: number, color: string][] = [
    [-0.03, 0.01, 0.26, 0.12, "#8fa86b"],
    [0.02, -0.02, 0.32, -0.06, "#7d9a5d"],
    [0.05, 0.03, 0.2, 0.2, "#a7bd83"],
    [-0.05, -0.03, 0.16, -0.2, "#7d9a5d"],
  ];
  blades.forEach(([dx, dz, h, lean, color], i) => {
    const hh = h * s * (0.85 + ((seed + i) % 3) * 0.08);
    addBox(g, color, 0.036 * s, hh, 0.036 * s, dx * s, hh / 2, dz * s, {
      rz: lean * s * (((seed + i) % 2) * 2 - 1),
      rx: ((seed + i) % 3) * 0.06 - 0.06,
      cast: false,
    });
  });
}

function flower(parent: THREE.Object3D, x: number, z: number, s: number, color: string, stem: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  addBox(g, "#7d9a5d", 0.024, stem, 0.024, 0, stem / 2, 0, { cast: false });
  const top = stem + 0.012;
  addBox(g, color, 0.07 * s, 0.035, 0.07 * s, 0, top, 0, { cast: false });
  addBox(g, "#fbf1df", 0.028 * s, 0.04, 0.028 * s, 0, top + 0.006, -0.012 * s, { cast: false });
  addBox(g, "#7d9a5d", 0.06 * s, 0.02, 0.026, 0.035 * s, stem * 0.42, 0.01, { cast: false, rz: -0.5 });
}

function cheeseWedge(parent: THREE.Object3D, x: number, y: number, z: number, s: number, ry: number): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  const widths = [0.3, 0.245, 0.185, 0.125, 0.065];
  widths.forEach((w, i) => {
    addBox(g, i === 0 ? "#e08a2c" : i % 2 ? "#f2c14e" : "#f6cc62", w * s, 0.046 * s, 0.23 * s, (-0.15 + w / 2) * s, (0.023 + i * 0.046) * s, 0, {
      cast: false,
    });
  });
  addBox(g, "#d8a238", 0.05 * s, 0.04 * s, 0.27 * s, -0.1 * s, 0.14 * s, 0, { cast: false }); // a cheese hole
}

function pebble(parent: THREE.Object3D, x: number, z: number, s: number, ry: number, color: string): void {
  addBox(parent, color, 0.12 * s, 0.07 * s, 0.09 * s, x, 0.035 * s, z, { ry, cast: false });
  addBox(parent, color, 0.07 * s, 0.045 * s, 0.06 * s, x + 0.08 * s, 0.022 * s, z - 0.04 * s, { ry: ry + 0.6, cast: false });
}

/** Turf pedestal, burrow, cheese stash, flowers and a soft shadow-catching floor. */
export function buildDioramaBase(): THREE.Group {
  const root = new THREE.Group();
  root.name = "diorama_base";

  const drum = (rt: number, rb: number, h: number, y: number, color: string, seg = 16) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1), mat(color));
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // stacked plinth with a mossy top
  drum(1.74, 1.77, 0.16, -0.08, "#a9b98a");
  drum(1.77, 1.84, 0.18, -0.25, "#8d6f52");
  drum(1.84, 1.92, 0.28, -0.48, "#d8bf9c");
  drum(1.92, 1.98, 0.11, -0.68, "#b98b64");

  // thin lighter mossy patches on top for a soft terraced feel
  drum(1.48, 1.52, 0.03, 0.012, "#b2c193", 24);
  drum(0.98, 1.02, 0.024, 0.022, "#bccaa0", 24);

  // soft shadow catcher under the plinth
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.ShadowMaterial({ opacity: 0.24, color: 0x3a2c1e }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.742;
  shadow.receiveShadow = true;
  root.add(shadow);

  // burrow mound (back-left)
  const burrow = new THREE.Group();
  burrow.position.set(-0.9, 0, -0.62);
  burrow.rotation.y = 0.95;
  root.add(burrow);
  addBox(burrow, "#8a6b4d", 0.58, 0.2, 0.42, 0, 0.1, 0);
  addBox(burrow, "#947457", 0.38, 0.16, 0.3, 0, 0.27, -0.04);
  addBox(burrow, "#a08a6c", 0.3, 0.05, 0.12, 0.01, 0.39, -0.06);
  addBox(burrow, "#2c2118", 0.2, 0.17, 0.05, 0.01, 0.11, 0.208, { cast: false });
  addBox(burrow, "#b6a58c", 0.28, 0.055, 0.11, 0.01, 0.225, 0.19);
  addBox(burrow, "#b6a58c", 0.06, 0.12, 0.1, -0.15, 0.1, 0.17);
  addBox(burrow, "#b6a58c", 0.06, 0.12, 0.1, 0.17, 0.1, 0.17);
  addBox(burrow, "#9aab77", 0.34, 0.035, 0.2, 0, 0.36, 0.02, { cast: false });
  grassTuft(burrow, -0.19, -0.14, 0.55, 0.4, 3);
  grassTuft(burrow, 0.2, -0.1, 0.5, 1.2, 5);

  // little cheese stash on a crate (back-right)
  const stash = new THREE.Group();
  stash.position.set(0.97, 0, -0.58);
  stash.rotation.y = -0.72;
  root.add(stash);
  addBox(stash, "#b98c5c", 0.38, 0.05, 0.32, 0, 0.025, 0);
  addBox(stash, "#c49a6a", 0.36, 0.11, 0.3, 0, 0.105, 0);
  addBox(stash, "#a97a4c", 0.37, 0.03, 0.05, 0, 0.16, -0.11, { cast: false });
  addBox(stash, "#a97a4c", 0.37, 0.03, 0.05, 0, 0.16, 0.11, { cast: false });
  cheeseWedge(stash, 0.02, 0.165, 0.02, 0.72, 0.25);
  cheeseWedge(stash, -0.28, 0.0, 0.22, 0.55, 1.1);
  addBox(stash, "#d9b47a", 0.16, 0.2, 0.14, 0.37, 0.1, 0.14, { ry: 0.4, rz: 0.08 });
  addBox(stash, "#c9a265", 0.165, 0.035, 0.145, 0.37, 0.11, 0.14, { ry: 0.4, rz: 0.08, cast: false });

  // grass tufts and flowers around the rim
  const tufts: [angle: number, radius: number, s: number][] = [
    [0.68, 1.61, 0.72],
    [0.95, 1.39, 0.95],
    [1.35, 1.55, 0.8],
    [1.74, 1.32, 0.9],
    [2.2, 1.53, 1.0],
    [2.64, 1.36, 0.82],
    [3.1, 1.55, 1.05],
    [3.55, 1.40, 0.9],
    [4.0, 1.56, 1.0],
    [4.46, 1.34, 0.85],
    [4.94, 1.53, 1.0],
    [5.36, 1.38, 0.82],
    [5.72, 1.60, 0.72],
  ];
  tufts.forEach(([a, r, s], i) => {
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    grassTuft(root, x, z, s, a * 1.7, i);
  });

  const flowers: [angle: number, radius: number, color: string, stem: number][] = [
    [0.82, 1.50, "#f2b8c0", 0.2],
    [1.5, 1.44, "#f4d77a", 0.26],
    [2.42, 1.44, "#fbf1e2", 0.2],
    [3.35, 1.46, "#f2b8c0", 0.24],
    [4.25, 1.44, "#f4d77a", 0.21],
    [5.15, 1.48, "#fbf1e2", 0.25],
    [5.6, 1.46, "#f2b8c0", 0.18],
  ];
  flowers.forEach(([a, r, color, stem], i) => {
    flower(root, Math.sin(a) * r, Math.cos(a) * r, 0.9 + (i % 3) * 0.12, color, stem);
  });

  const pebbles: [angle: number, radius: number, s: number, color: string][] = [
    [1.15, 1.29, 0.9, "#b5a892"],
    [2.0, 1.19, 0.8, "#a09280"],
    [2.9, 1.26, 0.9, "#b5a892"],
    [3.75, 1.21, 0.75, "#9f9484"],
    [4.7, 1.24, 0.9, "#b5a892"],
    [5.55, 1.22, 0.8, "#a09280"],
  ];
  pebbles.forEach(([a, r, s, c], i) => {
    pebble(root, Math.sin(a) * r, Math.cos(a) * r, s, i * 0.9, c);
  });

  return root;
}
