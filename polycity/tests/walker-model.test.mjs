import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {readWalker,bakeWalkerFrame} from '../walker-model.js';import {createEngine} from '../../ratcore/ratcore.js';
test('Kenney animation uses the actual rigid skin, both meshes, UVs and source walk keys',async()=>{
 const bytes=await readFile(new URL('../assets/kenney-walker.glb',import.meta.url)),model=readWalker(bytes);
 const a=bakeWalkerFrame(model,'walk',0),b=bakeWalkerFrame(model,'walk',model.animations.walk.duration/4),idle=bakeWalkerFrame(model,'idle',0);
 assert.equal(a.indices.length/3,771);assert.equal(a.positions.length/3,1355);assert.equal(a.uvs.length,2710);assert.notDeepEqual(a.positions,b.positions);assert.notDeepEqual(b.positions,idle.positions);
 for(const frame of [a,b,idle]){const result=createEngine({}).tools.build.indexed(frame);assert.equal(result.ok,true,JSON.stringify(result.error));assert.equal(result.data.triCount,771);assert.ok(result.data.bounds.maxY>1.6&&result.data.bounds.maxY<2.1);}
 assert.throws(()=>bakeWalkerFrame(model,'missing'));assert.throws(()=>readWalker(bytes.subarray(0,50)));
});
