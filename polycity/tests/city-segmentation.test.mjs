import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createEngine} from '../../ratcore/ratcore.js';import {readCityGeometry} from '../city-glb-geometry.js';import {BUILDING,BUILDING_REGIONS} from '../city-details.js';import {partitionCityChunk,partitionCityRegions} from '../city-segmentation.js';
const box={minX:0,maxX:2,minY:0,maxY:2,bottom:0,top:2};
function faces(c){const out=[];if(!c)return out;for(let i=0;i<c.indices.length;i+=3){let f=[];for(let j=0;j<3;j++){let id=c.indices[i+j];f.push(...c.positions.slice(id*3,id*3+3),...(c.uvs?c.uvs.slice(id*2,id*2+2):[]));}out.push(JSON.stringify(f));}return out.sort();}
test('partition keeps crossing faces in the city and preserves all positions and UVs exactly',()=>{
 const chunk={positions:[.1,1,-.1,1,1,-.1,.1,1,-1,3,1,-1,3,1,-2],uvs:[0,0,1,0,0,1,1,1,.5,.5],indices:[0,1,2,1,3,2,1,3,4],stitch:false};const before=structuredClone(chunk),split=partitionCityChunk(chunk,box);
 assert.deepEqual(chunk,before);assert.equal(split.object.indices.length,3);assert.equal(split.city.indices.length,6);assert.equal(split.crossing,2);assert.deepEqual([...faces(split.city),...faces(split.object)].sort(),faces(chunk));
 assert.throws(()=>partitionCityChunk(chunk,{}));
 const none=partitionCityChunk(chunk,{...box,minX:10,maxX:11});assert.equal(none.city,chunk);assert.equal(none.object,null);
});
test('pilot building split partitions the supplied city without losing or duplicating textured faces',async()=>{
 const g=readCityGeometry(await readFile(new URL('../assets/uploaded-city.glb',import.meta.url)));let total=0,selected=0,crossing=0,parts=0;const t=createEngine({}).tools;
 for(const part of g.spatialChunks()){
  const {city,object,crossing:c}=partitionCityChunk(part,BUILDING);total+=(city?.indices.length||0)/3+(object?.indices.length||0)/3;crossing+=c;
  if(object){parts++;selected+=object.indices.length/3;assert.deepEqual([...faces(city),...faces(object)].sort(),faces(part));const mesh=t.build.indexed(object);assert.equal(mesh.ok,true,JSON.stringify(mesh.error));}
 }
 assert.equal(total,g.triangleCount);assert.equal(selected,2466);assert.equal(crossing,323);assert.ok(parts>0);
});


test('two disjoint building regions preserve every original face and its UV',async()=>{
 const g=readCityGeometry(await readFile(new URL('../assets/uploaded-city.glb',import.meta.url))),t=createEngine({}).tools;
 const totals={north:0,south:0},cross={north:0,south:0};let total=0;
 for(const part of g.spatialChunks()){
  const result=partitionCityRegions(part,BUILDING_REGIONS);total+=(result.city?.indices.length||0)/3;
  for(const id of Object.keys(cross))cross[id]+=result.crossings[id];
  if(result.objects.length){let all=faces(result.city);for(const {id,chunk} of result.objects){totals[id]+=chunk.indices.length/3;total+=chunk.indices.length/3;all.push(...faces(chunk));const mesh=t.build.indexed(chunk);assert.equal(mesh.ok,true,JSON.stringify(mesh.error));}assert.deepEqual(all.sort(),faces(part));}
 }
 assert.equal(total,g.triangleCount);assert.deepEqual(totals,{north:2466,south:2068});assert.deepEqual(cross,{north:323,south:257});
 assert.throws(()=>partitionCityRegions({positions:[],indices:[]},[{id:'a',box},{id:'b',box}]));
 assert.throws(()=>partitionCityRegions({positions:[],indices:[]},[{id:'a',box}, {id:'a',box:{...box,minX:5,maxX:6}}]));
 assert.throws(()=>partitionCityRegions({positions:[],indices:[]},[{id:'bad',box:{}}]));
});
