import * as pc from 'playcanvas';
import { scanSafeScript, replaceScriptObjectName, removeScriptObjectCommands } from './safe-script.js';
import { createDefaultBotConfig, chooseBotAction, BOT_MAX_RULES } from './bot-ai.js';
import { createWedgeGeometry } from './mesh-primitives.js';
import {
  createDefaultProject,
  MAX_OBJECTS,
  MAX_SCRIPT_COUNT,
  parseProjectJson,
  safeProjectTitle,
  serializeProject,
  validateProject,
} from './project.js';

const STORAGE_KEY = 'playverse-studio:project:v1';
const HISTORY_LIMIT = 60;
const $ = (selector) => document.querySelector(selector);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round = (value, digits = 3) => Number(Number(value).toFixed(digits));
const COLOR_PALETTE = ['#8cd6ff', '#ffbd69', '#c7a6ff', '#80dcab', '#f28d91', '#f0d77a', '#f19cdb'];
const TYPE_LABELS = {
  box: 'Блок', sphere: 'Сфера', cylinder: 'Цилиндр', cone: 'Конус', capsule: 'Капсула',
  plane: 'Плоскость', sprite: '2D-спрайт', wedge: 'Скос', truss: 'Ферма',
};
const TYPE_GLYPHS = { box: '▰', sphere: '●', cylinder: '▤', cone: '▲', capsule: '⬭', plane: '▱', sprite: '▧', wedge: '◢', truss: '▦' };
const BOT_CONDITION_LABELS = { playerVisible: 'Игрок в радиусе зрения', playerNear: 'Игрок рядом', always: 'Всегда' };
const BOT_ACTION_LABELS = { follow: 'Преследовать', patrol: 'Патрулировать', hold: 'Стоять', flee: 'Отступать' };

function parseHex(value) {
  const match = /^#([0-9a-f]{6})$/i.exec(value || '');
  if (!match) return new pc.Color(0.55, 0.84, 1);
  const hex = match[1];
  return new pc.Color(
    Number.parseInt(hex.slice(0, 2), 16) / 255,
    Number.parseInt(hex.slice(2, 4), 16) / 255,
    Number.parseInt(hex.slice(4, 6), 16) / 255,
  );
}

function vec(value, fallback = [0, 0, 0]) {
  return new pc.Vec3(
    Number.isFinite(Number(value?.[0])) ? Number(value[0]) : fallback[0],
    Number.isFinite(Number(value?.[1])) ? Number(value[1]) : fallback[1],
    Number.isFinite(Number(value?.[2])) ? Number(value[2]) : fallback[2],
  );
}

class PlayverseStudio {
  constructor() {
    this.canvas = $('#world-canvas');
    this.engineReady = false;
    this.engineFailed = false;
    this.entities = new Map();
    this.materials = new Map();
    this.meshes = new Map();
    this.aiState = new Map();
    this.selectionId = null;
    this.tool = 'select';
    this.mode = '3d';
    this.showGrid = true;
    this.history = [];
    this.historyIndex = -1;
    this.pendingHistory = false;
    this.scriptDrafts = new Map();
    this.saveTimer = 0;
    this.toastTimer = 0;
    this.activeTab = 'create';
    this.isPlaying = false;
    this.playSnapshot = '';
    this.spinCommands = new Map();
    this.pressedKeys = new Set();
    this.playerVelocityY = 0;
    this.playerGrounded = false;
    this.orbit = { yaw: 42, pitch: 31, distance: 17, target: [0, 0.55, 0] };
    this.orthoHeight = 12;
    this.pointer = null;
    this.fpsElapsed = 0;
    this.fpsFrames = 0;
    this.fpsLast = 60;

    this.project = this.loadLocalProject();
    this.mode = this.project.mode;
    this.showGrid = this.project.settings.showGrid;
    this.snapping = { ...this.project.settings.snapping };
    this.selectionId = this.project.objects.find((object) => object.role !== 'ground')?.id || this.project.objects[0]?.id || null;
    this.bindUI();
    this.setProjectTitle();
    this.setModeButtons();
    this.refreshAll();
    this.resetHistory();

    try {
      this.initializeEngine();
    } catch (error) {
      this.handleEngineError(error);
    }

    this.status('Готово. Сцена сохранена в этом браузере.');
    window.addEventListener('beforeunload', () => this.flushPendingChanges());
  }

  loadLocalProject() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return createDefaultProject();
      const result = parseProjectJson(saved);
      if (result.ok) return result.project;
      console.warn('Stored Playverse project rejected:', result.errors);
      localStorage.removeItem(STORAGE_KEY);
      this.status('Повреждённая локальная копия сброшена. Создан новый мир.');
    } catch (error) {
      console.warn('Local project storage is unavailable:', error);
    }
    return createDefaultProject();
  }

  initializeEngine() {
    this.app = new pc.Application(this.canvas, {
      graphicsDeviceOptions: { alpha: false, antialias: true, powerPreference: 'high-performance' },
    });
    // Keep the canvas sized by CSS inside the viewport; PlayCanvas updates its
    // drawing buffer from clientWidth/clientHeight without stretching to window size.
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.scene.ambientLight = new pc.Color(0.48, 0.52, 0.61);

    this.cameraEntity = new pc.Entity('EditorCamera');
    this.cameraEntity.addComponent('camera', {
      clearColor: new pc.Color(0.065, 0.081, 0.105),
      fov: 53,
      nearClip: 0.05,
      farClip: 1500,
      frustumCulling: true,
    });
    this.app.root.addChild(this.cameraEntity);

    const sun = new pc.Entity('Sunlight');
    sun.addComponent('light', {
      type: 'directional', color: new pc.Color(1, 0.92, 0.82), intensity: 1.35,
      castShadows: true, shadowResolution: 1024, normalOffsetBias: 0.04,
    });
    sun.setEulerAngles(43, 36, 0);
    this.app.root.addChild(sun);

    this.grid3d = this.createGrid3d();
    this.grid2d = this.createGrid2d();
    this.selectionFrame = this.createSelectionFrame();
    this.app.on('update', (dt) => this.update(dt));
    this.app.start();
    this.engineReady = true;
    this.engineFailed = false;
    $('#canvas-error').hidden = true;
    this.resizeCanvas();
    this.applyCameraMode(true);
    this.rebuildEngineObjects();
    const device = this.app.graphicsDevice;
    const backend = device?.isWebGPU ? 'WebGPU' : (device?.deviceType || 'WebGL2');
    $('#engine-backend').textContent = `PLAYCANVAS · ${String(backend).toUpperCase()}`;
    this.refreshAll();

    if ('ResizeObserver' in window) {
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe($('#canvas-wrap'));
    }
    window.addEventListener('resize', () => this.resizeCanvas());
    this.status('PlayCanvas запущен. Выбирай объекты в сцене или в иерархии.');
  }

  handleEngineError(error) {
    this.engineFailed = true;
    console.error('PlayCanvas startup failed:', error);
    $('#canvas-error').hidden = false;
    $('#canvas-error-message').textContent = 'Не удалось создать WebGL-контекст. Обнови браузер и проверь поддержку WebGL 2; JSON-проект и редактор свойств остаются доступны.';
    $('#engine-backend').textContent = '3D-движок недоступен';
    this.status('3D-движок недоступен. Проект можно продолжать редактировать и скачивать.');
  }

  resizeCanvas() {
    if (!this.app || !this.engineReady) return;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    try { this.app.graphicsDevice.resizeCanvas(width, height); } catch (error) { console.warn('Canvas resize failed:', error); }
  }

  makeMaterial(color, { wireframe = false, emissive = false, surface = 'plastic', transparency = 0, reflectance = 0 } = {}) {
    const material = new pc.StandardMaterial();
    const tint = parseHex(color);
    material.diffuse = tint;
    material.roughness = surface === 'metal' ? 0.28 : surface === 'glass' ? 0.08 : 0.82;
    material.metalness = surface === 'metal' ? Math.max(0.55, reflectance) : reflectance;
    material.opacity = 1 - clamp(transparency, 0, 1);
    if (surface === 'glass' && material.opacity >= 0.999) material.opacity = 0.45;
    material.blendType = material.opacity < 0.999 ? pc.BLEND_NORMAL : pc.BLEND_NONE;
    material.depthWrite = material.opacity >= 0.999;
    if (surface === 'neon') {
      material.emissive = tint;
      material.emissiveIntensity = 1.25;
    }
    if (emissive) {
      material.emissive = tint;
      material.emissiveIntensity = 0.45;
      material.wireframe = wireframe;
      material.depthWrite = false;
      material.depthTest = false;
      material.blendType = pc.BLEND_NORMAL;
      material.opacity = 0.9;
    }
    material.update();
    return material;
  }

  updateMaterial(object, material) {
    if (!material) return;
    const preset = object.surface || 'plastic';
    material.diffuse = parseHex(object.color);
    material.roughness = preset === 'metal' ? 0.28 : preset === 'glass' ? 0.08 : 0.82;
    material.metalness = preset === 'metal' ? Math.max(0.55, object.reflectance || 0) : (object.reflectance || 0);
    material.opacity = 1 - clamp(object.transparency || 0, 0, 1);
    if (preset === 'glass' && material.opacity >= 0.999) material.opacity = 0.45;
    material.blendType = material.opacity < 0.999 ? pc.BLEND_NORMAL : pc.BLEND_NONE;
    material.depthWrite = material.opacity >= 0.999;
    if (preset === 'neon') {
      material.emissive = parseHex(object.color);
      material.emissiveIntensity = 1.25;
    } else {
      material.emissive = new pc.Color(0, 0, 0);
      material.emissiveIntensity = 1;
    }
    material.update();
  }

  createRenderEntity(name, geometry, material, parent = this.app.root) {
    const entity = new pc.Entity(name);
    entity.addComponent('render', { type: geometry, material, castShadows: false, receiveShadows: false });
    parent.addChild(entity);
    return entity;
  }

  createGrid3d() {
    const root = new pc.Entity('Grid3D');
    this.app.root.addChild(root);
    const minor = this.makeMaterial('#34404f');
    const xAxis = this.makeMaterial('#a74753');
    const zAxis = this.makeMaterial('#3b6ba6');
    for (let index = -20; index <= 20; index += 1) {
      const major = index === 0;
      const xLine = this.createRenderEntity(`GridX${index}`, 'box', major ? zAxis : minor, root);
      xLine.setLocalScale(40, 0.012, major ? 0.025 : 0.012);
      xLine.setLocalPosition(0, 0.012, index);
      const zLine = this.createRenderEntity(`GridZ${index}`, 'box', major ? xAxis : minor, root);
      zLine.setLocalScale(major ? 0.025 : 0.012, 0.012, 40);
      zLine.setLocalPosition(index, 0.012, 0);
    }
    root.enabled = this.showGrid && this.mode === '3d';
    return root;
  }

  createGrid2d() {
    const root = new pc.Entity('Grid2D');
    this.app.root.addChild(root);
    const minor = this.makeMaterial('#303b49');
    const xAxis = this.makeMaterial('#a74753');
    const yAxis = this.makeMaterial('#3b8a5c');
    for (let index = -20; index <= 20; index += 1) {
      const major = index === 0;
      const vertical = this.createRenderEntity(`GridVertical${index}`, 'box', major ? yAxis : minor, root);
      vertical.setLocalScale(major ? 0.025 : 0.012, 40, 0.012);
      vertical.setLocalPosition(index, 0, -0.25);
      const horizontal = this.createRenderEntity(`GridHorizontal${index}`, 'box', major ? xAxis : minor, root);
      horizontal.setLocalScale(40, major ? 0.025 : 0.012, 0.012);
      horizontal.setLocalPosition(0, index, -0.25);
    }
    root.enabled = this.showGrid && this.mode === '2d';
    return root;
  }

  createSelectionFrame() {
    const material = this.makeMaterial('#c3f36e', { wireframe: true, emissive: true });
    const frame = this.createRenderEntity('SelectedObjectOutline', 'box', material);
    frame.enabled = false;
    return frame;
  }

  createObjectEntity(object) {
    const material = this.makeMaterial(object.color, {
      surface: object.surface,
      transparency: object.transparency,
      reflectance: object.reflectance,
    });
    const geometry = object.type === 'sprite' ? 'box' : object.type;
    const entity = new pc.Entity(object.name);
    if (object.type === 'wedge') {
      const shape = createWedgeGeometry();
      const mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(shape.positions);
      mesh.setNormals(shape.normals);
      mesh.setIndices(shape.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES, true);
      const instance = new pc.MeshInstance(mesh, material);
      entity.addComponent('render', { meshInstances: [instance], castShadows: true, receiveShadows: true });
      this.meshes.set(object.id, mesh);
    } else if (object.type === 'truss') {
      this.createTrussParts(entity, material);
    } else {
      entity.addComponent('render', { type: geometry, material, castShadows: object.role !== 'player', receiveShadows: true });
    }
    entity.setPosition(vec(object.position));
    entity.setEulerAngles(...object.rotation);
    entity.setLocalScale(vec(object.scale, [1, 1, 1]));
    entity.enabled = object.visible && !(this.mode === '2d' && object.role === 'ground');
    this.app.root.addChild(entity);
    this.entities.set(object.id, entity);
    this.materials.set(object.id, material);
    this.updateMaterial(object, material);
  }

  createTrussParts(parent, material) {
    const addBar = (name, position, scale, rotation = [0, 0, 0]) => {
      const bar = this.createRenderEntity(name, 'box', material, parent);
      bar.setLocalPosition(...position);
      bar.setLocalEulerAngles(...rotation);
      bar.setLocalScale(...scale);
      return bar;
    };
    const edge = 0.45;
    for (const x of [-edge, edge]) {
      for (const z of [-edge, edge]) addBar('TrussPost', [x, 0, z], [0.07, 1, 0.07]);
    }
    for (const y of [-edge, edge]) {
      for (const z of [-edge, edge]) addBar('TrussXBrace', [0, y, z], [1, 0.07, 0.07]);
      for (const x of [-edge, edge]) addBar('TrussZBrace', [x, y, 0], [0.07, 0.07, 1]);
    }
    for (const z of [-edge, edge]) {
      addBar('TrussDiagonal', [0, 0, z], [1.28, 0.045, 0.045], [0, 0, 45]);
      addBar('TrussDiagonal', [0, 0, z], [1.28, 0.045, 0.045], [0, 0, -45]);
    }
    for (const x of [-edge, edge]) {
      addBar('TrussDiagonal', [x, 0, 0], [0.045, 0.045, 1.28], [45, 0, 0]);
      addBar('TrussDiagonal', [x, 0, 0], [0.045, 0.045, 1.28], [-45, 0, 0]);
    }
  }

  destroyObjectEntity(id) {
    const entity = this.entities.get(id);
    if (entity) entity.destroy();
    const mesh = this.meshes.get(id);
    if (mesh) mesh.destroy();
    this.entities.delete(id);
    this.materials.delete(id);
    this.meshes.delete(id);
  }

  rebuildEngineObjects() {
    if (!this.engineReady) return;
    for (const id of [...this.entities.keys()]) this.destroyObjectEntity(id);
    for (const object of this.project.objects) this.createObjectEntity(object);
    this.syncSelectionFrame();
    this.updateSceneCounts();
  }

  syncEntity(object) {
    const entity = this.entities.get(object.id);
    if (!entity) return;
    entity.name = object.name;
    entity.enabled = object.visible && !(this.mode === '2d' && object.role === 'ground');
    entity.setPosition(vec(object.position));
    entity.setEulerAngles(...object.rotation);
    entity.setLocalScale(vec(object.scale, [1, 1, 1]));
    this.updateMaterial(object, this.materials.get(object.id));
    this.syncSelectionFrame();
  }

  syncSelectionFrame() {
    if (!this.selectionFrame || !this.engineReady) return;
    const object = this.project.objects.find((item) => item.id === this.selectionId);
    const entity = object && this.entities.get(object.id);
    if (!object || !entity || this.isPlaying || !object.visible || (this.mode === '2d' && object.role === 'ground')) {
      this.selectionFrame.enabled = false;
      return;
    }
    this.selectionFrame.enabled = true;
    this.selectionFrame.setPosition(entity.getPosition());
    const rotation = entity.getEulerAngles();
    this.selectionFrame.setEulerAngles(rotation.x, rotation.y, rotation.z);
    const size = entity.getLocalScale();
    this.selectionFrame.setLocalScale(Math.max(0.02, size.x * 1.035), Math.max(0.02, size.y * 1.035), Math.max(0.02, size.z * 1.035));
  }

  updateCameraTransform() {
    if (!this.cameraEntity) return;
    if (this.mode === '2d') {
      this.cameraEntity.setPosition(this.orbit.target[0], this.orbit.target[1], this.orbit.target[2] + 30);
      this.cameraEntity.lookAt(this.orbit.target[0], this.orbit.target[1], this.orbit.target[2]);
      return;
    }
    const yaw = this.orbit.yaw * Math.PI / 180;
    const pitch = this.orbit.pitch * Math.PI / 180;
    const distance = this.orbit.distance;
    this.cameraEntity.setPosition(
      this.orbit.target[0] + Math.sin(yaw) * Math.cos(pitch) * distance,
      this.orbit.target[1] + Math.sin(pitch) * distance,
      this.orbit.target[2] + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    this.cameraEntity.lookAt(this.orbit.target[0], this.orbit.target[1], this.orbit.target[2]);
  }

  applyCameraMode(reset = false) {
    if (!this.cameraEntity) return;
    const camera = this.cameraEntity.camera;
    if (this.mode === '2d') {
      camera.projection = pc.PROJECTION_ORTHOGRAPHIC;
      camera.orthoHeight = this.orthoHeight;
    } else {
      camera.projection = pc.PROJECTION_PERSPECTIVE;
      if (reset) this.orbit = { yaw: 42, pitch: 31, distance: 17, target: [0, 0.55, 0] };
    }
    this.updateCameraTransform();
    if (this.grid3d) this.grid3d.enabled = this.showGrid && this.mode === '3d';
    if (this.grid2d) this.grid2d.enabled = this.showGrid && this.mode === '2d';
    for (const object of this.project.objects) {
      const entity = this.entities.get(object.id);
      if (entity) entity.enabled = object.visible && !(this.mode === '2d' && object.role === 'ground');
    }
    this.syncSelectionFrame();
  }

  bindUI() {
    document.querySelectorAll('.dock-tab').forEach((button) => {
      button.addEventListener('click', () => this.activateTab(button.dataset.panel));
    });
    document.querySelectorAll('[data-object-type]').forEach((button) => {
      button.addEventListener('click', () => this.addObject(button.dataset.objectType));
    });
    document.querySelectorAll('[data-tool]').forEach((button) => {
      button.addEventListener('click', () => this.setTool(button.dataset.tool));
    });
    $('#mode-3d').addEventListener('click', () => this.setMode('3d'));
    $('#mode-2d').addEventListener('click', () => this.setMode('2d'));
    $('#play-toggle').addEventListener('click', () => (this.isPlaying ? this.stopPlay() : this.startPlay()));
    $('#new-project').addEventListener('click', () => this.newProject());
    $('#save-project').addEventListener('click', () => this.downloadProject());
    $('#open-project-button').addEventListener('click', () => $('#open-project').click());
    $('#open-project').addEventListener('change', (event) => this.openProjectFile(event));
    $('#undo').addEventListener('click', () => this.undo());
    $('#redo').addEventListener('click', () => this.redo());
    $('#camera-home').addEventListener('click', () => this.homeCamera());
    $('#camera-grid').addEventListener('click', () => this.toggleGrid());
    $('#camera-focus').addEventListener('click', () => this.focusSelection());
    $('#add-object-menu').addEventListener('click', () => this.activateTab('create'));
    $('#duplicate-object').addEventListener('click', () => this.duplicateObject());
    $('#delete-selected').addEventListener('click', () => {
      if (this.selectionId) this.removeObject(this.selectionId);
      else this.showToast('Сначала выбери объект.', 'error');
    });
    $('#clear-scene').addEventListener('click', () => this.clearScene());
    $('#create-bot').addEventListener('click', () => this.addObject('bot'));
    $('#add-bot-rule').addEventListener('click', () => this.addBotRule());
    $('#snap-enabled').addEventListener('change', (event) => this.updateSnapping('enabled', event.target.checked));
    for (const [id, key] of [['snap-move', 'moveStep'], ['snap-rotate', 'rotateStep'], ['snap-scale', 'scaleStep']]) {
      $(`#${id}`).addEventListener('change', (event) => this.updateSnapping(key, event.target.value));
    }
    for (const id of ['bot-speed', 'bot-view', 'bot-radius', 'bot-rate', 'bot-delay']) {
      $(`#${id}`).addEventListener('input', (event) => this.updateBotSetting(id, event.target.value));
    }
    $('#tree-filter').addEventListener('input', () => this.renderHierarchy());
    $('#project-name').addEventListener('input', (event) => this.renameProject(event.target.value));
    $('#project-name').addEventListener('blur', () => this.setProjectTitle());
    $('#script-source').addEventListener('input', () => {
      const selected = this.project.objects.find((object) => object.id === this.selectionId);
      if (selected && $('#script-source').value !== this.getScript(selected.id)) this.scriptDrafts.set(selected.id, $('#script-source').value);
      else if (selected) this.scriptDrafts.delete(selected.id);
      this.scanCurrentScript();
    });
    $('#scan-script').addEventListener('click', () => this.scanCurrentScript(true));
    $('#apply-script').addEventListener('click', () => this.applyCurrentScript());

    $('#inspector-form').addEventListener('change', (event) => this.handleInspectorChange(event));
    $('#inspector-form').addEventListener('input', (event) => {
      if (event.target.matches('input[type="number"]')) this.handleInspectorNumber(event.target);
    });

    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    this.canvas.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    this.canvas.addEventListener('pointermove', (event) => this.onPointerMove(event));
    this.canvas.addEventListener('pointerup', (event) => this.onPointerUp(event));
    this.canvas.addEventListener('pointercancel', () => this.finishPointer());
    this.canvas.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.onKeyUp(event));
    window.addEventListener('blur', () => this.pressedKeys.clear());
  }

  activateTab(name) {
    this.activeTab = name;
    document.querySelectorAll('.dock-tab').forEach((button) => {
      const active = button.dataset.panel === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-panel-content]').forEach((panel) => {
      const active = panel.dataset.panelContent === name;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
    if (name === 'script') this.scanCurrentScript();
    if (name === 'bots') this.renderBotPanel();
  }

  setTool(tool) {
    this.tool = ['select', 'move', 'rotate', 'scale'].includes(tool) ? tool : 'select';
    document.querySelectorAll('[data-tool]').forEach((button) => {
      const active = button.dataset.tool === this.tool;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    this.canvas.style.cursor = this.tool === 'select' ? 'crosshair' : 'grab';
    this.status(`Инструмент: ${{ select: 'выбор', move: 'перемещение', rotate: 'поворот', scale: 'масштаб' }[this.tool]}.`);
  }

  setMode(mode) {
    if (this.isPlaying) return this.showToast('Сначала останови тест мира.', 'error');
    this.mode = mode === '2d' ? '2d' : '3d';
    this.project.mode = this.mode;
    this.setModeButtons();
    if (this.engineReady) this.applyCameraMode();
    $('#viewport-mode-label').textContent = `${this.mode.toUpperCase()} · РЕДАКТОР`;
    this.scheduleSave(true);
    this.renderAll();
    this.status(`Включён режим ${this.mode.toUpperCase()}.`);
  }

  setModeButtons() {
    $('#mode-3d').setAttribute('aria-pressed', String(this.mode === '3d'));
    $('#mode-2d').setAttribute('aria-pressed', String(this.mode === '2d'));
    $('#camera-grid').setAttribute('aria-pressed', String(this.showGrid));
    $('#viewport-mode-label').textContent = `${this.mode.toUpperCase()} · РЕДАКТОР`;
  }

  syncSnapControls() {
    if (!this.snapping) return;
    $('#snap-enabled').checked = this.snapping.enabled;
    $('#snap-move').value = this.snapping.moveStep;
    $('#snap-rotate').value = this.snapping.rotateStep;
    $('#snap-scale').value = this.snapping.scaleStep;
  }

  updateSnapping(key, value) {
    const limits = { moveStep: [0.1, 20], rotateStep: [1, 90], scaleStep: [0.01, 5] };
    if (key === 'enabled') this.snapping.enabled = Boolean(value);
    else {
      const [min, max] = limits[key];
      const number = Number(value);
      if (!Number.isFinite(number)) return this.syncSnapControls();
      this.snapping[key] = round(clamp(number, min, max), 2);
    }
    this.project.settings.snapping = { ...this.snapping };
    this.syncSnapControls();
    this.scheduleSave(true);
  }

  snapValue(value, step) {
    if (!this.snapping?.enabled || !Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return value;
    return round(Math.round(value / step) * step, 3);
  }

  setProjectTitle() {
    $('#project-name').value = this.project.metadata.name;
    document.title = `${this.project.metadata.name} — PLAYVERSE Studio`;
  }

  renameProject(value) {
    this.project.metadata.name = safeProjectTitle(value);
    this.project.metadata.updatedAt = new Date().toISOString();
    document.title = `${this.project.metadata.name} — PLAYVERSE Studio`;
    this.scheduleSave(true);
  }

  refreshAll() {
    this.setProjectTitle();
    this.setModeButtons();
    this.syncSnapControls();
    this.renderAll();
    const selected = this.project.objects.find((object) => object.id === this.selectionId);
    this.setScriptEditor(selected ? this.getScript(selected.id) : '');
  }

  renderAll() {
    this.renderHierarchy();
    this.renderInspector();
    this.renderAssetsSummary();
    this.renderBotPanel();
    this.updateSceneCounts();
    this.updateHistoryButtons();
    this.syncSelectionFrame();
  }

  renderHierarchy() {
    const list = $('#object-tree');
    list.replaceChildren();
    const query = $('#tree-filter').value.trim().toLocaleLowerCase();
    const items = this.project.objects.filter((object) => object.name.toLocaleLowerCase().includes(query));
    $('#hierarchy-count').textContent = String(this.project.objects.length);
    if (!items.length) {
      const empty = document.createElement('li');
      empty.className = 'tree-empty';
      empty.textContent = this.project.objects.length ? 'Нет совпадений по запросу.' : 'Сцена пока пустая. Добавь первый объект слева.';
      list.append(empty);
      return;
    }
    for (const object of items) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `object-row${object.id === this.selectionId ? ' is-selected' : ''}`;
      button.setAttribute('role', 'treeitem');
      button.setAttribute('aria-selected', String(object.id === this.selectionId));
      button.setAttribute('aria-disabled', String(!object.visible));
      const icon = document.createElement('span');
      icon.className = 'object-icon';
      icon.dataset.type = object.role === 'player' ? 'player' : object.role === 'bot' ? 'bot' : object.type;
      icon.textContent = TYPE_GLYPHS[object.type] || '◇';
      const name = document.createElement('span');
      name.className = 'object-row-name';
      name.textContent = object.name;
      const type = document.createElement('span');
      type.className = 'object-row-type';
      type.textContent = object.role === 'player' ? 'PLAYER' : object.role === 'bot' ? 'BOT' : object.type.toUpperCase();
      button.append(icon, name, type);
      button.addEventListener('click', () => this.selectObject(object.id));
      item.append(button);
      list.append(item);
    }
  }

  renderInspector() {
    const object = this.project.objects.find((item) => item.id === this.selectionId);
    $('#inspector-empty').hidden = Boolean(object);
    $('#inspector-form').hidden = !object;
    $('#inspector-kind').textContent = object ? (object.role === 'player' ? 'PLAYER' : object.role === 'bot' ? 'NPC BOT' : object.type.toUpperCase()) : '—';
    if (!object) return;
    $('#prop-name').value = object.name;
    ['x', 'y', 'z'].forEach((axis, index) => {
      $(`#pos-${axis}`).value = round(object.position[index]);
      $(`#rot-${axis}`).value = round(object.rotation[index], 1);
      $(`#scale-${axis}`).value = round(object.scale[index]);
    });
    $('#prop-color').value = object.color;
    $('#color-value').textContent = object.color.toUpperCase();
    $('#prop-visible').checked = object.visible;
    $('#prop-surface').value = object.surface || 'plastic';
    $('#prop-transparency').value = round(object.transparency || 0, 2);
    $('#prop-reflectance').value = round(object.reflectance || 0, 2);
    $('#prop-role').value = object.role;
  }

  renderBotPanel() {
    const bot = this.project.objects.find((object) => object.id === this.selectionId && object.role === 'bot');
    $('#bot-empty').hidden = Boolean(bot);
    $('#bot-controls').hidden = !bot;
    if (!bot) return;
    bot.bot ||= createDefaultBotConfig();
    $('#bot-target-name').textContent = bot.name;
    const values = [
      ['bot-speed', 'bot-speed-value', bot.bot.speed, (value) => Number(value).toFixed(1)],
      ['bot-view', 'bot-view-value', bot.bot.viewDistance, (value) => String(Math.round(value))],
      ['bot-radius', 'bot-radius-value', bot.bot.patrolRadius, (value) => Number(value).toFixed(1)],
      ['bot-rate', 'bot-rate-value', bot.bot.updateRate, (value) => String(Math.round(value))],
      ['bot-delay', 'bot-delay-value', bot.bot.reactionDelay, (value) => Number(value).toFixed(2)],
    ];
    for (const [inputId, outputId, value, format] of values) {
      $(`#${inputId}`).value = value;
      $(`#${outputId}`).textContent = format(value);
      $(`#${inputId}`).disabled = this.isPlaying;
    }
    const state = this.aiState.get(bot.id);
    $('#bot-runtime-status').textContent = this.isPlaying
      ? `В тесте: ${BOT_ACTION_LABELS[state?.action || 'hold'] || 'Ожидание'}. Частота проверки — ${bot.bot.updateRate} Гц.`
      : 'Изменения алгоритма применятся при следующем запуске теста.';
    $('#add-bot-rule').disabled = this.isPlaying || bot.bot.rules.length >= BOT_MAX_RULES;
    this.renderBotRules(bot);
  }

  renderBotRules(bot) {
    const list = $('#bot-rules');
    list.replaceChildren();
    for (let index = 0; index < bot.bot.rules.length; index += 1) {
      const rule = bot.bot.rules[index];
      const card = document.createElement('div');
      card.className = 'bot-rule';
      const header = document.createElement('div');
      header.className = 'bot-rule-top';
      const priority = document.createElement('span');
      priority.textContent = `ПРИОРИТЕТ ${String(index + 1).padStart(2, '0')}`;
      const actions = document.createElement('div');
      actions.className = 'bot-rule-actions';
      const up = document.createElement('button');
      up.type = 'button'; up.textContent = '↑'; up.title = 'Выше'; up.disabled = this.isPlaying || index === 0;
      up.addEventListener('click', () => this.moveBotRule(index, -1));
      const down = document.createElement('button');
      down.type = 'button'; down.textContent = '↓'; down.title = 'Ниже'; down.disabled = this.isPlaying || index === bot.bot.rules.length - 1;
      down.addEventListener('click', () => this.moveBotRule(index, 1));
      const remove = document.createElement('button');
      remove.type = 'button'; remove.textContent = '×'; remove.title = 'Удалить правило'; remove.disabled = this.isPlaying || bot.bot.rules.length <= 1;
      remove.addEventListener('click', () => this.removeBotRule(index));
      actions.append(up, down, remove);
      header.append(priority, actions);

      const fields = document.createElement('div');
      fields.className = 'bot-rule-fields';
      const conditionLabel = document.createElement('label');
      conditionLabel.textContent = 'ЕСЛИ';
      const condition = document.createElement('select');
      condition.setAttribute('aria-label', `Условие правила ${index + 1}`);
      for (const [value, label] of Object.entries(BOT_CONDITION_LABELS)) {
        const option = document.createElement('option'); option.value = value; option.textContent = label; condition.append(option);
      }
      condition.value = rule.condition;
      condition.disabled = this.isPlaying;
      condition.addEventListener('change', () => {
        rule.condition = condition.value;
        this.scheduleSave(true);
      });
      conditionLabel.append(condition);
      const actionLabel = document.createElement('label');
      actionLabel.textContent = 'ТОГДА';
      const action = document.createElement('select');
      action.setAttribute('aria-label', `Действие правила ${index + 1}`);
      for (const [value, label] of Object.entries(BOT_ACTION_LABELS)) {
        const option = document.createElement('option'); option.value = value; option.textContent = label; action.append(option);
      }
      action.value = rule.action;
      action.disabled = this.isPlaying;
      action.addEventListener('change', () => {
        rule.action = action.value;
        this.scheduleSave(true);
        this.renderBotPanel();
      });
      actionLabel.append(action);
      fields.append(conditionLabel, actionLabel);
      card.append(header, fields);
      list.append(card);
    }
    $('#bot-rule-count').textContent = `${bot.bot.rules.length}/${BOT_MAX_RULES}`;
  }

  updateBotSetting(inputId, value) {
    const bot = this.project.objects.find((object) => object.id === this.selectionId && object.role === 'bot');
    if (!bot || this.isPlaying) return;
    const keys = { 'bot-speed': 'speed', 'bot-view': 'viewDistance', 'bot-radius': 'patrolRadius', 'bot-rate': 'updateRate', 'bot-delay': 'reactionDelay' };
    const ranges = { speed: [0.1, 20], viewDistance: [1, 100], patrolRadius: [0.5, 100], updateRate: [1, 30], reactionDelay: [0, 3] };
    const key = keys[inputId];
    const number = Number(value);
    if (!key || !Number.isFinite(number)) return;
    bot.bot[key] = key === 'updateRate' ? Math.round(clamp(number, ...ranges[key])) : round(clamp(number, ...ranges[key]), 2);
    const outputId = `${inputId}-value`;
    $(`#${outputId}`).textContent = key === 'viewDistance' || key === 'updateRate' ? String(bot.bot[key]) : Number(bot.bot[key]).toFixed(key === 'reactionDelay' ? 2 : 1);
    this.scheduleSave(true);
  }

  addBotRule() {
    const bot = this.project.objects.find((object) => object.id === this.selectionId && object.role === 'bot');
    if (!bot || this.isPlaying) return;
    if (bot.bot.rules.length >= BOT_MAX_RULES) return this.showToast(`Лимит алгоритма — ${BOT_MAX_RULES} правил.`, 'error');
    bot.bot.rules.push({ condition: 'always', action: 'hold' });
    this.renderBotPanel();
    this.scheduleSave(true);
  }

  moveBotRule(index, direction) {
    const bot = this.project.objects.find((object) => object.id === this.selectionId && object.role === 'bot');
    const destination = index + direction;
    if (!bot || this.isPlaying || destination < 0 || destination >= bot.bot.rules.length) return;
    [bot.bot.rules[index], bot.bot.rules[destination]] = [bot.bot.rules[destination], bot.bot.rules[index]];
    this.renderBotPanel();
    this.scheduleSave(true);
  }

  removeBotRule(index) {
    const bot = this.project.objects.find((object) => object.id === this.selectionId && object.role === 'bot');
    if (!bot || this.isPlaying || bot.bot.rules.length <= 1) return;
    bot.bot.rules.splice(index, 1);
    this.renderBotPanel();
    this.scheduleSave(true);
  }

  renderAssetsSummary() {
    const container = $('#assets-summary');
    container.replaceChildren();
    const stats = [
      [this.project.objects.length, 'объектов в сцене'],
      [this.project.scripts.length, 'безопасных скриптов'],
    ];
    for (const [value, label] of stats) {
      const card = document.createElement('div');
      card.className = 'asset-stat';
      const count = document.createElement('b');
      count.textContent = String(value);
      const caption = document.createElement('small');
      caption.textContent = label;
      card.append(count, caption);
      container.append(card);
    }
  }

  updateSceneCounts() {
    const count = this.project.objects.length;
    $('#scene-object-count').textContent = `${count} ${count === 1 ? 'объект' : count > 1 && count < 5 ? 'объекта' : 'объектов'}`;
  }

  selectObject(id) {
    const current = this.project.objects.find((object) => object.id === this.selectionId);
    if (current && this.selectionId !== id) {
      const currentDraft = $('#script-source').value;
      if (currentDraft !== this.getScript(current.id)) this.scriptDrafts.set(current.id, currentDraft);
      else this.scriptDrafts.delete(current.id);
    }
    this.selectionId = this.project.objects.some((object) => object.id === id) ? id : null;
    this.renderHierarchy();
    this.renderInspector();
    this.syncSelectionFrame();
    const object = this.project.objects.find((item) => item.id === this.selectionId);
    $('#selection-hint').textContent = object ? `${object.name}  ·  ${object.type.toUpperCase()}` : 'Выбери объект в сцене или в дереве';
    this.setScriptEditor(object ? (this.scriptDrafts.get(object.id) ?? this.getScript(object.id)) : '');
    this.renderBotPanel();
  }

  uniqueObjectName(base) {
    const existing = new Set(this.project.objects.map((object) => object.name));
    if (!existing.has(base)) return base;
    let suffix = 2;
    while (existing.has(`${base} ${suffix}`)) suffix += 1;
    return `${base} ${suffix}`;
  }

  addObject(kind) {
    if (this.isPlaying) return this.showToast('Останови тест, чтобы редактировать сцену.', 'error');
    if (this.project.objects.length >= MAX_OBJECTS) return this.showToast(`Лимит проекта — ${MAX_OBJECTS} объектов.`, 'error');
    const isPlayer = kind === 'player';
    const isBot = kind === 'bot';
    const type = isPlayer || isBot ? 'capsule' : (kind === 'sprite' ? 'sprite' : kind);
    if (!TYPE_LABELS[type]) return;
    if (isPlayer && this.project.objects.some((object) => object.role === 'player')) {
      const current = this.project.objects.find((object) => object.role === 'player');
      this.selectObject(current.id);
      return this.showToast('В сцене уже есть точка появления игрока.', 'error');
    }
    const ordinal = this.project.objects.filter((object) => object.type === type).length + 1;
    const id = `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const name = this.uniqueObjectName(isBot ? 'Бот' : isPlayer ? 'Игрок' : `${TYPE_LABELS[type]} ${ordinal}`);
    const color = isPlayer ? '#f26c73' : isBot ? '#80dcab' : COLOR_PALETTE[(this.project.objects.length + 1) % COLOR_PALETTE.length];
    let position;
    let scale;
    if (type === 'sprite') {
      position = [0, 0.2, 0.1];
      scale = [2, 2, 0.08];
    } else if (type === 'plane') {
      position = [0, 0, 0];
      scale = [4, 1, 4];
    } else {
      position = isPlayer ? [-2, 0.9, 0] : isBot ? [2, 0.9, 0] : [0, 0.7, 0];
      scale = isPlayer || isBot ? [0.75, 1.8, 0.75] : [1, 1, 1];
      if (this.mode === '2d') position = [0, 0, 0.1 + ordinal * 0.03];
    }
    const object = {
      id, name, type, role: isPlayer ? 'player' : isBot ? 'bot' : 'object', position, rotation: [0, 0, 0], scale, color,
      surface: 'plastic', transparency: 0, reflectance: 0, visible: true,
      ...(isBot ? { bot: createDefaultBotConfig() } : {}),
    };
    this.project.objects.push(object);
    if (this.engineReady) this.createObjectEntity(object);
    this.selectObject(id);
    this.renderAll();
    this.scheduleSave(true);
    this.showToast(`${name} добавлен в сцену.`, 'success');
    this.status(`Добавлен объект «${name}».`);
  }

  duplicateObject(id = this.selectionId) {
    if (this.isPlaying) return this.showToast('Останови тест, чтобы редактировать сцену.', 'error');
    if (this.project.objects.length >= MAX_OBJECTS) return this.showToast(`Лимит проекта — ${MAX_OBJECTS} объектов.`, 'error');
    const source = this.project.objects.find((object) => object.id === id);
    if (!source) return this.showToast('Сначала выбери объект.', 'error');
    const copy = {
      ...source,
      id: `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: this.uniqueObjectName(`${source.name} копия`),
      role: 'object',
      position: [...source.position],
      rotation: [...source.rotation],
      scale: [...source.scale],
      visible: source.visible,
    };
    delete copy.bot;
    if (this.mode === '2d') copy.position[2] += 0.05;
    else {
      copy.position[0] += 0.65;
      copy.position[2] += 0.45;
    }
    this.project.objects.push(copy);
    if (this.engineReady) this.createObjectEntity(copy);
    this.selectObject(copy.id);
    this.renderAll();
    this.scheduleSave(true);
    this.showToast(`Создана копия «${copy.name}». Скрипт объекта не копируется.`, 'success');
  }

  removeObject(id) {
    const index = this.project.objects.findIndex((object) => object.id === id);
    if (index < 0) return;
    const [removed] = this.project.objects.splice(index, 1);
    this.scriptDrafts.delete(removed.id);
    for (const [draftId, source] of this.scriptDrafts) {
      this.scriptDrafts.set(draftId, removeScriptObjectCommands(source, removed.name));
    }
    this.project.scripts = this.project.scripts
      .filter((script) => script.objectId !== removed.id)
      .map((script) => ({ ...script, source: removeScriptObjectCommands(script.source, removed.name) }));
    this.destroyObjectEntity(id);
    if (this.selectionId === id) {
      this.selectObject(this.project.objects[Math.max(0, index - 1)]?.id || this.project.objects[0]?.id || null);
    } else if (this.selectionId) {
      this.setScriptEditor(this.scriptDrafts.get(this.selectionId) ?? this.getScript(this.selectionId));
    }
    this.renderAll();
    this.scheduleSave(true);
    this.status(`Удалён объект «${removed.name}».`);
  }

  clearScene() {
    if (this.isPlaying) return this.showToast('Сначала останови тест мира.', 'error');
    if (!this.project.objects.length) return;
    if (!window.confirm('Удалить все объекты сцены? Действие можно отменить сочетанием Ctrl+Z.')) return;
    for (const id of [...this.entities.keys()]) this.destroyObjectEntity(id);
    this.project.objects = [];
    this.project.scripts = [];
    this.scriptDrafts.clear();
    this.selectObject(null);
    this.renderAll();
    this.scheduleSave(true);
    this.status('Сцена очищена. Действие можно отменить.');
  }

  handleInspectorNumber(input) {
    const object = this.project.objects.find((item) => item.id === this.selectionId);
    if (!object || this.isPlaying) return;
    if (input.id === 'prop-transparency' || input.id === 'prop-reflectance') {
      const property = input.id === 'prop-transparency' ? 'transparency' : 'reflectance';
      object[property] = clamp(Number.isFinite(Number(input.value)) ? Number(input.value) : object[property], 0, 1);
      input.value = round(object[property], 2);
      this.syncEntity(object);
      this.scheduleSave(true);
      return;
    }
    const match = /^(pos|rot|scale)-([xyz])$/.exec(input.id);
    if (!match) return;
    const array = { pos: 'position', rot: 'rotation', scale: 'scale' }[match[1]];
    const axis = ['x', 'y', 'z'].indexOf(match[2]);
    let value = Number(input.value);
    if (!Number.isFinite(value)) value = object[array][axis];
    value = clamp(value, array === 'scale' ? 0.01 : -10_000, array === 'scale' ? 1000 : 10_000);
    object[array][axis] = round(value, array === 'rot' ? 1 : 3);
    this.syncEntity(object);
    this.scheduleSave(true);
  }

  handleInspectorChange(event) {
    const object = this.project.objects.find((item) => item.id === this.selectionId);
    if (!object || this.isPlaying) return;
    const { id, value } = event.target;
    if (id === 'prop-name') {
      const newName = value.trim().slice(0, 60) || object.name;
      const duplicate = this.project.objects.some((item) => item.id !== object.id && item.name === newName);
      if (duplicate) {
        event.target.value = object.name;
        return this.showToast('У каждого объекта должно быть своё имя.', 'error');
      }
      const oldName = object.name;
      object.name = newName;
      this.project.scripts = this.project.scripts.map((script) => ({
        ...script,
        source: replaceScriptObjectName(script.source, oldName, newName),
      }));
      for (const [draftId, source] of this.scriptDrafts) {
        this.scriptDrafts.set(draftId, replaceScriptObjectName(source, oldName, newName));
      }
      this.setScriptEditor(this.scriptDrafts.get(object.id) ?? this.getScript(object.id));
    } else if (id === 'prop-color') {
      object.color = /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : object.color;
      $('#color-value').textContent = object.color.toUpperCase();
    } else if (id === 'prop-visible') {
      object.visible = event.target.checked;
    } else if (id === 'prop-surface') {
      object.surface = ['plastic', 'metal', 'neon', 'glass'].includes(value) ? value : 'plastic';
    } else if (id === 'prop-role') {
      if (value === 'player' && this.project.objects.some((item) => item.id !== object.id && item.role === 'player')) {
        event.target.value = object.role;
        return this.showToast('В сцене уже есть игрок. Сначала сними роль с другого объекта.', 'error');
      }
      object.role = ['player', 'bot', 'ground', 'object'].includes(value) ? value : 'object';
      if (object.role === 'bot') object.bot ||= createDefaultBotConfig();
      else delete object.bot;
    } else {
      return;
    }
    this.syncEntity(object);
    this.renderHierarchy();
    this.renderAssetsSummary();
    this.renderBotPanel();
    $('#inspector-kind').textContent = object.role === 'player' ? 'PLAYER' : object.role === 'bot' ? 'NPC BOT' : object.type.toUpperCase();
    this.scheduleSave(true);
  }

  getScript(objectId) {
    return this.project.scripts.find((script) => script.objectId === objectId)?.source || '';
  }

  setScriptEditor(source) {
    const editor = $('#script-source');
    if (editor.value !== source) editor.value = source;
    this.scanCurrentScript();
  }

  scanCurrentScript(showToast = false) {
    const source = $('#script-source').value;
    const result = scanSafeScript(source);
    const targetNames = new Set(this.project.objects.map((object) => object.name));
    let targetError = null;
    if (result.ok) {
      for (const command of result.commands) {
        if (command.name !== 'log' && !targetNames.has(command.args[0])) {
          targetError = `Строка ${command.line}: объект «${command.args[0]}» не найден.`;
          break;
        }
      }
    }
    const blocked = !result.ok || Boolean(targetError);
    const message = result.errors[0]?.message || targetError || `${result.commands.length} безопасных команд. Произвольный код не выполняется.`;
    const panel = $('#scan-result');
    panel.dataset.state = blocked ? 'blocked' : 'safe';
    $('#scan-message').textContent = message;
    if (this.scriptDrafts?.size) $('#save-state').textContent = 'Скрипт не применён';
    if (showToast) {
      if (blocked) this.showToast(message, 'error');
      else this.showToast(`Проверка пройдена: ${result.commands.length} безопасных команд.`, 'success');
    }
    return !blocked ? result : { ...result, ok: false, errors: result.errors.length ? result.errors : [{ message: targetError }] };
  }

  applyCurrentScript() {
    if (this.isPlaying) return this.showToast('Скрипты нельзя менять во время теста.', 'error');
    const object = this.project.objects.find((item) => item.id === this.selectionId);
    if (!object) return this.showToast('Сначала выбери объект в иерархии.', 'error');
    const safety = this.scanCurrentScript(true);
    if (!safety.ok) return false;
    const source = $('#script-source').value;
    const existing = this.project.scripts.find((script) => script.objectId === object.id);
    if (!existing && this.project.scripts.length >= MAX_SCRIPT_COUNT) {
      this.showToast(`Лимит проекта — ${MAX_SCRIPT_COUNT} скриптов.`, 'error');
      return false;
    }
    const previous = JSON.stringify(this.project);
    if (existing) existing.source = source;
    else this.project.scripts.push({ objectId: object.id, source });
    const validation = validateProject(this.project);
    if (!validation.ok) {
      this.project = JSON.parse(previous);
      this.showToast(validation.errors[0], 'error');
      return false;
    }
    this.scriptDrafts.delete(object.id);
    this.project = validation.project;
    this.scheduleSave(true);
    this.renderAssetsSummary();
    this.showToast('Скрипт проверен и сохранён.', 'success');
    this.status(`Безопасный скрипт сохранён для «${object.name}».`);
    return true;
  }

  commitScriptDrafts() {
    if (!this.scriptDrafts.size) return true;
    const previous = JSON.stringify(this.project);
    const objectById = new Map(this.project.objects.map((object) => [object.id, object]));
    const names = new Set(this.project.objects.map((object) => object.name));

    for (const [objectId, source] of this.scriptDrafts) {
      const object = objectById.get(objectId);
      if (!object) continue;
      const result = scanSafeScript(source);
      let problem = result.errors[0]?.message || '';
      if (!problem) {
        const missing = result.commands.find((command) => command.name !== 'log' && !names.has(command.args[0]));
        if (missing) problem = `Строка ${missing.line}: объект «${missing.args[0]}» не найден.`;
      }
      if (problem) {
        this.selectObject(objectId);
        this.activateTab('script');
        this.showToast(problem, 'error');
        return false;
      }
      const existing = this.project.scripts.find((script) => script.objectId === objectId);
      if (existing) existing.source = source;
      else this.project.scripts.push({ objectId, source });
    }

    const validation = validateProject(this.project);
    if (!validation.ok) {
      this.project = JSON.parse(previous);
      const selected = [...this.scriptDrafts.keys()][0];
      if (selected) this.selectObject(selected);
      this.activateTab('script');
      this.showToast(validation.errors[0], 'error');
      return false;
    }
    this.scriptDrafts.clear();
    this.project = validation.project;
    this.scheduleSave(true);
    this.renderAssetsSummary();
    this.scanCurrentScript();
    return true;
  }

  startPlay() {
    if (!this.engineReady) return this.showToast('3D-движок недоступен в этом браузере.', 'error');
    const selected = this.project.objects.find((object) => object.id === this.selectionId);
    if (selected && $('#script-source').value !== this.getScript(selected.id)) {
      this.scriptDrafts.set(selected.id, $('#script-source').value);
    }
    if (!this.commitScriptDrafts()) return;
    const checked = validateProject(this.project);
    if (!checked.ok) {
      this.showToast(checked.errors[0], 'error');
      this.activateTab('script');
      return;
    }
    this.project = checked.project;
    this.playSnapshot = JSON.stringify(this.project);
    this.spinCommands.clear();
    this.isPlaying = true;
    this.aiState.clear();
    this.pressedKeys.clear();
    this.playerVelocityY = 0;
    this.playerGrounded = false;
    if (this.selectionFrame) this.selectionFrame.enabled = false;
    const nameToObject = new Map(this.project.objects.map((object) => [object.name, object]));

    // Interpret only the allow-listed command records. Script text never reaches eval,
    // Function, a worker, an iframe, or any browser API.
    for (const script of this.project.scripts) {
      const scan = scanSafeScript(script.source);
      if (!scan.ok) {
        this.isPlaying = false;
        this.playSnapshot = '';
        this.showToast(scan.errors[0].message, 'error');
        this.activateTab('script');
        return;
      }
      for (const command of scan.commands) {
        if (command.name === 'log') {
          this.showToast(command.args[0], 'success');
          continue;
        }
        const object = nameToObject.get(command.args[0]);
        if (!object) {
          this.isPlaying = false;
          this.playSnapshot = '';
          this.showToast(`Скрипт: объект «${command.args[0]}» не найден.`, 'error');
          this.activateTab('script');
          return;
        }
        if (command.name === 'move') object.position = command.args.slice(1);
        if (command.name === 'rotate') object.rotation = command.args.slice(1);
        if (command.name === 'scale') object.scale = [command.args[1], command.args[1], command.args[1]];
        if (command.name === 'color') object.color = command.args[1].toLowerCase();
        if (command.name === 'spin') this.spinCommands.set(object.id, command.args.slice(1));
      }
    }

    this.rebuildEngineObjects();
    const player = this.project.objects.find((object) => object.role === 'player');
    if (player) {
      this.orbit.target = [player.position[0], player.position[1], player.position[2]];
      this.applyCameraMode();
    }
    $('#play-toggle').classList.add('is-playing');
    $('#play-toggle').setAttribute('aria-pressed', 'true');
    $('#play-label').textContent = 'Стоп';
    $('.play-glyph').textContent = '■';
    $('#play-overlay').hidden = false;
    $('#canvas-wrap').classList.add('is-playing');
    $('#viewport-mode-label').textContent = `${this.mode.toUpperCase()} · ТЕСТ`;
    this.renderBotPanel();
    this.canvas.focus({ preventScroll: true });
    this.status('Тест мира запущен. Скрипты работают только через ограниченный интерпретатор команд, NPC — через проверенные правила.');
  }

  stopPlay() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.pressedKeys.clear();
    this.spinCommands.clear();
    this.aiState.clear();
    try {
      const result = parseProjectJson(this.playSnapshot);
      if (result.ok) this.project = result.project;
    } catch (error) {
      console.error('Could not restore play snapshot:', error);
    }
    this.playSnapshot = '';
    $('#play-toggle').classList.remove('is-playing');
    $('#play-toggle').setAttribute('aria-pressed', 'false');
    $('#play-label').textContent = 'Играть';
    $('.play-glyph').textContent = '▶';
    $('#play-overlay').hidden = true;
    $('#canvas-wrap').classList.remove('is-playing');
    $('#viewport-mode-label').textContent = `${this.mode.toUpperCase()} · РЕДАКТОР`;
    this.rebuildEngineObjects();
    this.renderAll();
    this.status('Тест остановлен. Изменения во время игры отменены.');
  }

  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.fpsElapsed += dt;
    this.fpsFrames += 1;
    if (this.fpsElapsed >= 0.5) {
      this.fpsLast = Math.round(this.fpsFrames / this.fpsElapsed);
      $('#scene-fps').textContent = `${this.fpsLast} FPS`;
      this.fpsElapsed = 0;
      this.fpsFrames = 0;
    }
    for (const [id, speed] of this.spinCommands) {
      const object = this.project.objects.find((item) => item.id === id);
      if (!object) continue;
      object.rotation = object.rotation.map((angle, index) => (angle + speed[index] * dt) % 360);
      const entity = this.entities.get(id);
      if (entity) entity.setEulerAngles(...object.rotation);
    }
    if (this.isPlaying) {
      this.updatePlayer(dt);
      this.updateBots(dt);
    }
    if (!this.isPlaying) this.syncSelectionFrame();
  }

  updatePlayer(dt) {
    const player = this.project.objects.find((object) => object.role === 'player');
    const entity = player && this.entities.get(player.id);
    if (!player || !entity) return;
    const up = this.pressedKeys.has('w') || this.pressedKeys.has('arrowup');
    const down = this.pressedKeys.has('s') || this.pressedKeys.has('arrowdown');
    const left = this.pressedKeys.has('a') || this.pressedKeys.has('arrowleft');
    const right = this.pressedKeys.has('d') || this.pressedKeys.has('arrowright');
    let moveX = (right ? 1 : 0) - (left ? 1 : 0);
    let moveZ = (down ? 1 : 0) - (up ? 1 : 0);
    const length = Math.hypot(moveX, moveZ) || 1;
    moveX /= length;
    moveZ /= length;
    const yaw = this.orbit.yaw * Math.PI / 180;
    const forward = [-Math.sin(yaw), 0, -Math.cos(yaw)];
    const cameraRight = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const speed = 5.5;
    if (this.mode === '2d') {
      player.position[0] += moveX * speed * dt;
      player.position[1] -= moveZ * speed * dt;
      if (this.pressedKeys.has(' ')) {
        player.position[1] += 0.65;
        this.pressedKeys.delete(' ');
      }
      entity.setPosition(vec(player.position));
      this.orbit.target[0] += (player.position[0] - this.orbit.target[0]) * Math.min(1, dt * 3.5);
      this.orbit.target[1] += (player.position[1] - this.orbit.target[1]) * Math.min(1, dt * 3.5);
      this.updateCameraTransform();
      return;
    }
    player.position[0] += (forward[0] * moveZ + cameraRight[0] * moveX) * speed * dt;
    player.position[2] += (forward[2] * moveZ + cameraRight[2] * moveX) * speed * dt;

    const floor = Math.max(player.scale[1] / 2, 0.1);
    if (this.pressedKeys.has(' ') && this.playerGrounded) {
      this.playerVelocityY = 7.2;
      this.playerGrounded = false;
      this.pressedKeys.delete(' ');
    }
    if (!this.playerGrounded) {
      this.playerVelocityY -= 18 * dt;
      player.position[1] += this.playerVelocityY * dt;
      if (player.position[1] <= floor) {
        player.position[1] = floor;
        this.playerVelocityY = 0;
        this.playerGrounded = true;
      }
    } else if (player.position[1] < floor) {
      player.position[1] = floor;
    }
    entity.setPosition(vec(player.position));
    if (this.mode === '3d') {
      this.orbit.target[0] += (player.position[0] - this.orbit.target[0]) * Math.min(1, dt * 3.5);
      this.orbit.target[1] += (player.position[1] - this.orbit.target[1]) * Math.min(1, dt * 3.5);
      this.orbit.target[2] += (player.position[2] - this.orbit.target[2]) * Math.min(1, dt * 3.5);
      this.updateCameraTransform();
    }
  }

  updateBots(dt) {
    const player = this.project.objects.find((object) => object.role === 'player');
    const bots = this.project.objects.filter((object) => object.role === 'bot' && object.bot?.enabled !== false);
    for (const bot of bots) {
      const entity = this.entities.get(bot.id);
      if (!entity) continue;
      let state = this.aiState.get(bot.id);
      if (!state) {
        const seed = [...bot.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
        state = { home: [...bot.position], think: 0, action: 'hold', patrolAngle: (seed % 360) * Math.PI / 180 };
        this.aiState.set(bot.id, state);
      }
      const config = bot.bot || createDefaultBotConfig();
      let dx = 0;
      let dy = 0;
      let dz = 0;
      let distance = Infinity;
      if (player) {
        dx = player.position[0] - bot.position[0];
        if (this.mode === '2d') {
          dy = player.position[1] - bot.position[1];
          distance = Math.hypot(dx, dy);
        } else {
          dz = player.position[2] - bot.position[2];
          distance = Math.hypot(dx, dz);
        }
      }
      state.think += dt;
      const interval = Math.max(1 / config.updateRate, config.reactionDelay);
      if (state.think >= interval) {
        state.action = chooseBotAction(config, distance);
        state.think %= interval;
      }

      let targetX = bot.position[0];
      let targetY = bot.position[1];
      let targetZ = bot.position[2];
      if (state.action === 'follow' && player && distance > 1.35) {
        targetX = player.position[0];
        targetY = player.position[1];
        targetZ = player.position[2];
      } else if (state.action === 'flee' && player && distance > 0.001) {
        const radius = Math.max(config.patrolRadius, 2);
        targetX = bot.position[0] - (dx / distance) * radius;
        if (this.mode === '2d') targetY = bot.position[1] - (dy / distance) * radius;
        else targetZ = bot.position[2] - (dz / distance) * radius;
      } else if (state.action === 'patrol') {
        state.patrolAngle += (config.speed / Math.max(config.patrolRadius, 0.5)) * dt;
        targetX = state.home[0] + Math.cos(state.patrolAngle) * config.patrolRadius;
        if (this.mode === '2d') targetY = state.home[1] + Math.sin(state.patrolAngle) * config.patrolRadius;
        else targetZ = state.home[2] + Math.sin(state.patrolAngle) * config.patrolRadius;
      }

      const travelX = targetX - bot.position[0];
      const travelY = this.mode === '2d' ? targetY - bot.position[1] : 0;
      const travelZ = this.mode === '2d' ? 0 : targetZ - bot.position[2];
      const travelDistance = Math.hypot(travelX, travelY, travelZ);
      if (travelDistance > 0.01 && state.action !== 'hold') {
        const step = Math.min(travelDistance, config.speed * dt);
        const dirX = travelX / travelDistance;
        const dirY = travelY / travelDistance;
        const dirZ = travelZ / travelDistance;
        bot.position[0] += dirX * step;
        if (this.mode === '2d') bot.position[1] += dirY * step;
        else bot.position[2] += dirZ * step;
        entity.setPosition(vec(bot.position));
        if (this.mode === '2d') {
          bot.rotation[2] = Math.atan2(dirY, dirX) * 180 / Math.PI;
        } else {
          bot.rotation[1] = Math.atan2(dirX, dirZ) * 180 / Math.PI;
        }
        entity.setEulerAngles(...bot.rotation);
      }
      if (this.selectionId === bot.id && $('#bot-runtime-status')) {
        const message = `В тесте: ${BOT_ACTION_LABELS[state.action] || 'Ожидание'} · расстояние до игрока ${Number.isFinite(distance) ? `${round(distance, 1)} stud` : 'нет игрока'}.`;
        if ($('#bot-runtime-status').textContent !== message) $('#bot-runtime-status').textContent = message;
      }
    }
  }

  onKeyDown(event) {
    const target = event.target;
    const editing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.downloadProject();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) this.redo(); else this.undo();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      this.redo();
      return;
    }
    if (this.isPlaying) {
      if (editing) return;
      const key = event.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
        this.pressedKeys.add(key);
      }
      if (event.key === 'Escape') this.stopPlay();
      return;
    }
    if (editing) return;
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      const tools = { q: 'select', w: 'move', e: 'rotate', r: 'scale' };
      if (tools[event.key.toLowerCase()]) {
        event.preventDefault();
        this.setTool(tools[event.key.toLowerCase()]);
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      this.duplicateObject();
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.selectionId) this.removeObject(this.selectionId);
      return;
    }
    if (event.key === 'Escape') this.selectObject(null);
  }

  onKeyUp(event) {
    this.pressedKeys.delete(event.key.toLowerCase());
  }

  onPointerDown(event) {
    if (!this.engineReady) return;
    const isOrbit = event.button === 2 || event.button === 1 || (event.button === 0 && event.altKey);
    if (event.button !== 0 && !isOrbit) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      orbit: isOrbit,
      pan: isOrbit && (event.button === 1 || event.shiftKey),
      transform: false,
      objectId: null,
      startPos: null,
      startRot: null,
      startScale: null,
      rect,
    };
    if (!this.isPlaying && event.button === 0 && !isOrbit) {
      const picked = this.pickObject(event.clientX, event.clientY, rect);
      this.selectObject(picked?.id || null);
      if (picked && this.tool !== 'select') {
        this.pointer.objectId = picked.id;
        this.pointer.transform = true;
        this.pointer.startPos = [...picked.position];
        this.pointer.startRot = [...picked.rotation];
        this.pointer.startScale = [...picked.scale];
      }
    }
    this.canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  pickObject(clientX, clientY, rect = this.canvas.getBoundingClientRect()) {
    if (!this.cameraEntity?.camera) return null;
    let best = null;
    for (const object of this.project.objects) {
      if (!object.visible || (this.mode === '2d' && object.role === 'ground')) continue;
      const entity = this.entities.get(object.id);
      if (!entity) continue;
      try {
        const screen = this.cameraEntity.camera.worldToScreen(entity.getPosition(), new pc.Vec3());
        const x = screen.x * rect.width / this.canvas.width;
        const y1 = screen.y * rect.height / this.canvas.height;
        const y2 = rect.height - y1;
        const localX = clientX - rect.left;
        const localY = clientY - rect.top;
        const distance = Math.min(Math.hypot(localX - x, localY - y1), Math.hypot(localX - x, localY - y2));
        const radius = object.role === 'ground' ? 18 : 46;
        if (distance <= radius && (!best || distance + (object.role === 'ground' ? 20 : 0) < best.score)) {
          best = { id: object.id, object, score: distance + (object.role === 'ground' ? 20 : 0) };
        }
      } catch (error) {
        console.warn('Object picking failed:', error);
      }
    }
    return best?.object || null;
  }

  onPointerMove(event) {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.lastX;
    const dy = event.clientY - pointer.lastY;
    if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 3) pointer.moved = true;

    if (pointer.orbit && !this.isPlaying) {
      if (pointer.pan) this.panCamera(dx, dy, pointer.rect.height);
      else if (this.mode === '2d') {
        this.orbit.target[0] -= dx * this.orthoHeight / Math.max(100, pointer.rect.height);
        this.orbit.target[1] += dy * this.orthoHeight / Math.max(100, pointer.rect.height);
        this.applyCameraMode();
      } else {
        this.orbit.yaw -= dx * 0.45;
        this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.4, -8, 83);
        this.applyCameraMode();
      }
    } else if (pointer.transform && pointer.objectId && !this.isPlaying) {
      const object = this.project.objects.find((item) => item.id === pointer.objectId);
      if (object) {
        if (this.tool === 'move') {
          const units = this.mode === '2d' ? this.orthoHeight / Math.max(100, pointer.rect.height) : this.orbit.distance / Math.max(100, pointer.rect.height) * 1.5;
          if (this.mode === '2d') {
            object.position[0] = this.snapValue(pointer.startPos[0] + (event.clientX - pointer.startX) * units, this.snapping.moveStep);
            object.position[1] = this.snapValue(pointer.startPos[1] - (event.clientY - pointer.startY) * units, this.snapping.moveStep);
          } else {
            const yaw = this.orbit.yaw * Math.PI / 180;
            const horizontal = units * Math.cos(this.orbit.pitch * Math.PI / 180);
            const right = [Math.cos(yaw), -Math.sin(yaw)];
            const forward = [-Math.sin(yaw), -Math.cos(yaw)];
            const totalX = event.clientX - pointer.startX;
            const totalY = event.clientY - pointer.startY;
            object.position[0] = this.snapValue(pointer.startPos[0] + right[0] * totalX * units + forward[0] * totalY * horizontal, this.snapping.moveStep);
            object.position[2] = this.snapValue(pointer.startPos[2] + right[1] * totalX * units + forward[1] * totalY * horizontal, this.snapping.moveStep);
          }
        } else if (this.tool === 'rotate') {
          object.rotation = this.mode === '2d'
            ? [pointer.startRot[0], pointer.startRot[1], this.snapValue(pointer.startRot[2] + (event.clientX - pointer.startX) * 0.45, this.snapping.rotateStep)]
            : [
              this.snapValue(pointer.startRot[0] + (event.clientY - pointer.startY) * 0.45, this.snapping.rotateStep),
              this.snapValue(pointer.startRot[1] + (event.clientX - pointer.startX) * 0.45, this.snapping.rotateStep),
              pointer.startRot[2],
            ];
        } else if (this.tool === 'scale') {
          const factor = Math.max(0.05, 1 + (pointer.startY - event.clientY) * 0.008);
          object.scale = pointer.startScale.map((value) => clamp(this.snapValue(value * factor, this.snapping.scaleStep), 0.01, 1000));
        }
        this.syncEntity(object);
        this.renderInspector();
      }
    }
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    event.preventDefault();
  }

  onPointerUp(event) {
    if (!this.pointer || this.pointer.id !== event.pointerId) return this.finishPointer();
    const pointer = this.pointer;
    if (pointer.transform && pointer.moved) {
      const object = this.project.objects.find((item) => item.id === pointer.objectId);
      if (object) {
        object.position = object.position.map((value) => round(value));
        object.rotation = object.rotation.map((value) => round(value, 1));
        object.scale = object.scale.map((value) => round(value));
        this.renderInspector();
        this.renderHierarchy();
        this.scheduleSave(true);
      }
    }
    this.finishPointer();
  }

  finishPointer() {
    if (!this.pointer) return;
    try { this.canvas.releasePointerCapture(this.pointer.id); } catch { /* pointer capture already released */ }
    this.pointer = null;
  }

  panCamera(dx, dy, height) {
    const scale = this.mode === '2d' ? this.orthoHeight / Math.max(100, height) : this.orbit.distance / Math.max(100, height);
    if (this.mode === '2d') {
      this.orbit.target[0] -= dx * scale;
      this.orbit.target[1] += dy * scale;
    } else {
      const yaw = this.orbit.yaw * Math.PI / 180;
      this.orbit.target[0] -= (Math.cos(yaw) * dx + Math.sin(yaw) * dy) * scale;
      this.orbit.target[2] += (Math.sin(yaw) * dx - Math.cos(yaw) * dy) * scale;
    }
    this.applyCameraMode();
  }

  onWheel(event) {
    if (!this.engineReady) return;
    event.preventDefault();
    if (this.mode === '2d') {
      this.orthoHeight = clamp(this.orthoHeight * (event.deltaY > 0 ? 1.12 : 0.89), 2, 80);
      this.cameraEntity.camera.orthoHeight = this.orthoHeight;
    } else {
      this.orbit.distance = clamp(this.orbit.distance * (event.deltaY > 0 ? 1.1 : 0.91), 2.5, 120);
      this.applyCameraMode();
    }
  }

  homeCamera() {
    if (this.mode === '2d') {
      this.orbit.target = [0, 0, 0];
      this.orthoHeight = 12;
    } else {
      this.orbit = { yaw: 42, pitch: 31, distance: 17, target: [0, 0.55, 0] };
    }
    this.applyCameraMode();
    this.status('Камера сцены сброшена.');
  }

  focusSelection() {
    const object = this.project.objects.find((item) => item.id === this.selectionId);
    if (!object) return this.showToast('Сначала выбери объект.', 'error');
    this.orbit.target = [...object.position];
    if (this.mode === '2d') this.orthoHeight = clamp(Math.max(...object.scale) * 4, 3, 40);
    else this.orbit.distance = clamp(Math.max(...object.scale) * 3.7, 4, 45);
    this.applyCameraMode();
  }

  toggleGrid() {
    this.showGrid = !this.showGrid;
    this.project.settings.showGrid = this.showGrid;
    if (this.grid3d) this.grid3d.enabled = this.showGrid && this.mode === '3d';
    if (this.grid2d) this.grid2d.enabled = this.showGrid && this.mode === '2d';
    $('#camera-grid').setAttribute('aria-pressed', String(this.showGrid));
    this.scheduleSave(true);
  }

  newProject() {
    if (this.isPlaying) this.stopPlay();
    if (!window.confirm('Создать новый проект? Текущая сцена будет заменена в редакторе.')) return;
    this.scriptDrafts.clear();
    this.project = createDefaultProject();
    this.mode = this.project.mode;
    this.showGrid = this.project.settings.showGrid;
    this.snapping = { ...this.project.settings.snapping };
    this.selectionId = this.project.objects.find((object) => object.type === 'box')?.id || this.project.objects[0]?.id || null;
    this.orbit = { yaw: 42, pitch: 31, distance: 17, target: [0, 0.55, 0] };
    this.rebuildEngineObjects();
    this.applyCameraMode();
    this.refreshAll();
    this.resetHistory();
    this.persistLocal();
    this.status('Создан новый проект.');
  }

  downloadProject() {
    const selected = this.project.objects.find((object) => object.id === this.selectionId);
    if (selected && $('#script-source').value !== this.getScript(selected.id)) {
      this.scriptDrafts.set(selected.id, $('#script-source').value);
    }
    if (!this.commitScriptDrafts()) return;
    try {
      this.flushPendingChanges();
      const json = serializeProject(this.project);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeProjectTitle(this.project.metadata.name)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      this.showToast('Проект скачан в формате JSON.', 'success');
      this.status('Проект скачан. JSON содержит только сцену и безопасные команды.');
    } catch (error) {
      this.showToast(error.message || 'Не удалось сохранить проект.', 'error');
    }
  }

  async openProjectFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 1_000_000) return this.showToast('Файл больше лимита 1 МБ.', 'error');
    try {
      const text = await file.text();
      const result = parseProjectJson(text);
      if (!result.ok) return this.showToast(`Проект отклонён: ${result.errors[0]}`, 'error');
      if (this.scriptDrafts.size && !window.confirm('Заменить проект и отбросить неприменённые скрипты?')) return;
      if (this.isPlaying) this.stopPlay();
      this.scriptDrafts.clear();
      this.project = result.project;
      this.mode = this.project.mode;
      this.showGrid = this.project.settings.showGrid;
      this.snapping = { ...this.project.settings.snapping };
      this.selectionId = this.project.objects[0]?.id || null;
      this.orbit = { yaw: 42, pitch: 31, distance: 17, target: [0, 0.55, 0] };
      this.orthoHeight = 12;
      this.rebuildEngineObjects();
      this.applyCameraMode();
      this.refreshAll();
      this.resetHistory();
      this.persistLocal();
      this.showToast('Проект открыт. Скрипты прошли безопасную проверку.', 'success');
      this.status(`Открыт проект «${this.project.metadata.name}».`);
    } catch (error) {
      this.showToast('Не удалось прочитать файл проекта.', 'error');
    }
  }

  scheduleSave(history = true) {
    if (this.isPlaying) return;
    this.pendingHistory ||= history;
    $('#save-state').textContent = 'Есть изменения…';
    this.project.metadata.updatedAt = new Date().toISOString();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushPendingChanges(), 300);
  }

  flushPendingChanges() {
    clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    if (this.pendingHistory) this.pushHistory();
    this.pendingHistory = false;
    this.persistLocal();
  }

  persistLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, serializeProject(this.project));
      $('#save-state').textContent = this.scriptDrafts?.size ? 'Скрипт не применён' : 'Сохранено локально';
    } catch (error) {
      $('#save-state').textContent = 'Не удалось сохранить';
      console.warn('Local save failed:', error);
    }
  }

  resetHistory() {
    this.history = [JSON.stringify(this.project)];
    this.historyIndex = 0;
    this.pendingHistory = false;
    this.updateHistoryButtons();
  }

  pushHistory() {
    const snapshot = JSON.stringify(this.project);
    if (snapshot === this.history[this.historyIndex]) return;
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(snapshot);
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
    this.historyIndex = this.history.length - 1;
    this.updateHistoryButtons();
  }

  updateHistoryButtons() {
    $('#undo').disabled = this.historyIndex <= 0;
    $('#redo').disabled = this.historyIndex < 0 || this.historyIndex >= this.history.length - 1;
  }

  restoreHistory(index) {
    const result = parseProjectJson(this.history[index]);
    if (!result.ok) return this.showToast('Не удалось восстановить этот шаг истории.', 'error');
    this.historyIndex = index;
    this.project = result.project;
    this.mode = this.project.mode;
    this.showGrid = this.project.settings.showGrid;
    this.snapping = { ...this.project.settings.snapping };
    if (!this.project.objects.some((object) => object.id === this.selectionId)) this.selectionId = this.project.objects[0]?.id || null;
    this.rebuildEngineObjects();
    this.applyCameraMode();
    this.refreshAll();
    this.updateHistoryButtons();
    this.persistLocal();
  }

  undo() {
    if (this.isPlaying || !this.commitScriptDrafts()) return;
    this.flushPendingChanges();
    if (this.historyIndex > 0) {
      this.restoreHistory(this.historyIndex - 1);
      this.status('Изменение отменено.');
    }
  }

  redo() {
    if (this.isPlaying || !this.commitScriptDrafts()) return;
    this.flushPendingChanges();
    if (this.historyIndex < this.history.length - 1) {
      this.restoreHistory(this.historyIndex + 1);
      this.status('Изменение повторено.');
    }
  }

  status(message) {
    const element = $('#status-message');
    if (element) element.textContent = message;
  }

  showToast(message, kind = '') {
    const toast = $('#toast');
    toast.textContent = String(message);
    toast.dataset.kind = kind;
    toast.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
  }
}

const studio = new PlayverseStudio();
window.addEventListener('pagehide', () => studio.flushPendingChanges(), { once: true });
