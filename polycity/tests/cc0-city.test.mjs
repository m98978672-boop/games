import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../../ratcore/ratcore.js';
import {CC0_CITY_MODELS} from '../cc0-city-data.js';
import {buildCityKit,buildCityBuilding,treeRecipe} from '../cc0-city.js';

test('городские модели Kenney строятся и проходят строгую проверку RatCore',()=>{
  assert.equal(Object.keys(CC0_CITY_MODELS).length,13);
  const {build}=createEngine({}).tools;
  const checked=r=>{assert.equal(r.ok,true,JSON.stringify(r.error));return r.data;};
  const kit=buildCityKit(build,checked);
  kit.building=[0,1,2,3].flatMap(i=>[7,16].map(h=>buildCityBuilding(build,checked,i,10.3,13,h)));
  kit.trees=[false,true].map(v=>checked(build.fromRecipe({ops:treeRecipe(1,v),preserveColors:true,stitch:false})));
  for(const [kind,value] of Object.entries(kit))for(const mesh of Array.isArray(value)?value:[value]){
    const result=checked(build.inspect({mesh}));
    assert.ok(result.triCount>0,kind);
    for(const field of ['open','nonManifold','degen','uvZero','uvFlip','normalMismatch','tJunctions'])assert.equal(result.defects[field],0,`${kind}: ${field}`);
  }
});
