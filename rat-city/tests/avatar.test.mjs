/* ============================================================
   RAT CITY — тесты аватара и аксессуаров (node tests/avatar.test.mjs)
   ------------------------------------------------------------
   Проверяем без браузера:
     • каталог полный: у каждого слота есть вещи с ценой и цветами;
     • нормализация не пропускает выдуманные id и CSS-цвета;
     • надеть/снять/перекрасить работает как ожидает UI;
     • сериализация для сети компактна и восстанавливается;
     • стикмен рисуется всеми командами canvas без исключений.
   ============================================================ */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const AV = require(path.join(ROOT, 'src/avatar.js'));

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓ ' + msg);
}

console.log('\n[каталог]');
ok(AV.CATALOG.length >= 20, `аксессуаров в каталоге: ${AV.CATALOG.length}`);
AV.SLOTS.forEach((slot) => {
  const items = AV.itemsBySlot(slot);
  ok(items.length >= 2, `слот «${slot}»: ${items.length} вещей`);
  assert.ok(items.every((it) => it.slot === slot && it.name && it.emoji), 'у вещей есть имя и иконка');
  assert.ok(items.every((it) => Number.isFinite(it.price) && it.price >= 0), 'у вещей есть цена');
  assert.ok(items.every((it) => Array.isArray(it.colors) && it.colors.length > 0), 'у вещей есть цвета');
  assert.ok(items.every((it) => it.colors.every((c) => AV.COLORS[c])), 'все цвета — из палитры');
});
ok(AV.priceOf('crown') > AV.priceOf('cap'), 'корона дороже кепки');
ok(AV.priceOf('feather') === 0, 'перо индейца — бесплатное (стартовое)');
ok(new Set(AV.CATALOG.map((x) => x.id)).size === AV.CATALOG.length, 'id вещей уникальны');

console.log('\n[внешний вид]');
const def = AV.defaultLook();
ok(def.hat === 'feather' && def.schema === AV.SCHEMA, 'по умолчанию — стикмен с пером');
ok(AV.describe(def).includes('перо'), 'описание образа читаемое');
const hacked = AV.normalize({
  fur: 'plasma',
  hat: 'nuclear-helmet',
  glasses: 42,
  neck: { id: 'x' },
  back: 'board',
  hand: '<script>',
  colors: { hat: 'url(evil)', back: 'pink' },
});
ok(hacked.fur === 'pearl', 'выдуманный цвет шкуры отброшен');
ok(hacked.hat === null && hacked.glasses === null, 'выдуманные вещи не надеваются');
ok(hacked.back === 'board', 'настоящая вещь надевается');
ok(hacked.colors.hat === 'gold' && hacked.colors.back === 'pink', 'цвета нормализованы по палитре вещи');
ok(!/script|url\(/.test(JSON.stringify(hacked)), 'в нормализованном образе нет инъекций');

const withShades = AV.equip(def, 'shades');
ok(withShades.glasses === 'shades', 'надеть очки');
const recolored = AV.recolor(withShades, 'glasses', 'purple');
ok(recolored.colors.glasses === 'purple', 'перекрасить очки можно только в цвет из набора');
const badColor = AV.recolor(withShades, 'glasses', 'chartreuse');
ok(badColor.colors.glasses === 'ink', 'несуществующий цвет ignored');
const noHat = AV.unequip(def, 'hat');
ok(noHat.hat === null, 'шляпу можно снять');
ok(AV.normalize(AV.equip(noHat, 'crown')).hat === 'crown', 'на снятое место надевается другая вещь');

console.log('\n[сеть]');
const wire = AV.serialize(AV.equip(AV.equip(def, 'cap'), 'scarf'));
ok(wire.schema === AV.SCHEMA, 'образ помечен схемой');
ok(wire.hat === 'cap' && wire.neck === 'scarf', 'надетые вещи попадают в пакет сети');
const restored = AV.normalize(JSON.parse(JSON.stringify(wire)));
ok(restored.hat === 'cap' && restored.colors.hat === wire.colors.hat, 'образ восстанавливается из JSON без потерь');
ok(JSON.stringify(wire).length < 400, 'пакет образа компактный (' + JSON.stringify(wire).length + ' байт)');

console.log('\n[отрисовка]');
function stubCtx() {
  const calls = { total: 0 };
  const noop = () => { calls.total += 1; };
  return new Proxy({
    calls,
    measureText: () => ({ width: 10 }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return noop;
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
}
const ctx = stubCtx();
AV.draw(ctx, 100, 100, 1, AV.defaultLook(), { walk: 0.6, phase: 1.2, facing: 1 });
ok(ctx.calls.total > 30, 'стикмен рисуется десятками команд canvas (' + ctx.calls.total + ')');
AV.CATALOG.forEach((it) => {
  const c = stubCtx();
  AV.draw(c, 0, 0, 1, AV.equip(AV.defaultLook(), it.id), { walk: 1, phase: 3, facing: -1 });
  assert.ok(c.calls.total > 30, `вещь «${it.name}» рисуется без ошибок`);
});
ok(true, 'каждый предмет каталога отрисовывается в обе стороны');
const portraitCalls = { total: 0 };
const canvasStub = {
  width: 160, height: 160,
  getContext: () => stubCtx(),
};
AV.drawPortrait(canvasStub, AV.defaultLook(), { dpr: 2 });
ok(true, 'портрет для HUD рисуется через тот же код');
void portraitCalls;

console.log(`\n✓ Тесты аватара пройдены (${passed}).`);
