import test from 'node:test';import assert from 'node:assert/strict';import {createCityNavigation,cityChunkVisible} from '../city-navigation.js';
function flat(h=0){return {positions:[-5,h,-5,5,h,-5,5,h,5,-5,h,5],indices:[0,1,2,0,2,3]};}
test('walking follows GLB X and inverted Z on a floor, never crosses edge',()=>{const nav=createCityNavigation();nav.addChunk(flat());assert.equal(nav.triangleCount,2);assert.deepEqual(nav.step({h:0},2,1),{x:2,y:1,h:0});assert.equal(nav.step({h:0},7,1),null)});
test('vertical wall prevents walking through, other levels stay separate',()=>{const nav=createCityNavigation();nav.addChunk(flat());nav.addChunk(flat(5));nav.addChunk({positions:[0,0,-4,0,2,-4,0,2,4,0,0,4],indices:[0,1,2,0,2,3]});assert.equal(nav.wallAt(0,0,0),true);assert.equal(nav.wallAt(0,0,5),false);assert.equal(nav.step({h:0},.1,1),null);assert.equal(nav.step({h:0},2,1).h,0);assert.equal(nav.step({h:5},2,1).h,5)});
test('low ceiling prevents fitting and step height prevents teleporting to roofs',()=>{const nav=createCityNavigation();nav.addChunk(flat());nav.addChunk(flat(1));assert.equal(nav.step({h:0},2,1),null);assert.equal(nav.step({h:3},2,1),null)});
test('walking in the supplied city starts on a continuous surface', async()=>{const {readFile}=await import('node:fs/promises');const {readCityGeometry}=await import('../city-glb-geometry.js');const nav=createCityNavigation(),model=readCityGeometry(await readFile(new URL('../assets/uploaded-city.glb',import.meta.url)));for(const chunk of model.spatialChunks())nav.addChunk(chunk);assert.equal(nav.triangleCount,902490);const heights=nav.heights(-100,-50).filter(h=>h>4&&h<20);let state={x:-100,y:-50,h:heights.at(-1)};assert.ok(state.h>10&&state.h<11);for(let i=1;i<=20;i++){const next=nav.step(state,-100,-50+i*.2);assert.ok(next,`street step ${i} blocked`);state=next;}assert.ok(Math.abs(state.h-10.7)<2);});

test('culling keeps visible points inside the fog plane at different angles and aspects',()=>{
 const tan=Math.tan(35*Math.PI/180);
 for(const aspect of [.45,1,1.7,3])for(const pitch of [-1,-.5,0,.5,1])for(const yaw of [0,.7,2]){
  const state={x:0,y:0,pitch,yaw};
  for(const depth of [2,10,25,37])for(const px of [-.99,0,.99])for(const py of [-.99,0,.99]){
   const side=px*depth*tan*aspect,vertical=py*depth*tan,forward=depth*Math.cos(pitch)-vertical*Math.sin(pitch);
   const x=forward*Math.sin(yaw)+side*Math.cos(yaw),y=forward*Math.cos(yaw)-side*Math.sin(yaw);
   const bounds={minX:x,maxX:x,minZ:-y,maxZ:-y};
   assert.equal(cityChunkVisible(bounds,state,aspect*1000,1000),true,`culled visible ${aspect}/${pitch}/${yaw}/${depth}/${px}/${py}`);
  }
 }
});
