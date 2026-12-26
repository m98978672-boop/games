import * as THREE from 'three';

const { visuals, data } = window.SKYHOP_SCENE;
const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#233b65', 280, 620);
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(175, 155, 190);
camera.lookAt(72, 29, -24);

scene.add(new THREE.HemisphereLight('#d7e8ff', '#26355b', 1.35));
const key = new THREE.DirectionalLight('#fff0cf', 2.0);
key.position.set(-95, 170, 115); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -220; key.shadow.camera.right = 220; key.shadow.camera.top = 170; key.shadow.camera.bottom = -170;
key.shadow.camera.near = 1; key.shadow.camera.far = 500; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.5;
scene.add(key);
const fill = new THREE.DirectionalLight('#86dfff', 0.8); fill.position.set(140, 75, -135); scene.add(fill);
const rim = new THREE.DirectionalLight('#ff9fcf', 0.5); rim.position.set(-120, 55, -120); scene.add(rim);

const materialCache = new Map();
function material(item) {
  const key = `${item.color}|${item.material}|${item.transparency}`;
  if (materialCache.has(key)) return materialCache.get(key);
  const neon = item.material === 'Neon';
  const mat = neon ? new THREE.MeshBasicMaterial({ color: item.color, transparent: item.transparency > 0, opacity: 1 - item.transparency, depthWrite: item.transparency < 0.5 }) : new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.78, metalness: item.material === 'Metal' ? 0.4 : 0.03, transparent: item.transparency > 0, opacity: 1 - item.transparency, depthWrite: item.transparency < 0.5 });
  materialCache.set(key, mat); return mat;
}

function matrix(rows) {
  const m = new THREE.Matrix4();
  m.set(rows[0][0], rows[0][1], rows[0][2], 0, rows[1][0], rows[1][1], rows[1][2], 0, rows[2][0], rows[2][1], rows[2][2], 0, 0, 0, 0, 1);
  return m;
}
const cylinderBase = new THREE.Matrix4().makeRotationZ(-Math.PI / 2);
for (const item of visuals) {
  let geometry;
  if (item.shape === 'Ball') geometry = new THREE.SphereGeometry(1, 24, 16);
  else if (item.shape === 'Cylinder') geometry = new THREE.CylinderGeometry(item.size[1] / 2, item.size[2] / 2, item.size[0], 48, 1, false);
  else geometry = new THREE.BoxGeometry(item.size[0], item.size[1], item.size[2]);
  const mesh = new THREE.Mesh(geometry, material(item));
  if (item.shape === 'Ball') mesh.scale.set(item.size[0] / 2, item.size[1] / 2, item.size[2] / 2);
  mesh.position.set(...item.position);
  const orient = matrix(item.orientation);
  if (item.shape === 'Cylinder') orient.multiply(cylinderBase);
  mesh.quaternion.setFromRotationMatrix(orient);
  mesh.castShadow = item.castShadow && item.transparency < 0.4;
  mesh.receiveShadow = item.transparency < 0.4;
  scene.add(mesh);
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,245,190,0.95)'); g.addColorStop(0.18, 'rgba(255,222,125,0.7)'); g.addColorStop(0.5, 'rgba(255,205,95,0.22)'); g.addColorStop(1, 'rgba(255,205,95,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const glow = glowTexture();
for (const star of data.stars) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
  sprite.position.set(...star.position); sprite.scale.set(4.2, 4.2, 1); scene.add(sprite);
}

function labelSprite(title, color, width = 18) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 160; const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(16,28,52,0.83)'; ctx.strokeStyle = color; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(8, 8, 752, 144, 30); ctx.fill(); ctx.stroke();
  ctx.font = 'bold 54px Arial, DejaVu Sans, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f4f9ff'; ctx.fillText(title, 384, 82);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })); sprite.scale.set(width, width * 160 / 768, 1); return sprite;
}
for (const island of data.islands) {
  if (island.id === 0 || island.id === 5) {
    const label = labelSprite(island.id === 0 ? 'СТАРТ • 0/5' : 'ФИНИШ • 5/5', island.accent, 24);
    label.position.set(island.position[0], island.position[1] + (island.id === 5 ? 18 : 13), island.position[2]); scene.add(label);
  }
}

function avatar() {
  const group = new THREE.Group(); const p = data.spawn.position;
  const skin = new THREE.MeshStandardMaterial({ color: '#ffd49a', roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: '#65ffd3', roughness: 0.7 });
  const pants = new THREE.MeshStandardMaterial({ color: '#344d73', roughness: 0.8 });
  const box = (size, pos, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat); m.position.set(...pos); m.castShadow = true; group.add(m); return m; };
  box([1.8, 1.8, 1.2], [0, 3.9, 0], skin); box([2.1, 2.1, 1.1], [0, 1.8, 0], shirt);
  box([0.75, 1.8, 0.85], [-0.65, 0, 0], pants); box([0.75, 1.8, 0.85], [0.65, 0, 0], pants);
  box([0.7, 1.8, 0.8], [-1.45, 1.8, 0], skin); box([0.7, 1.8, 0.8], [1.45, 1.8, 0], skin);
  box([0.22, 0.18, 0.06], [-0.38, 4.05, 0.62], pants); box([0.22, 0.18, 0.06], [0.38, 4.05, 0.62], pants);
  box([0.65, 0.12, 0.06], [0, 3.65, 0.62], pants);
  group.position.set(p[0], p[1] + 0.9, p[2]); scene.add(group);
}
avatar();

const skyStars = new THREE.BufferGeometry(); const skyPositions = [];
for (let i = 0; i < 260; i++) {
  const x = Math.sin(i * 127.1) * 380; const y = 65 + ((i * 73) % 160); const z = -160 - ((i * 47) % 260);
  skyPositions.push(x, y, z);
}
skyStars.setAttribute('position', new THREE.Float32BufferAttribute(skyPositions, 3));
scene.add(new THREE.Points(skyStars, new THREE.PointsMaterial({ color: '#cce6ff', size: 0.65, transparent: true, opacity: 0.7, depthWrite: false })));

renderer.render(scene, camera);
window.__skyhopRendered = true;
