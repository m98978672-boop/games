import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readXml, ReflectionDatabase } from 'rbx-dom';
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
assert.equal(instances.filter((i) => i.className === 'AlignPosition').length, 6);
assert.equal(instances.filter((i) => i.className === 'AlignOrientation').length, 6);
assert.equal(instances.filter((i) => i.className === 'ProximityPrompt').length, 5);
assert(instances.filter((i) => i.className === 'ParticleEmitter').length >= 12);
assert(instances.filter((i) => i.className === 'SurfaceGui').length >= 25);
assert(instances.filter((i) => i.className === 'WedgePart').length >= 80);
assert(instances.filter((i) => i.className === 'Weld').length >= 500);
assert(instances.filter((i) => i.className === 'Weld').every((i) => i.properties.C0?.CFrame && i.properties.C1?.CFrame && i.properties.Enabled?.Bool === true));

const reflection = new ReflectionDatabase();
const knownProperties = new Map();
for (const instance of instances) {
  if (!knownProperties.has(instance.className)) knownProperties.set(instance.className, new Set(reflection.superclasses(instance.className).flatMap((name) => reflection.propertyNames(name))));
  const known = knownProperties.get(instance.className);
  for (const [name, value] of Object.entries(instance.properties)) {
    assert(known.has(name), `${instance.className}.${name} is not a Roblox property`);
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
assert.equal(data.pads.length, 20);
assert.equal(data.stars.length, 43);
assert.equal(data.movers.length, 6);
assert.equal(data.movers.filter(m=>!m.trial).length, 5);
assert.equal(data.fans.length, 2);
assert.equal(data.crumbles.length, 7);
assert.equal(data.crumbles.filter(c=>!c.trial).length, 6);
assert.equal(data.spinners.length, 2);
assert.equal(data.trials.length, 3);
assert.equal(data.trials.reduce((n,t)=>n+t.pads.length,0), 9);
assert.equal(data.trials.reduce((n,t)=>n+t.runes.length,0), 9);
assert.equal(new Set(data.stars.map((s) => s.id)).size, data.stars.length);
for (const s of data.stars) assert(s.stage >= 0 && s.stage <= 5 && Number.isFinite(s.position[1]));
for (let index = 1; index < data.pads.length; index++) {
  const a = data.pads[index - 1], b = data.pads[index];
  if (a.segment[0] !== b.segment[0]) continue;
  const moverA = data.movers.find(m=>m.pad===a.id), moverB = data.movers.find(m=>m.pad===b.id);
  const gap = Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]) + (moverA?.amplitude || 0) + (moverB?.amplitude || 0);
  assert(gap < 15, `pad gap too large: ${a.id} -> ${b.id}: ${gap}`);
  assert(Math.abs(a.position[1] - b.position[1]) < 3, `height step too large: ${a.id} -> ${b.id}`);
}
for (const trial of data.trials) {
  assert.equal(trial.runes.length, 3);
  assert.equal(trial.pads.length, 3);
  assert(trial.time >= 30 && trial.time <= 45);
  assert(trial.hint && trial.runes.every(r=>r.pad));
  assert.equal(trial.pads.filter(p=>p.kind==='moving').length,trial.id==='moon'?1:0);
  assert.equal(trial.pads.filter(p=>p.kind==='crumble').length,trial.id==='observatory'?1:0);
  const island = data.islands[trial.island];
  assert(Math.hypot(trial.beacon[0]-island.position[0],trial.beacon[2]-island.position[2]) < island.radius);
  for (let j=1;j<trial.pads.length;j++) {
    const a=trial.pads[j-1].position,b=trial.pads[j].position;
    const moverA=data.movers.find(m=>m.pad===trial.pads[j-1].id),moverB=data.movers.find(m=>m.pad===trial.pads[j].id);
    assert(Math.hypot(a[0]-b[0],a[2]-b[2])+(moverA?.amplitude||0)+(moverB?.amplitude||0) < 10, `${trial.id} trial gap too large`);
    assert(Math.abs(a[1]-b[1]) <= 1.6);
  }
}
assert(find('Folder','Trials'));
assert(find('Model','Gate'));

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
assert(Rules.sealCount(p.seals) == 0 and p.questStars == 0 and p.questTrials == 0)
assert(Rules.formatTime(125.9) == '02:05')
assert(Rules.dailyKey(0) == '1970-01-01')
assert(Rules.canAdvance(0, 1, 5) and Rules.canAdvance(4, 5, 5))
assert(not Rules.canAdvance(0, 2, 5) and not Rules.canAdvance(5, 6, 5))
assert(Rules.canCollect({}, 'S01', 1, 0) and not Rules.canCollect({ S01 = true }, 'S01', 1, 0))
assert(not Rules.canCollect({}, 'S01', 3, 0))
assert(Rules.starReward(3, false) == 3 and Rules.starReward(3, true) == 6)
assert(Rules.starReward(3, false, 3) == 6 and Rules.starReward(3, false, 6) == 9 and Rules.starReward(3, true, 6) == 9)
assert(Rules.finishReward(60, 30, 20, 29) == 60 and Rules.finishReward(60, 30, 20, 30) == 80)
assert(Rules.finishReward(60, 30, 20, 30, 140, 150, 25) == 105)
assert(Rules.finishReward(60, 30, 20, 30, 151, 150, 25) == 80)
p.seals.mint=true; p.seals.moon=true; p.seals.observatory=true; assert(Rules.sealCount(p.seals)==3)
Rules.resetQuest(p,'2026-12-26'); p.questStars=12; p.questTrials=1; assert(Rules.questReady(p,12,1)); p.questClaimed=true; assert(not Rules.questReady(p,12,1)); Rules.resetQuest(p,'2026-12-27'); assert(p.questStars==0 and not p.questClaimed)
assert(Rules.crumblePhase('warning',10,10.71,0.72,2.8)=='warning' and Rules.crumblePhase('warning',10,10.72,0.72,2.8)=='collapsed')
assert(Rules.crumblePhase('collapsed',10,12.8,0.72,2.8)=='ready')
assert(Rules.spinnerHit(3,0,1,0,5.5,0.85,2.25) and not Rules.spinnerHit(0,3,1,0,5.5,0.85,2.25) and not Rules.spinnerHit(3,0,4,0,5.5,0.85,2.25))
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
  const worldTest = `local w = (function()\n${worldCode}\nend)(); assert(#w.islands == 6 and #w.pads == 20 and #w.stars == 43 and #w.movers == 6 and #w.fans == 2 and #w.crumbles == 7 and #w.spinners == 2 and #w.trials == 3 and #w.trials[1].runes == 3); assert(w.trials[2].pads[2].kind == 'moving' and w.trials[3].pads[2].kind == 'crumble'); return true`;
  assert.equal((await luau.loadstring(worldTest, 'SkyhopWorldTests', true)())[0], true);
} finally {
  luau.destroy();
}

console.log(`PASS: ${instances.length} XML instances, 5 Luau scripts, 43 stars, 6 movers (1 trial), 7 crumble pads (1 trial), 2 spinners, 3 trials, 9 WAV files, all references and rules valid.`);
