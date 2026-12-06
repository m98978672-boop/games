/* ============================================================
   3DМОДЕЛЕР — 3D-просмотр (ai-modeller/viewer.js, ES module)
   three.js r187 (vendor/), GLTFLoader + OrbitControls + RoomEnvironment.
   Экспортирует window.AI3DViewer — классический app.js вызывает его.
   ============================================================ */
import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { RoomEnvironment } from './vendor/environments/RoomEnvironment.js';

const BG = 0x0d1017;

function createViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);

  // PBR-модели выглядят живыми только с IBL: RoomEnvironment — «комната» подсветки
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
  camera.position.set(2.2, 1.6, 2.6);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(3, 4, 2);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xbfd4ff, 0.6);
  fillLight.position.set(-3, 2, -2);
  scene.add(fillLight);
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  const grid = new THREE.GridHelper(10, 20, 0x2a3140, 0x1a2029);
  grid.position.y = -0.001;
  scene.add(grid);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.4;
  renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; }, { once: true });

  const state = { model: null, frame: 0, homePosition: null, homeTarget: null };

  function resize() {
    const w = container.clientWidth || 320;
    const h = Math.max(220, Math.round(w * 0.72));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(container);
  window.addEventListener('resize', resize);

  function animate() {
    state.frame = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  function frameObject(obj) {
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z, 0.001) * 0.5;
    // ставим модель на «пол»
    obj.position.y -= box.min.y;
    const target = new THREE.Vector3(center.x, (size.y) * 0.5, center.z);
    controls.target.copy(target);
    const dist = radius / Math.sin((camera.fov * Math.PI / 180) / 2) * 1.15;
    const dir = new THREE.Vector3(1, 0.72, 1.15).normalize();
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.near = Math.max(0.01, dist / 100);
    camera.far = dist * 40;
    camera.updateProjectionMatrix();
    state.homePosition = camera.position.clone();
    state.homeTarget = target.clone();
    controls.update();
  }

  function disposeModel() {
    if (!state.model) return;
    scene.remove(state.model);
    state.model.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of Object.keys(m)) {
          const v = m[key];
          if (v && v.isTexture) v.dispose();
        }
        if (m.dispose) m.dispose();
      }
    });
    state.model = null;
  }

  function countTriangles(rootObj) {
    let tris = 0;
    rootObj.traverse((node) => {
      if (!node.isMesh) return;
      const geom = node.geometry;
      if (!geom) return;
      const index = geom.index;
      const position = geom.getAttribute('position');
      const count = index ? index.count : (position ? position.count : 0);
      tris += Math.floor(count / 3);
    });
    return tris;
  }

  async function parse(buf) {
    const loader = new GLTFLoader();
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(buf, '', resolve, reject);
    });
    return gltf;
  }

  return {
    /* Трипо отдаёт signed URL — скачиваем сами и парсим из памяти,
       чтобы не зависеть от CORS заголовков у CDN. */
    async loadFromArrayBuffer(buf) {
      const gltf = await parse(buf);
      disposeModel();
      state.model = gltf.scene;
      scene.add(gltf.scene);
      frameObject(gltf.scene);
      resize();
      return countTriangles(gltf.scene);
    },
    resetView() {
      if (state.homePosition && state.homeTarget) {
        camera.position.copy(state.homePosition);
        controls.target.copy(state.homeTarget);
        controls.autoRotate = true;
        controls.update();
      }
    },
    dispose() {
      cancelAnimationFrame(state.frame);
      disposeModel();
      renderer.dispose();
      pmrem.dispose();
    },
  };
}

window.AI3DViewer = { createViewer };
