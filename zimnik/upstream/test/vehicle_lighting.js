// Vehicle paint and tyre detail stay clearly readable under moonlight, without changing daytime colours.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = { console, Math, performance: { now: () => Date.now() }, localStorage: { getItem() { return null; }, setItem() {} }, process };
vm.createContext(ctx);
for (const file of ['00_util.js', '30_palette.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), ctx, { filename: file });
}
const result = JSON.parse(vm.runInContext(`(() => {
  const rgb = s => s.match(/[\\d.]+/g).slice(0, 3).map(Number);
  const day = computePalette(12.5, 'clear'), dusk = computePalette(18.5, 'clear'), night = computePalette(23, 'clear');
  const paint = '#b56e3e', tyre = '#777777';
  const colours = p => ({ paint: rgb(makeLit(p)(paint)), vehiclePaint: rgb(makeLit(p, true)(paint)), tyre: rgb(makeLit(p)(tyre)), vehicleTyre: rgb(makeLit(p, true)(tyre)) });
  return JSON.stringify({ day: colours(day), dusk: colours(dusk), night: colours(night) });
})()`, ctx));
const average = c => (c[0] + c[1] + c[2]) / 3;
assert.deepEqual(result.day.vehiclePaint, result.day.paint, 'daylight paint is unchanged');
assert.deepEqual(result.day.vehicleTyre, result.day.tyre, 'daylight tyres are unchanged');
assert.ok(average(result.dusk.vehiclePaint) > average(result.dusk.paint) + 5, 'paint stays legible in dusk silhouette lighting');
assert.ok(average(result.dusk.vehicleTyre) > average(result.dusk.tyre) + 5, 'tyre shading retains detail at dusk');
assert.ok(average(result.night.vehiclePaint) >= 75, 'the stock rust-orange paint is clearly readable under moonlight with lamps off');
assert.ok(average(result.night.vehiclePaint) > average(result.night.paint) + 35, 'vehicle paint is lifted well clear of the near-black landscape silhouette at night');
assert.ok(average(result.night.vehicleTyre) > average(result.night.tyre) + 25, 'tyre shading retains visible detail under moonlight');
assert.ok(average(result.night.vehiclePaint) < average(result.day.paint), 'vehicles remain darker than daylight under night lighting');
console.log(`Vehicle lighting: dusk paint ${Math.round(average(result.dusk.paint))} → ${Math.round(average(result.dusk.vehiclePaint))}, night ${Math.round(average(result.night.paint))} → ${Math.round(average(result.night.vehiclePaint))}.`);
