import { readFileSync } from 'node:fs';
import { HEAD_VIEWS, BOLLARD_VIEWS, buildPhotoHead, buildPhotoBollard } from '../photo-character.js';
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
const imageSet=(name,views)=>views.map(view=>readFileSync(new URL(`../references/${name}-${view}.png`,import.meta.url)).toString('base64'));
const photoHead=buildPhotoHead(tools.build,imageSet('person-head',HEAD_VIEWS));
const photoBollard=buildPhotoBollard(tools.build,imageSet('bollard',BOLLARD_VIEWS));
const seen=new Set();
const rng=createRng(7742);
const city=createCity({...tools,build:{...tools.build,placeEntity(args){
  if(!seen.has(args.mesh.id)) {
    seen.add(args.mesh.id);
    // Kenney's authored car meshes are not watertight solids. Audit them
    // separately against explicit baselines rather than weakening the strict
    // zero-defect checks on procedural city geometry.
    const kenney={'car-owned:compact':'sedan','car-owned:sedan':'sedan','car-owned:taxi':'taxi','car-owned:sport':'sedanSports','car-owned:suv':'suv','police-car:body':'police'};
    const group=kenney[args.id]?`kenney-${kenney[args.id]}`:args.id.startsWith('car-cabin-')?'car-cabin':args.id.split(/[:-]/)[0];
    audit(tools.build,args.mesh,`Город / ${group}`);
  }
  return tools.build.placeEntity(args);
}}},()=>rng.next(),{photoHead,photoBollard});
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
// У постоянного жителя FLOOR_NPC (world.js) 8 частей, чьи id тоже начинаются с 'floor':
// body + head + arm:±1 + leg:±1 + shin:±1 — их движок аудирует отдельно от половых сеток.
assert.equal(groups.get('Город / floor').meshes,city.floorCache.size*2 + 8);
const kenneyBaselines={
  sedan:{meshes:2,open:40,nonManifold:0,uvFlip:0},
  sedanSports:{meshes:1,open:21,nonManifold:0,uvFlip:0},
  taxi:{meshes:1,open:20,nonManifold:0,uvFlip:0},
  suv:{meshes:1,open:14,nonManifold:0,uvFlip:0},
  police:{meshes:1,open:41,nonManifold:22,uvFlip:1},
};
for(const [name,baseline] of Object.entries(kenneyBaselines)){
  const group=`Город / kenney-${name}`,row=groups.get(group);
  assert.ok(row,`Отсутствует ${group}`);
  for(const [key,expected] of Object.entries(baseline))assert.equal(row[key],expected,`${group}: ${key}`);
  for(const key of ['degen','uvZero','normalMismatch'])assert.equal(row[key],0,`${group}: ${key}`);
}
for (const [group,row] of groups) if(!group.startsWith('Город / kenney-')) for(const k of fields.filter(k=>k!=='tJunctions')) assert.equal(row[k],0,`${group}: ${k}`);
console.log(JSON.stringify({totals,groups:Object.fromEntries(groups)},null,2));
