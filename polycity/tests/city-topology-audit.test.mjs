import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {readCityGeometry} from '../city-glb-geometry.js';import {buildIndexedGeometry,meshDefects,meshTopologySummary} from '../../ratcore/src/assets/mesh-builder.js';import {createEngine} from '../../ratcore/ratcore.js';
test('automatic topology summary matches the full audit on the actual city',async()=>{
 const model=readCityGeometry(await readFile(new URL('../assets/uploaded-city.glb',import.meta.url))),tools=createEngine({}).tools;let count=0;
 for(const part of model.spatialChunks()){if(part.indices.length<9000)continue;const geom=buildIndexedGeometry(part),full=meshDefects(geom.buffers),short=meshTopologySummary(geom.buffers);assert.deepEqual(short,{open:full.open,nonManifold:full.nonManifold,degen:full.degen});const result=tools.build.indexed(part);assert.equal(result.ok,true);for(const k of ['open','nonManifold','degen'])assert.equal(result.defects[k],full[k]);if(++count===10)break;}assert.equal(count,10);
});
