import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {downloadPack,validateManifest} from '../traffic-pack-loader.js';
import {createEngine} from '../../ratcore/ratcore.js';
const root=new URL('../',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('model-pack/manifest.json',root),'utf8'));
const digest=async bytes=>createHash('sha256').update(bytes).digest();
const load=async file=>new Response(await readFile(new URL(file,root)));
test('весь набор CC0 имеет проверяемые файлы и строится через RatCore',async()=>{
  assert.equal(validateManifest(manifest).length,20);assert.equal(manifest.license,'CC0-1.0');
  const engine=createEngine({});
  for(const item of manifest.models){
    const b=await readFile(new URL(item.file,root));assert.equal(b.length,item.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),item.sha256);
    const model=JSON.parse(b);assert.equal(model.id,item.id);
    const mesh=engine.tools.build.fromRecipe({modelId:`pack-${model.id}`,ops:model.ops,preserveColors:true,stitch:false});
    assert.ok(mesh.ok,`${item.id}: ${JSON.stringify(mesh.error)}`);
  }
});
test('загрузка сохраняет модели, показывает прогресс и продолжает с пропуском готовых',async()=>{
  const small={...manifest,models:manifest.models.slice(0,3)},saved=[],updates=[];
  let calls=0;
  const result=await downloadPack(small,{save:async x=>saved.push(x),fetchFile:async path=>{calls++;return load(path)},digest,onProgress:x=>updates.push(x)});
  assert.equal(result.done,3);assert.equal(calls,3);assert.equal(saved.length,3);
  assert.ok(updates.some(x=>x.bytes>0&&x.done<3));assert.equal(updates.at(-1).bytes,updates.at(-1).totalBytes);
  const again=await downloadPack(small,{existing:saved,save:async()=>{throw Error('must skip')},fetchFile:()=>{throw Error('must skip')},digest});assert.equal(again.done,3);
});
test('ошибки не выдаются за успех и не портят уже сохранённые модели',async()=>{
  const small={...manifest,models:manifest.models.slice(0,2)},saved=[];
  const result=await downloadPack(small,{save:async x=>saved.push(x),fetchFile:async path=>path.includes('ambulance')?new Response('broken'):load(path),digest});
  assert.equal(result.done,1);assert.equal(result.errors.length,1);assert.equal(saved.length,1);
  const resumed=await downloadPack(small,{existing:saved,save:async x=>saved.push(x),fetchFile:load,digest});assert.equal(resumed.done,2);
  assert.throws(()=>validateManifest({...small,models:[{...small.models[0],file:'../unsafe'}]}));
});
