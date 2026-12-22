// Геометрия из кубиков с цветом вершин — для персонажей, оружия и предметов.
const THREE = window.THREE;

const FACE_SHADE = [0.74, 0.74, 1, 0.55, 0.88, 0.88]; // +x -x +y -y +z -z
const FACE_VERTS = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
];

// boxes: [x, y, z, w, h, d, '#rrggbb'] в пикселях модели, pivot вычитается.
export function boxesGeometry(boxes, scale, pivot = [0, 0, 0]) {
  const position = [];
  const color = [];
  const index = [];
  const c = new THREE.Color();
  let n = 0;
  for (const [x, y, z, w, h, d, hex] of boxes) {
    c.set(hex);
    for (let f = 0; f < 6; f++) {
      for (const [vx, vy, vz] of FACE_VERTS[f]) {
        position.push((x + vx * w - pivot[0]) * scale, (y + vy * h - pivot[1]) * scale, (z + vz * d - pivot[2]) * scale);
        color.push(c.r * FACE_SHADE[f], c.g * FACE_SHADE[f], c.b * FACE_SHADE[f]);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      n += 4;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}
