import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readXml } from 'rbx-dom';
import { LuauState } from 'luau-web';
import { root, createScene } from './world.mjs';

const placePath = path.join(root, 'Skyhop.rbxlx');
assert(fs.existsSync(placePath), 'Skyhop.rbxlx must exist; run npm run build first');
const xml = fs.readFileSync(placePath, 'utf8');
assert(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>'));
assert(xml.includes('<roblox ') && xml.includes('version="4"'));
const dom = readXml(Buffer.from(xml), { propertyBehavior: 'errorOnUnknown' });
const instances = dom.descendants();
const find = (className, name) => instances.find((i) => i.className === className && (!name || i.name === name));
assert(find('Workspace', 'Workspace'));
assert(find('Script', 'SkyhopServer'));
assert(find('LocalScript', 'SkyhopClient'));
assert(find('ModuleScript', 'Config'));
assert(find('ModuleScript', 'Rules'));
assert(find('ModuleScript', 'WorldData'));
assert(find('SpawnLocation', 'SpawnLocation'));
assert.equal(instances.filter((i) => i.className === 'RemoteEvent').length, 3);
assert.equal(instances.filter((i) => i.className === 'Sound').length, 9);
assert.equal(instances.filter((i) => i.className === 'AlignPosition').length, 4);
assert.equal(instances.filter((i) => i.className === 'AlignOrientation').length, 4);
assert.equal(instances.filter((i) => i.className === 'ProximityPrompt').length, 2);
assert(instances.filter((i) => i.className === 'ParticleEmitter').length >= 12);
assert(instances.filter((i) => i.className === 'WeldConstraint').length >= 260);
assert(instances.filter((i) => i.className === 'WeldConstraint').every((i) => i.properties.CFrame0?.CFrame));

for (const instance of instances) {
  for (const [name, value] of Object.entries(instance.properties)) {
    if (value?.Ref && value.Ref !== '00000000000000000000000000000000') assert(dom.instance(value.Ref), `${instance.name}.${name} has a dangling reference`);
  }
}

const sourceMap = { Config: 'Config.lua', Rules: 'Rules.lua', WorldData: 'WorldData.lua', SkyhopServer: 'Server.server.lua', SkyhopClient: 'Client.client.lua' };
for (const [name, file] of Object.entries(sourceMap)) {
  const instance = instances.find((i) => i.name === name && ['Script', 'LocalScript', 'ModuleScript'].includes(i.className));
  assert(instance, `${name} missing`);
  assert.equal(instance.properties.Source.String, fs.readFileSync(path.join(root, 'src', file), 'utf8'), `${name} source differs from repository`);
}

const { data } = createScene();
assert.equal(data.islands.length, 6);
assert.equal(data.pads.length, 25);
assert.equal(data.stars.length, 43);
assert.equal(data.movers.length, 4);
assert.equal(data.fans.length, 2);
assert.equal(new Set(data.stars.map((s) => s.id)).size, data.stars.length);
for (const s of data.stars) assert(s.stage >= 0 && s.stage <= 5 && Number.isFinite(s.position[1]));
for (let index = 1; index < data.pads.length; index++) {
  const a = data.pads[index - 1], b = data.pads[index];
  if (a.segment[0] !== b.segment[0]) continue;
  const gap = Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
  assert(gap < 11, `pad gap too large: ${a.id} -> ${b.id}: ${gap}`);
  assert(Math.abs(a.position[1] - b.position[1]) < 3, `height step too large: ${a.id} -> ${b.id}`);
}

for (const name of ['Star', 'Checkpoint', 'Finish', 'Dash', 'Jump', 'Wind', 'Click', 'Fall', 'Ambient']) {
  const file = path.join(root, 'audio', `${name}.wav`);
  assert(fs.existsSync(file), `missing original audio: ${name}.wav`);
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
  assert.equal(bytes.subarray(8, 12).toString(), 'WAVE');
  assert.equal(bytes.readUInt16LE(22), 1, `${name} must be mono`);
  assert.equal(bytes.readUInt32LE(24), 44100, `${name} sample rate`);
  assert(bytes.length > 1000, `${name} is empty`);
}

const luau = await LuauState.createAsync();
try {
  for (const [name, file] of Object.entries(sourceMap)) {
    const code = fs.readFileSync(path.join(root, 'src', file), 'utf8');
    luau.loadstring(code, name, true);
  }
  const rules = fs.readFileSync(path.join(root, 'src', 'Rules.lua'), 'utf8');
  const checks = `
local Rules = (function()\n${rules}\nend)()
local trails = { { Id = 'mint', Name = 'Mint', Price = 0 }, { Id = 'cherry', Name = 'Cherry', Price = 35 } }
local p = Rules.sanitizeProfile({ coins = -10, stars = 2.9, finishes = 3, best = -8, owned = { cherry = true, hacker = true }, equipped = 'hacker' }, trails)
assert(p.coins == 0 and p.stars == 2 and p.finishes == 3 and p.best == 0)
assert(p.owned.mint and p.owned.cherry and not p.owned.hacker and p.equipped == 'mint')
assert(Rules.formatTime(125.9) == '02:05')
assert(Rules.dailyKey(0) == '1970-01-01')
assert(Rules.canAdvance(0, 1, 5) and Rules.canAdvance(4, 5, 5))
assert(not Rules.canAdvance(0, 2, 5) and not Rules.canAdvance(5, 6, 5))
assert(Rules.canCollect({}, 'S01', 1, 0) and not Rules.canCollect({ S01 = true }, 'S01', 1, 0))
assert(not Rules.canCollect({}, 'S01', 3, 0))
assert(Rules.starReward(3, false) == 3 and Rules.starReward(3, true) == 6)
assert(Rules.finishReward(60, 30, 20, 29) == 60 and Rules.finishReward(60, 30, 20, 30) == 80)
assert(Rules.newBest(0, 45) == 45 and Rules.newBest(50, 45) == 45 and Rules.newBest(40, 45) == 40)
local ok = Rules.purchase(p, trails[2])
assert(ok and p.equipped == 'cherry' and p.coins == 0)
p.owned.cherry = nil; p.coins = 34
ok = Rules.purchase(p, trails[2])
assert(not ok and p.coins == 34)
p.coins = 35
ok = Rules.purchase(p, trails[2])
assert(ok and p.coins == 0 and p.owned.cherry and p.equipped == 'cherry')
return true`;
  const result = await luau.loadstring(checks, 'SkyhopRulesTests', true)();
  assert.equal(result[0], true);
  const worldCode = fs.readFileSync(path.join(root, 'src', 'WorldData.lua'), 'utf8');
  const worldTest = `local w = (function()\n${worldCode}\nend)(); assert(#w.islands == 6 and #w.pads == 25 and #w.stars == 43 and #w.movers == 4 and #w.fans == 2); return true`;
  assert.equal((await luau.loadstring(worldTest, 'SkyhopWorldTests', true)())[0], true);
} finally {
  luau.destroy();
}

console.log(`PASS: ${instances.length} XML instances, 5 Luau scripts, 43 stars, 4 movers, 2 fans, 9 WAV files, all references and rules valid.`);
