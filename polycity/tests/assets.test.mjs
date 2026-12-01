import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createEngine } from '../../ratcore/ratcore.js';
import { COUNT, VARIANTS, sides, assetName, modelRecipe, texturePixels } from '../assets.js';
import { clipBoxJoints } from '../joints.js';

test('1024 модели различаются геометрией; все семейства собираются в RatCore', () => {
  const unique=new Set();
  assert.ok(COUNT>1000);
  for(let id=0;id<COUNT;id++){
    const ops=clipBoxJoints(modelRecipe(id));
    unique.add(JSON.stringify(ops.map(({args:{color,...shape},offset})=>[shape,offset])));
    assert.ok(ops.every(op=>op.offset.every(Number.isFinite)));
    const result=createEngine({}).tools.build.fromRecipe({ops,preserveColors:true,stitch:false});
    assert.ok(result.ok,`${assetName(id)}: ${JSON.stringify(result.error)}`);
  }
  assert.equal(unique.size,COUNT);
});
test('каждая текстура имеет четыре варианта и шесть уникальных сторон', () => {
  const unique=new Set();
  for(let id=0;id<COUNT;id++) for(let v=0;v<VARIANTS;v++) for(let s=0;s<sides.length;s++){
    const data=texturePixels(id,v,s,16);
    unique.add(createHash('sha256').update(data).digest('hex'));
    assert.equal(data.length,16*16*4);
  }
  assert.equal(unique.size,COUNT*4*6);
  assert.deepEqual(texturePixels(987,3,5),texturePixels(987,3,5));
  assert.throws(()=>texturePixels(0,4,0),RangeError);
});
