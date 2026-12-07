import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../../ratcore/ratcore.js';
import {workshopFacadeRecipe,workshopFacadeLowRecipe,workshopInteriorRecipe} from '../workshop-facade.js';
import {clipBoxJoints} from '../joints.js';

test('оригинальный фасад мастерской строится инструментами RatCore и не закрывает вход',()=>{
  const ops=workshopFacadeRecipe();
  assert.ok(ops.length>=30);
  const low=workshopFacadeLowRecipe();
  assert.equal(low.length,6);
  assert.ok(low.length<ops.length);
  const interior=workshopInteriorRecipe();
  assert.ok(interior.length>20);
  assert.ok(interior.every(op=>op.offset[1]>=1.35));
  // Front panels leave the existing central pedestrian doorway unobstructed.
  for(const op of ops.filter(op=>op.offset[2]>7)) {
    const [x]=op.offset,half=op.args.w/2;
    assert.ok(x-half>=2 || x+half<=-2);
  }
  const build=createEngine({}).tools.build;
  for(const [id,recipe] of [['near',ops],['far',low],['inside',interior]]){
    const built=build.fromRecipe({modelId:`workshop-${id}-test`,ops:clipBoxJoints(recipe),preserveColors:true,stitch:false});
    assert.equal(built.ok,true,JSON.stringify(built.error));
    const inspection=build.inspect({mesh:built.data});
    assert.equal(inspection.ok,true,JSON.stringify(inspection.error));
    assert.ok(inspection.data.triCount>0);
    for(const key of ['open','nonManifold','degen','uvZero','uvFlip','normalMismatch'])
      assert.equal(inspection.data.defects[key],0,`${id}: ${key}`);
  }
});
