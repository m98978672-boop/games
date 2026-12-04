import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createEngine } from '../../ratcore/ratcore.js';
import { COUNT, MODEL_COUNT, BASE_MODEL_COUNT, BASE_MATERIAL_COUNT, VARIANTS, sides, assetName, modelRecipe, materialRecipe } from '../assets.js';
import { clipBoxJoints } from '../joints.js';

test('1792 моделей различаются геометрией; все семейства собираются в RatCore', () => {
  const unique=new Set();
  assert.equal(BASE_MODEL_COUNT,1792);
  assert.equal(MODEL_COUNT,17920);
  for(let id=0;id<BASE_MODEL_COUNT;id++){
    const ops=clipBoxJoints(modelRecipe(id));
    assert.ok(ops.some(op=>op.tool==='build.lathe'||op.args.shape==='bevelBox'),assetName(id));
    unique.add(JSON.stringify(ops.map(({args:{color,...shape},offset})=>[shape,offset])));
    assert.ok(ops.every(op=>op.offset.every(Number.isFinite)));
    const result=createEngine({}).tools.build.fromRecipe({ops,preserveColors:true,stitch:false});
    assert.ok(result.ok,`${assetName(id)}: ${JSON.stringify(result.error)}`);
  }
  assert.equal(unique.size,BASE_MODEL_COUNT);
});
test('каждая текстура имеет четыре варианта и шесть уникальных сторон', () => {
  const unique=new Set();
  const build=()=>createEngine({packs:['pack:ai-team']}).tools;
  let tools;
  function texturePixels(id,v,s,size) {
    const texture=tools.build.texGenerate(materialRecipe(id,v,s,size));
    assert.ok(texture.ok,JSON.stringify(texture.error));
    const result=tools.bridge.exportTexture({texture:texture.data});
    assert.ok(result.ok);
    return result.data.pixels;
  }
  for(let id=0;id<BASE_MATERIAL_COUNT;id++) for(let v=0;v<VARIANTS;v++) for(let s=0;s<sides.length;s++){
    if(v===0&&s===0&&id%16===0) tools=build();
    const data=texturePixels(id,v,s,16);
    unique.add(createHash('sha256').update(data).digest('hex'));
    assert.equal(data.length,16*16*4);
  }
  assert.equal(unique.size,BASE_MATERIAL_COUNT*4*6);
  assert.deepEqual(texturePixels(987,3,5),texturePixels(987,3,5));
  assert.throws(()=>texturePixels(0,4,0),RangeError);
});

test('кабины проходят приёмку RatCore, RatTex выдаёт разные стороны и варианты', async()=>{
  const { buildCabin,ratTexSide }=await import('../ratcore-assets.js');
  const tools=createEngine({packs:['pack:ai-team']}).tools;
  const checked=r=>{assert.ok(r.ok,JSON.stringify(r.error));return r.data;};
  for(let profile=0;profile<3;profile++){
    const mesh=buildCabin(tools.build,profile,checked);
    const report=checked(tools.build.inspect({mesh}));
    assert.equal(report.watertight,true);
    assert.equal(report.triCount,12);
  }
  for (const id of [0,1023]) {
    const hashes=new Set();
    for(let variant=0;variant<4;variant++) for(let side=0;side<6;side++) {
      const texture=ratTexSide(tools,id,variant,side,checked);
      assert.equal(texture.width,64);assert.equal(texture.height,64);
      hashes.add(createHash('sha256').update(texture.pixels).digest('hex'));
    }
    assert.equal(hashes.size,24);
  }
});

test('вазоны, гидранты и болларды имеют многорядный профиль и минимум 240 треугольников в корпусе',()=>{
  const {build}=createEngine({}).tools;
  for(const family of [8,18,19]) for(const profile of [0,7]) {
    const op=modelRecipe(family*64+profile*8).find(o=>o.tool==='build.lathe');
    assert.ok(op.args.profile.length>=8);
    const mesh=build.fromRecipe({ops:[op],stitch:false});
    assert.ok(mesh.ok,JSON.stringify(mesh.error));
    const report=build.inspect({mesh:mesh.data});
    assert.ok(report.ok && report.data.triCount>=240 && report.data.watertight);
  }
});

test('реконструкция игрового таксофона запекает цвета входных ракурсов',async()=>{
  const {STREET_MODELS,buildStreetModel}=await import('../street-models.js');
  const T=createEngine({packs:['pack:ai-team']}).tools;
  const checked=r=>{assert.ok(r.ok,JSON.stringify(r.error));return r.data;};
  const mesh=buildStreetModel(T.build,STREET_MODELS[0],checked);
  const {colors}=checked(T.bridge.exportMesh({mesh})).payload;
  const palette=new Set();
  for(let i=0;i<colors.length;i+=4)palette.add(`${colors[i]},${colors[i+1]},${colors[i+2]}`);
  assert.ok(palette.size>=3,'должны попасть цвета ракурсов, а не только цвет по умолчанию');
});


test('десять масштабных серий и десять серий материалов доступны через RatCore',()=>{
  assert.equal(COUNT,10240);assert.equal(MODEL_COUNT,17920);
  const {build,bridge}=createEngine({packs:['pack:ai-team']}).tools;
  for(let family=0;family<28;family++){
    const signatures=new Set();
    for(let series=0;series<10;series++){
      const id=series*BASE_MODEL_COUNT+family*64,ops=clipBoxJoints(modelRecipe(id));
      signatures.add(JSON.stringify(ops));
      const mesh=build.fromRecipe({ops,preserveColors:true,stitch:false});
      assert.ok(mesh.ok,`${assetName(id)}: ${JSON.stringify(mesh.error)}`);
    }
    assert.equal(signatures.size,10);
  }
  const hashes=new Set();
  for(let family=0;family<16;family++)for(let series=0;series<10;series++){
    const id=series*BASE_MATERIAL_COUNT+family*64;
    const texture=build.texGenerate(materialRecipe(id,0,0,16));assert.ok(texture.ok,JSON.stringify(texture.error));
    const pixels=bridge.exportTexture({texture:texture.data});assert.ok(pixels.ok);
    hashes.add(createHash('sha256').update(pixels.data.pixels).digest('hex'));
  }
  assert.equal(hashes.size,160);
});


test('велостойка имеет отдельные П-образные дуги, а не один забор',()=>{
  const ops=modelRecipe(6*64),uprights=ops.filter(o=>o.args.h===.58),rails=ops.filter(o=>o.args.h===.07 && o.args.d>.5);
  assert.equal(uprights.length,6);assert.equal(rails.length,3);
  assert.equal(new Set(uprights.map(o=>o.offset[0])).size,3);
});

test('новый гидрант собирается из трёх исходных изображений в замкнутый меш',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {STREET_MODELS,buildStreetModel}=await import('../street-models.js');
  const images=await Promise.all(['front','side','top'].map(async view=>(await readFile(new URL(`../references/hydrant-${view}.png`,import.meta.url))).toString('base64')));
  const {build,bridge}=createEngine({packs:['pack:ai-team']}).tools;
  const checked=r=>{assert.ok(r.ok,JSON.stringify(r.error));return r.data;};
  const mesh=buildStreetModel(build,{...STREET_MODELS[2],images},checked);
  const inspection=checked(build.inspect({mesh}));
  assert.ok(inspection.watertight);assert.ok(inspection.triCount>500);
  const exported=checked(bridge.exportMesh({mesh}));
  assert.ok(exported.bounds.maxY>exported.bounds.minY);
});
