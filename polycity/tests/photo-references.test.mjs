import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../../ratcore/ratcore.js';
import {STREET_MODELS} from '../street-models.js';
import {PHOTO_REFERENCES,PHOTO_VIEWS,geometryIssues} from '../photo-references.js';
const checked=r=>{assert.ok(r.ok,JSON.stringify(r.error));return r.data;};
for(const item of PHOTO_REFERENCES){
  test(`исходные PNG и диагностика объёма: ${item.name}`,async()=>{
    const images=await Promise.all((item.views||PHOTO_VIEWS).map(async view=>{
      const image=await readFile(new URL(`../references/${item.id}-${view}.png`,import.meta.url));
      assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      return {view,image:image.toString('base64')};
    }));
    const {build,bridge}=createEngine({packs:['pack:ai-team']}).tools,recipe=item.bounds?item:STREET_MODELS[item.streetIndex];
    const result=checked(build.photo({images,bounds:recipe.bounds,resolution:36,strictViews:true,projectColors:true,color:recipe.color}));
    const report=checked(build.inspect({mesh:result.mesh}));
    assert.ok(report.triCount>500);assert.deepEqual(geometryIssues(report),[]);
    const p=checked(bridge.exportMesh({mesh:result.mesh})).payload;
    assert.equal(p.index.length,report.triCount*3);
    assert.equal(p.positions.length,report.vertexCount*3);
    assert.equal(p.normals.length,p.positions.length);
    assert.equal(p.colors.length,report.vertexCount*4);
    assert.equal(p.uvs.length,report.vertexCount*2);
    assert.ok(Array.from(p.positions).every(Number.isFinite));
    assert.ok(Array.from(p.normals).every(Number.isFinite));
    assert.ok(Array.from(p.index).every(i=>Number.isInteger(i)&&i>=0&&i<report.vertexCount));
  });
}
test('экспорт блокируется при ошибках, отсутствии проверки и нерассчитанных нормалях',()=>{
 const clean={watertight:true,defects:{open:0,nonManifold:0,degen:0,uvZero:0,uvFlip:0,normalMismatch:0,tJunctions:0,normalsChecked:true}};
 assert.deepEqual(geometryIssues(clean),[]);
 for(const key of ['open','nonManifold','degen','uvZero','uvFlip','normalMismatch','tJunctions'])assert.deepEqual(geometryIssues({...clean,defects:{...clean.defects,[key]:1}}),[key]);
 assert.ok(geometryIssues({...clean,defects:{...clean.defects,normalsChecked:false}}).includes('normalMismatch'));
 assert.ok(geometryIssues({watertight:false}).length);
 assert.ok(geometryIssues({watertight:true}).length);
});

test('три исходных изображения материалов существуют и являются PNG',async()=>{
  const {TEXTURE_REFERENCES}=await import('../photo-references.js');
  assert.equal(TEXTURE_REFERENCES.length,3);
  for(const item of TEXTURE_REFERENCES){
    const data=await readFile(new URL(`../references/texture-${item.id}.png`,import.meta.url));
    assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  }
});
