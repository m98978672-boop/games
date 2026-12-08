/*
 * Регрессии основного 2D-вида: старые фасады привязаны к земле;
 * трафик и спрайты машин поворачиваются в четырёх направлениях.
 * Запуск: node rat-city/tests/renderer2d.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { Math, Date, console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const rel of ['src/core.js', 'assets/anywhere-city-map-data.js', 'src/world.js', 'src/avatar.js', 'src/renderer2d.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
}

const fills = [];
const rotations = [];
const labels = [];
const colors = [];
const strokes = [];
const imagesDrawn = [];
const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const ctx = new Proxy({
  createLinearGradient: gradient,
  createRadialGradient: gradient,
  measureText: () => ({ width: 10 }),
}, {
  get(target, key) {
    if (key in target) return target[key];
    if (key === 'fillRect') return (...args) => fills.push(args);
    if (key === 'drawImage') return (...args) => imagesDrawn.push(args);
    if (key === 'fillText') return (text) => labels.push(String(text));
    if (key === 'rotate') return (angle) => rotations.push(angle);
    return noop;
  },
  set(target, key, value) {
    if (key === 'fillStyle') colors.push(value);
    if (key === 'strokeStyle') strokes.push(value);
    target[key] = value;
    return true;
  },
});
const canvas = { width: 1, height: 1, style: {}, getContext: () => ctx };
const render = sandbox.RatCityRender.create({ canvas });
render.resize(393, 852, 1);

const cam = { x: 5000, y: 5000 };
const world = {
  buildings: [], trees: [], pois: [], roads: [],
  water: { top: 0, bottom: 0 },
};
function renderFacadeAtDepth(offset) {
  const building = {
    x: cam.x, y: cam.y + offset - 120,
    w: 300, h: 120, floors: 2, tone: 0,
  };
  world.buildings = [building];
  fills.length = 0;
  render.render({
    world, cam, player: null, remotes: [], dust: [],
    simSec: 12 * 3600,
    phase: { daylight: 1, t: 0 },
  });

  const depth = building.y + building.h;
  const scale = render.depthScale(depth);
  const expectedWidth = building.w * render.state.hs * scale;
  // Фасад — большой прямоугольник, ширина которого равна масштабу дома.
  const facade = fills.find(([x, y, w, h]) =>
    Math.abs(x - render.state.w / 2) < 0.01 &&
    Math.abs(w - expectedWidth) < 0.01 &&
    h > 100 &&
    Math.abs(y + h - render.state.ground) < 0.01,
  );
  return { facade, scale, expectedWidth };
}

const far = renderFacadeAtDepth(-2000);
const near = renderFacadeAtDepth(2000);
assert.ok(far.facade, 'дальний фасад заканчивается точно на линии земли');
assert.ok(near.facade, 'ближний фасад заканчивается точно на линии земли');
assert.ok(far.scale < near.scale, 'дальний дом меньше ближнего');
assert.ok(Math.abs(far.facade[1] + far.facade[3] - render.state.ground) < 0.01,
  'глубина не сдвигает основание дальнего дома в воздух');
assert.ok(Math.abs(near.facade[1] + near.facade[3] - render.state.ground) < 0.01,
  'глубина не затапливает основание ближнего дома');

console.log('✓ Старый боковой ракурс: основания домов зафиксированы на земле.');

const trafficWorld = {
  size: 1000,
  water: { top: 0, bottom: 0 },
  roads: [
    { kind: 'avenue', x1: 0, y1: 500, x2: 1000, y2: 500, width: 60 },
    { kind: 'avenue', x1: 500, y1: 0, x2: 500, y2: 1000, width: 60 },
  ],
  districts: [{ id: 'docks', name: 'Портовый', x: 0.5, y: 0.5, r: 0.35, accent: '#ffd166' }],
  bridges: [], parks: [], buildings: [{ x: 400, y: 400, w: 200, h: 300 }], trees: [], pois: [],
};

// Top-down buildings have one world scale. Moving the camera translates the
// roof on screen but must not resize it by depth or joystick direction.
function findHouseRect(camX, camY) {
  fills.length = 0;
  render.renderTopDown({ world: trafficWorld, trafficCars: [], simSec: 0, player: null, remotes: [] },
    { width: 400, height: 400, getContext: () => ctx }, { zoom: 0.2, camX, camY });
  return fills.find(([, , w, h]) => Math.abs(w - 40) < 0.001 && Math.abs(h - 60) < 0.001);
}
const houseAtStart = findHouseRect(500, 500);
const houseAfterMove = findHouseRect(600, 600);
assert.ok(houseAtStart && houseAfterMove, 'top-down renderer paints the same building at both camera positions');
assert.equal(houseAtStart[2], houseAfterMove[2], 'building width stays fixed while map scrolls');
assert.equal(houseAtStart[3], houseAfterMove[3], 'building height stays fixed while map scrolls');
assert.ok(Math.abs(houseAfterMove[0] - houseAtStart[0] + 20) < 0.01, 'building translates across the screen with the world camera');
console.log('✓ Top-down: здания не меняют размер, карта прокручивается под камерой.');

const gameplayVector = fs.readFileSync(path.join(ROOT, 'assets/anywhere-city-gameplay.svg'), 'utf8');
assert.match(gameplayVector, /width="4096" height="4108" viewBox="0 0 1024 1027"/,
  'игровая карта имеет векторное масштабирование от размеров исходного плана');
const vectorLayers = gameplayVector.match(/<path\b/g) || [];
const vectorContours = gameplayVector.match(/[Mm]-?\d+,-?\d+h/g) || [];
assert.ok(vectorLayers.length >= 18 && vectorLayers.length <= 24,
  'исходные цвета плана собраны в компактные векторные слои');
assert.ok(vectorContours.length > 130000,
  'карта перерисована более чем 130 тысячами joined vector contours');
assert.ok(Buffer.byteLength(gameplayVector, 'utf8') < 2 * 1024 * 1024,
  'traced artwork stays under the 2 MiB standalone asset budget');
assert.doesNotMatch(gameplayVector, /<image\b/i,
  'в SVG нет вставленной растровой подложки');
assert.ok(fs.existsSync(path.join(ROOT, 'assets/anywhere-city-collision.webp')),
  'отображение и коллизии берутся из отдельной векторной карты и её маски');
console.log('✓ Anywhere City: компактная векторная перерисовка сохраняет план улиц, зданий и районов.');

const authoredMap = { width: 1024, height: 1027 };
trafficWorld.mapArtworkId = 'gta2-anywhere-city';
trafficWorld.gameplayMapMode = 'procedural';
trafficWorld.mapArtworkImage = authoredMap;
imagesDrawn.length = 0;
render.renderTopDown({ world: trafficWorld, trafficCars: [], simSec: 0, player: null, remotes: [] },
  { width: 400, height: 400, getContext: () => ctx }, { zoom: 0.13, camX: 500, camY: 500 });
assert.ok(!imagesDrawn.some(([image]) => image === authoredMap), 'игровая сцена не растягивает план-картинку поверх текстурируемых кварталов');
imagesDrawn.length = 0;
render.renderMinimap({ world: trafficWorld, player: { x: 500, y: 500 }, remotes: [] },
  { width: 400, height: 400, getContext: () => ctx });
assert.ok(imagesDrawn.some(([image]) => image === authoredMap), 'полная карта по-прежнему показывает точный план Anywhere City');
const gameplayAtlas = { width: 1024, height: 1027, traced: true };
trafficWorld.gameplayMapMode = 'authored';
trafficWorld.gameplayMapImage = gameplayAtlas;
imagesDrawn.length = 0;
render.renderTopDown({ world: trafficWorld, trafficCars: [], simSec: 0, player: null, remotes: [] },
  { width: 400, height: 400, getContext: () => ctx }, { zoom: 0.16, camX: 500, camY: 500 });
assert.ok(imagesDrawn.some(([image]) => image === gameplayAtlas), 'игровой кадр рисует отдельную очищенную карту, перерисованную из референса');
assert.ok(!imagesDrawn.some(([image]) => image === authoredMap), 'игровая сцена не использует карту-план с подписями и значками как фон');
console.log('✓ Anywhere City: top-down использует очищенную трассированную карту, а обзор — исходный план.');
delete trafficWorld.mapArtworkId;
delete trafficWorld.gameplayMapMode;
delete trafficWorld.mapArtworkImage;
delete trafficWorld.gameplayMapImage;

const cars = render.trafficCars(trafficWorld, 0);
assert.equal(cars.length, 10, 'на двух проспектах создано 10 движущихся машин');
for (const direction of [
  (car) => car.dirX > 0.99 && Math.abs(car.dirY) < 0.01,
  (car) => car.dirX < -0.99 && Math.abs(car.dirY) < 0.01,
  (car) => car.dirY > 0.99 && Math.abs(car.dirX) < 0.01,
  (car) => car.dirY < -0.99 && Math.abs(car.dirX) < 0.01,
]) assert.ok(cars.some(direction), 'машины едут в каждом из четырёх направлений');

const mapCanvas = { width: 400, height: 400, getContext: () => ctx };
render.renderTopDown({
  world: trafficWorld, trafficCars: cars, simSec: 0,
  player: { x: 500, y: 500, name: 'Крыс', dirX: 0, dirY: -1 },
  remotes: [],
}, mapCanvas, { zoom: 0.2, camX: 500, camY: 500 });
assert.ok(rotations.some((angle) => Math.abs(angle - Math.PI / 2) < 0.001), 'машины повернуты боком при движении вниз');
assert.ok(rotations.some((angle) => Math.abs(angle + Math.PI / 2) < 0.001), 'машины повернуты боком при движении вверх');
assert.ok(rotations.some((angle) => Math.abs(angle) < 0.001), 'машины повернуты носом вправо');
assert.ok(rotations.some((angle) => Math.abs(Math.abs(angle) - Math.PI) < 0.001), 'машины повернуты носом влево');
console.log('✓ Трафик: 2D-кузов показывает перед/зад и поворачивается во все четыре стороны.');

const rotationCount = rotations.length;
render.renderTopDown({
  world: trafficWorld, trafficCars: [], simSec: 5, heat: 80,
  player: null, remotes: [],
  parkedCars: [{ id: 'car-1', x: 460, y: 500, angle: 0.2, color: '#5b8ec9' }],
  police: [{ id: 'police-1', x: 540, y: 500, angle: -0.4, color: '#31517c' }],
  vehicle: { id: 'car-2', x: 500, y: 540, angle: 1.1, speed: 360, color: '#c95b5b' },
}, mapCanvas, { zoom: 0.2, camX: 500, camY: 500 });
assert.equal(rotations.length - rotationCount, 3, 'рендер отдельно рисует припаркованную, полицейскую и управляемую машины');
assert.ok(colors.includes('#ff4458') && (colors.includes('#36a8ff') || colors.includes('#2c9eff')),
  'на полицейской машине отрисована мигающая красно-синяя световая панель');
assert.ok(labels.includes('GTR · карта сверху'), 'над картой остаётся подпись игрового мира');
console.log('✓ Транспорт: рендерит личный автомобиль, припаркованные машины и патруль с мигалкой.');

const territory = {
  docks: { owner: 'dock', influence: { dock: 72, tail: 16, neon: 12 } },
};
render.renderTopDown({
  world: trafficWorld, trafficCars: [], simSec: 0, player: null, remotes: [],
  territory, districtId: 'docks',
}, mapCanvas, { zoom: 0.2, camX: 500, camY: 500 });
assert.ok(colors.includes('rgba(255,209,102,0.194)'), 'районная зона на игровом поле окрашена по контролирующей банде');
assert.ok(strokes.some((color) => String(color).startsWith('rgba(255,209,102,0.365')),
  'граница своего района выделена, не масштабируя здания');

colors.length = 0;
render.renderMinimap({ world: trafficWorld, territory, districtId: 'docks', player: null, remotes: [] }, mapCanvas);
assert.ok(colors.some((color) => String(color).startsWith('rgba(255,209,102,0.24')),
  'мини-карта показывает цвет и силу контроля района');
console.log('✓ Карта банд: территория и контроль видны в основном виде и на мини-карте.');

const oldBuildings = trafficWorld.buildings;
trafficWorld.buildings = [{
  id: 'test-big-cube', x: 300, y: 300, w: 400, h: 400, floors: 18,
  form: 'landmark-cube', material: 'monolith', texture: 'cube-grid', landmark: true,
  cubeDepth: 96, accent: '#ffd166', tone: 0,
}];
labels.length = 0; fills.length = 0; strokes.length = 0;
render.renderTopDown({ world: trafficWorld, trafficCars: [], simSec: 0, player: null, remotes: [] },
  mapCanvas, { zoom: 0.2, camX: 500, camY: 500 });
assert.ok(labels.includes('GTR'), 'большой куб отрисовывается как подписанный городской ориентир');
assert.ok(fills.some(([, , w, h]) => Math.abs(w - 80) < 0.001 && Math.abs(h - 80) < 0.001) && strokes.length > 4,
  'куб сохраняет размер footprint и получает повторяемую геометрическую текстуру');
fills.length = 0;
render.renderMinimap({ world: trafficWorld, territory, districtId: 'docks', player: null, remotes: [] }, mapCanvas);
assert.ok(fills.some(([, , w, h]) => Math.abs(w - 4.44) < 0.02 && Math.abs(h - 4.44) < 0.02),
  'монолит отмечен отдельным маркером на мини-карте');
trafficWorld.buildings = oldBuildings;
console.log('✓ Blockout: большой монолитный куб и геометрическая фактура рисуются отдельным слоем.');

const generationStartedAt = Date.now();
const fullCity = sandbox.RatCityWorld.generate(2026);
const generationElapsedMs = Date.now() - generationStartedAt;
assert.ok(generationElapsedMs < 5000,
  `64x64 city generation should stay comfortably below the VM script budget (took ${generationElapsedMs} ms)`);
const overviewCanvas = { width: 960, height: 960, getContext: () => ctx };
labels.length = 0; fills.length = 0; strokes.length = 0;
render.renderMinimap({ world: fullCity, player: { x: 5000, y: 6000 }, remotes: [] }, overviewCanvas);
assert.equal(fullCity.size, 32000);
assert.equal(fullCity.gridSize, 64);
assert.equal(fullCity.blocks.length, 4096);
assert.equal(fullCity.bridges.length, 5);
assert.equal(fullCity.neighborhoods.length, 18);
assert.ok(fullCity.buildings.length > 7000 && fullCity.pois.length >= 120,
  'генератор собрал плотную 64 × 64 карту кварталов, зданий и активностей');
assert.ok(labels.includes('ДАУНТАУН') && labels.includes('НОЧНАЯ МИЛЯ'),
  'обзор подписывает самостоятельные районы, как на референсной карте');
assert.ok(fills.length > 3000, 'полноэкранный план рисует кварталы и плотные отпечатки зданий');
console.log('✓ Большая карта: 64x64 квартала, 18 местностей, 5 мостов и детальный план города.');

// The reference map also supplies the walkable raster used in live play.
const maskWidth = 24, maskHeight = 24;
const maskPixels = new Uint8ClampedArray(maskWidth * maskHeight * 4);
for (let i = 0; i < maskPixels.length; i += 4) {
  maskPixels[i] = 110; maskPixels[i + 1] = 110; maskPixels[i + 2] = 110; maskPixels[i + 3] = 255;
}
for (let y = 2; y <= 4; y++) for (let x = 2; x <= 4; x++) {
  const i = (y * maskWidth + x) * 4;
  maskPixels[i] = 20; maskPixels[i + 1] = 20; maskPixels[i + 2] = 20;
}
for (let y = 8; y < 24; y++) for (let x = 8; x < 24; x++) {
  const i = (y * maskWidth + x) * 4;
  maskPixels[i] = 30; maskPixels[i + 1] = 110; maskPixels[i + 2] = 180;
}
class RasterImageStub {
  constructor() {
    this.complete = false; this.width = maskWidth; this.height = maskHeight;
    this.naturalWidth = maskWidth; this.naturalHeight = maskHeight;
  }
  set src(value) {
    this.url = value; this.complete = true;
    if (this.onload) this.onload();
  }
}
const maskSandbox = { console, URL, Image: RasterImageStub };
maskSandbox.window = maskSandbox; maskSandbox.globalThis = maskSandbox;
maskSandbox.document = {
  baseURI: 'https://example.test/rat-city/index.html',
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => ({
      drawImage() {},
      getImageData: () => ({ data: maskPixels }),
    }),
  }),
};
vm.createContext(maskSandbox);
for (const rel of ['src/core.js', 'src/avatar.js', 'src/renderer2d.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), maskSandbox, { filename: rel });
}
const maskRender = maskSandbox.RatCityRender.create({ canvas: { getContext: () => ctx } });
const maskWorld = { mapArtworkId: 'gta2-anywhere-city', size: 24 };
assert.equal(maskRender.isMapBlocked(maskWorld, 3.5, 3.5, 0), true,
  'растровая карта блокирует тёмные крыши');
assert.equal(maskRender.isMapBlocked(maskWorld, 6.5, 6.5, 0), false,
  'растровая карта оставляет открытый тротуар проходимым');
assert.equal(maskRender.isMapBlocked(maskWorld, 16.5, 16.5, 0), true,
  'связная водная область блокирует путь, как в референсе');
maskWorld.gameplayMapMode = 'procedural';
assert.equal(maskRender.isMapBlocked(maskWorld, 3.5, 3.5, 0), null,
  'процедурная игровая сцена передаёт коллизии геометрии города, а не картинке-референсу');
console.log('✓ Anywhere City: векторная карта, collision mask и полный обзор загружаются раздельно.');
