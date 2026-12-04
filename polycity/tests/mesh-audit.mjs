import assert from 'node:assert/strict';
import { createEngine, createRng } from '../../ratcore/ratcore.js';
import { createCity, checked } from '../world.js';
import { MODEL_COUNT, BASE_MODEL_COUNT, modelFamilies, modelRecipe } from '../assets.js';
import { clipBoxJoints } from '../joints.js';

const fields=['open','nonManifold','degen','uvZero','uvFlip','normalMismatch','tJunctions'];
const groups=new Map();
function audit(build, mesh, group) {
  const r=checked(build.inspect({mesh}));
  assert.ok(r.vertexCount>0 && r.triCount>0,group);
  const row=groups.get(group)??{meshes:0,triangles:0,watertight:0,...Object.fromEntries(fields.map(k=>[k,0]))};
  row.meshes++;row.triangles+=r.triCount;row.watertight+=Number(r.watertight);
  for(const k of fields) row[k]+=r.defects[k];
  groups.set(group,row);
}
const {tools}=createEngine({modules:['anim'],heightField:{width:43,height:35,cellSize:10,originX:-230,originY:-170}});
const seen=new Set();
const rng=createRng(7742);
const city=createCity({...tools,build:{...tools.build,placeEntity(args){
  if(!seen.has(args.mesh.id)) {
    seen.add(args.mesh.id);
    const group=args.id.startsWith('car-cabin-')?'car-cabin':args.id.split(/[:-]/)[0];
    audit(tools.build,args.mesh,`Город / ${group}`);
  }
  return tools.build.placeEntity(args);
}}},()=>rng.next());
for(const entry of city.entries) if(!entry.walkIn) city.getFloor(entry);
assert.equal(city.floorCache.size,city.entries.filter(e=>!e.walkIn).length);
for(let id=0;id<MODEL_COUNT;id++){
  const {build}=createEngine({}).tools;
  const mesh=checked(build.fromRecipe({ops:clipBoxJoints(modelRecipe(id)),preserveColors:true,stitch:false}));
  audit(build,mesh,`Каталог / ${modelFamilies[(id%BASE_MODEL_COUNT)>>6]}`);
}
const sum=rows=>Object.fromEntries(Object.keys(rows[0]).map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]));
const totals=Object.fromEntries(['Город','Каталог'].map(prefix=>[prefix,sum([...groups].filter(([k])=>k.startsWith(prefix)).map(([,v])=>v))]));
assert.equal(totals.Каталог.meshes,MODEL_COUNT);
assert.equal(groups.get('Город / car-cabin').watertight,3);
// У постоянного жителя FLOOR_NPC (world.js) 7 частей, чьи id тоже начинаются с 'floor':
// body + arm:±1 + leg:±1 + shin:±1 — их движок аудирует отдельно от половых сеток.
assert.equal(groups.get('Город / floor').meshes,city.floorCache.size*2 + 7);
for (const [group,row] of groups) for(const k of fields.filter(k=>k!=='tJunctions')) assert.equal(row[k],0,`${group}: ${k}`);
console.log(JSON.stringify({totals,groups:Object.fromEntries(groups)},null,2));
