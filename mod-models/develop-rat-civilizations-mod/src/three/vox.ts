import * as THREE from "three";

/** One voxel pixel in world units: 16 px = 1 block. */
export const P = 1 / 16;

export type MatStyle = "matte" | "metal" | "glow";

const STYLE_OPTS: Record<MatStyle, THREE.MeshStandardMaterialParameters> = {
  matte: { roughness: 0.86, metalness: 0.02 },
  metal: { roughness: 0.33, metalness: 0.62 },
  glow: { roughness: 0.65, metalness: 0.0, emissiveIntensity: 0.45 },
};

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

/** Cached standard material. All geometry looks flat and toy-like. */
export function mat(color: string, style: MatStyle = "matte"): THREE.MeshStandardMaterial {
  const key = `${color}:${style}`;
  const hit = materialCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color, ...STYLE_OPTS[style] });
  if (style === "glow") m.emissive = new THREE.Color(color);
  materialCache.set(key, m);
  return m;
}

export interface PlaceOpts {
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  cast?: boolean;
  receive?: boolean;
  noShadow?: boolean;
}

const geoCache = new Map<string, THREE.BufferGeometry>();

function cachedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const hit = geoCache.get(key);
  if (hit) return hit;
  const g = make();
  geoCache.set(key, g);
  return g;
}

function boxGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  return cachedGeo(`b:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
}

/** Cylinder / cone geometry converted to flat-shaded facets so it matches the voxel look. */
function facetGeometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  return cachedGeo(key, () => {
    const g = make();
    const flat = g.index ? g.toNonIndexed() : g;
    flat.computeVertexNormals();
    return flat;
  });
}

function applyPlacement(obj: THREE.Object3D, x: number, y: number, z: number, o?: PlaceOpts): void {
  obj.position.set(x, y, z);
  if (o) {
    obj.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    obj.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  }
}

/** Box in voxel pixels, parent group is expected to be scaled by P at the top. */
export function bx(
  parent: THREE.Object3D,
  color: string,
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
  o?: PlaceOpts,
  style: MatStyle = "matte",
): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeometry(w, h, d), mat(color, style));
  applyPlacement(mesh, x, y, z, o);
  mesh.castShadow = !(o?.cast === false || o?.noShadow);
  mesh.receiveShadow = !(o?.receive === false);
  parent.add(mesh);
  return mesh;
}

export function cyl(
  parent: THREE.Object3D,
  color: string,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  x = 0,
  y = 0,
  z = 0,
  segments = 8,
  o?: PlaceOpts,
  style: MatStyle = "matte",
): THREE.Mesh {
  const geo = facetGeometry(
    `c:${radiusTop}:${radiusBottom}:${height}:${segments}`,
    () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments, 1),
  );
  const mesh = new THREE.Mesh(geo, mat(color, style));
  applyPlacement(mesh, x, y, z, o);
  mesh.castShadow = !(o?.cast === false || o?.noShadow);
  mesh.receiveShadow = !(o?.receive === false);
  parent.add(mesh);
  return mesh;
}

export function cone(
  parent: THREE.Object3D,
  color: string,
  radius: number,
  height: number,
  x = 0,
  y = 0,
  z = 0,
  segments = 4,
  o?: PlaceOpts,
  style: MatStyle = "matte",
): THREE.Mesh {
  const geo = facetGeometry(
    `k:${radius}:${height}:${segments}`,
    () => new THREE.ConeGeometry(radius, height, segments, 1),
  );
  const mesh = new THREE.Mesh(geo, mat(color, style));
  applyPlacement(mesh, x, y, z, o);
  mesh.castShadow = !(o?.cast === false || o?.noShadow);
  mesh.receiveShadow = !(o?.receive === false);
  parent.add(mesh);
  return mesh;
}

/** Helper to create an empty, named pivot group. */
export function grp(
  parent: THREE.Object3D,
  name: string,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  g.rotation.set(rx, ry, rz);
  parent.add(g);
  return g;
}

export function setShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
    }
  });
}
