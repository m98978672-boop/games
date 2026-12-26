import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readXml, ReflectionDatabase } from 'rbx-dom';
import { LuauState } from 'luau-web';
import { root, createScene } from './world.mjs';

const place = path.join(root, 'CargoTycoon.rbxlx');
assert(fs.existsSync(place), 'CargoTycoon.rbxlx missing; run npm run build');
const xml = fs.readFileSync(place, 'utf8');
assert(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>'));
assert(xml.includes('<roblox ') && xml.includes('version="4"'));
const dom = readXml(Buffer.from(xml), { propertyBehavior: 'errorOnUnknown' });
const instances = dom.descendants();
const find = (className, name) => instances.find(i => i.className === className && (!name || i.name === name));
assert(find('Workspace','Workspace')); assert(find('Script','CargoServer')); assert(find('LocalScript','CargoClient'));
for (const name of ['Config','Rules','WorldData']) assert(find('ModuleScript',name));
assert(find('SpawnLocation','SpawnLocation'));
assert.equal(instances.filter(i=>i.className==='RemoteEvent').length,3);
assert.equal(instances.filter(i=>i.className==='Sound').length,4);
assert.equal(instances.filter(i=>i.className==='VehicleSeat').length,12);
assert(instances.filter(i=>i.className==='VehicleSeat').every(i=>(i.properties.Disabled?.Bool ?? i.properties.Disabled)===true));
assert.equal(instances.filter(i=>i.className==='ProximityPrompt').length,36);
assert(instances.filter(i=>i.className==='ProximityPrompt'&&i.name==='Drive').every(i=>(i.properties.Enabled?.Bool ?? i.properties.Enabled)===false));
assert(instances.filter(i=>i.className==='SurfaceGui').length >= 50);
assert(instances.filter(i=>i.className==='Weld').length >= 200);
assert(instances.filter(i=>i.className==='Weld').every(i=>i.properties.C0?.CFrame && i.properties.C1?.CFrame && i.properties.Enabled?.Bool === true));
for(const wheel of instances.filter(i=>i.className==='Part'&&i.name.startsWith('Wheel'))){const rotation=wheel.properties.CFrame.CFrame.orientation;assert(Math.abs(rotation[0][0]-1)<0.001&&Math.abs(rotation[1][1]-1)<0.001&&Math.abs(rotation[2][2]-1)<0.001,'truck wheel axle must stay horizontal along X');}

const reflection = new ReflectionDatabase();
const known = new Map();
for (const instance of instances) {
  if (!known.has(instance.className)) known.set(instance.className,new Set(reflection.superclasses(instance.className).flatMap(name=>reflection.propertyNames(name))));
  for (const [name,value] of Object.entries(instance.properties)) {
    assert(known.get(instance.className).has(name),`${instance.className}.${name} is not a Roblox property`);
    if (value?.Ref && value.Ref !== '00000000000000000000000000000000') assert(dom.instance(value.Ref),`${instance.name}.${name} dangling reference`);
  }
}
const sourceMap={Config:'Config.lua',Rules:'Rules.lua',WorldData:'WorldData.lua',CargoServer:'Server.server.lua',CargoClient:'Client.client.lua'};
for(const [name,file] of Object.entries(sourceMap)){
  const instance=instances.find(i=>i.name===name&&['Script','LocalScript','ModuleScript'].includes(i.className));
  assert(instance,`${name} missing`); assert.equal(instance.properties.Source.String,fs.readFileSync(path.join(root,'src',file),'utf8'),`${name} source differs`);
}
const {data,visuals}=createScene();
assert.equal(data.plots.length,4); assert.equal(data.cities.length,6); assert(data.roads.length>=14); assert(visuals.length>900); assert(find('Part','Ground').properties.Size.Vector3[0]===1200); assert(find('Model','City_hub')); assert(find('Model','City_forest'));
assert.equal(instances.filter(i=>i.name==='OfficeInteriorDesk').length,4);
assert(instances.filter(i=>i.name==='OfficeBody').every(i=>Math.abs(i.properties.Size.Vector3[1]-0.6)<0.001));
for(const plot of data.plots){
  assert.equal(plot.parking.length,3); assert.equal(plot.routes.supplier.length,3); assert.equal(plot.routes.market.length,3);
  for(let index=0;index<3;index++){
    assert.deepEqual(plot.routes.supplier[index][0],plot.parking[index]); assert.deepEqual(plot.routes.market[index][0],plot.parking[index]);
    assert(Math.abs(plot.routes.supplier[index].at(-1)[0]-(-151))<0.1); assert(Math.abs(plot.routes.market[index].at(-1)[0]-151)<0.1);
    for(const point of [...plot.routes.supplier[index],...plot.routes.market[index]]) assert(point.every(Number.isFinite));
  }
}

const luau=await LuauState.createAsync();
try{
  for(const [name,file] of Object.entries(sourceMap)) luau.loadstring(fs.readFileSync(path.join(root,'src',file),'utf8'),name,true);
  const config=fs.readFileSync(path.join(root,'src','Config.lua'),'utf8');
  const rules=fs.readFileSync(path.join(root,'src','Rules.lua'),'utf8');
  const checks=`
local Color3={fromRGB=function(r,g,b) return {r,g,b} end}
local Config=(function()\n${config}\nend)()
local Rules=(function()\n${rules}\nend)()
local p=Rules.sanitizeProfile(nil,Config)
assert(p.money==1000 and p.raw.wood==12 and p.raw.steel==8 and p.raw.plastic==8 and p.goods.crates==2)
assert(Rules.truckCount(p)==1 and Rules.truckCapacity(p,Config)==12 and Rules.truckSpeed(p,Config)==28 and not Rules.canSupply(p,'wood',16,0,Config))
assert(not Rules.techStatus(p,'furniture',Config)); assert(Rules.buyTech(p,'warehouse1',Config)); assert(p.money==780)
assert(Rules.buyTech(p,'furniture',Config)); assert(p.money==480 and Rules.productUnlocked(p,'furniture'))
assert(not Rules.buyTech(p,'electronics',Config)); p.money=10000; assert(Rules.buyTech(p,'electronics',Config)); assert(Rules.buyTech(p,'fleet2',Config)); assert(Rules.buyTech(p,'fleet3',Config)); assert(Rules.buyTech(p,'capacity1',Config)); assert(Rules.buyTech(p,'speed1',Config)); assert(Rules.buyTech(p,'warehouse2',Config)); assert(Rules.buyTech(p,'expansion',Config));
assert(Rules.truckCount(p)==3 and Rules.truckCapacity(p,Config)==24 and Rules.truckSpeed(p,Config)==35)
local rawCap,goodsCap=Rules.capacities(p,Config); assert(rawCap==240 and goodsCap==120)
assert(Rules.queueProduction(p,'crates',2,Config)); assert(p.raw.wood==8 and p.raw.plastic==6 and p.production.crates.queue==2)
assert(#Rules.tickProduction(p,6,Config)==1 and p.goods.crates==3 and p.production.crates.queue==1)
assert(#Rules.tickProduction(p,6,Config)==1 and p.goods.crates==4 and p.stats.produced==2)
local market={hot='crates'}; assert(Rules.officePrice(p,'crates',market,Config)==62)
local before=p.money; local sold,amount=Rules.sellOffice(p,'crates',1,market,Config); assert(sold and amount==62 and p.money==before+62 and p.goods.crates==3)
assert(Rules.supplyCost('wood',8,Config)==71); assert(Rules.canSupply(p,'wood',16,0,Config)); assert(Rules.canSupply(p,'wood',24,0,Config)); assert(not Rules.canSupply(p,'wood',25,0,Config))
local order=Rules.order(p,1,123,100,market,Config); assert(order.product=='crates' and order.quantity>=2 and order.quantity<=5 and order.expires==310)
p.goods.crates=10; assert(Rules.canShip(p,order,101,Config)); Rules.reserveOrder(p,order); assert(p.goods.crates==10-order.quantity); assert(not Rules.canShip(p,order,101,Config)); local cash=p.money; Rules.completeOrder(p,order); assert(p.money==cash+order.price and p.stats.onlineDelivered==1)
p.stats.produced=5; local claimed,reward=Rules.claimGoal(p,'produce',Config); assert(claimed and reward==120 and p.goalsClaimed.produce); assert(not Rules.claimGoal(p,'produce',Config))
local invalid=Rules.sanitizeProfile({money=-10,tech={electronics=true},raw={wood=-5},goods={crates=999}},Config); assert(invalid.money==0 and not invalid.tech.electronics and invalid.raw.wood==0 and invalid.goods.crates<=30)
local overflow=Rules.sanitizeProfile({raw={wood=1000,steel=1000,plastic=1000},goods={crates=1000,furniture=1000,electronics=1000}},Config); assert(Rules.totalRaw(overflow)<=60 and Rules.totalGoods(overflow)<=30)
local loaded=Rules.sanitizeProfile({goods={crates=25},production={crates={queue=100,progress=3}}},Config); assert(loaded.production.crates.queue==5 and loaded.production.crates.progress==3)
local cycle=Rules.sanitizeProfile(nil,Config); assert(Rules.queueProduction(cycle,'crates',3,Config)); local made=Rules.tickProduction(cycle,18,Config); assert(#made==3 and cycle.goods.crates==5 and cycle.production.crates.queue==0 and cycle.production.crates.progress==0)
local job={path={{0,0,0},{10,0,0},{10,0,10}},segment=1,progress=0}; local pos,done=Rules.advanceRoute(job,1,10); assert(not done and pos[1]==10 and pos[3]==0); pos,done=Rules.advanceRoute(job,1,10); assert(done and pos[1]==10 and pos[3]==10)
return true`;
  assert.equal((await luau.loadstring(checks,'CargoRulesTests',true)())[0],true);
  const world=fs.readFileSync(path.join(root,'src','WorldData.lua'),'utf8');
  const worldTest=`local w=(function()\n${world}\nend)(); assert(#w.plots==4 and #w.plots[1].parking==3 and w.plots[1].routes.supplier[1][1][1]==w.plots[1].parking[1][1]); return true`;
  assert.equal((await luau.loadstring(worldTest,'CargoWorldTests',true)())[0],true);
}finally{luau.destroy();}
console.log(`PASS: ${instances.length} XML instances, 5 Luau scripts, 4 plots, 12 trucks, 16 upgrades, 3 products, 36 prompts, all references and economy rules valid.`);
