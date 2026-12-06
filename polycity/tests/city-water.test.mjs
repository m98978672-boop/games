import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {readCityGeometry} from '../city-glb-geometry.js';import {CITY_WATER_TOP,CITY_WATER_DEPTH,CITY_WATER_SIZE} from '../city-water.js';
test('visual sea stays below every original vertex and covers city bounds',async()=>{
 const model=readCityGeometry(await readFile(new URL('../assets/uploaded-city.glb',import.meta.url)));let min=Infinity,maxExtent=0;
 for(const c of model.chunks()){for(let i=0;i<c.positions.length;i+=3){min=Math.min(min,c.positions[i+1]);maxExtent=Math.max(maxExtent,Math.abs(c.positions[i]),Math.abs(c.positions[i+2]));}}
 assert.equal(min,0);assert.ok(CITY_WATER_TOP<min);assert.ok(CITY_WATER_DEPTH>0);assert.ok(CITY_WATER_SIZE/2>maxExtent);
});
