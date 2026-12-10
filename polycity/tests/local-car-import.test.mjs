import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../../ratcore/ratcore.js';
import {objCarRecipe,parseMtl,MODEL_LIMITS} from '../local-car-import.js';

const cube=`v -1 0 -2
v 1 0 -2
v 1 0 2
v -1 0 2
v -1 1 -2
v 1 1 -2
v 1 1 2
v -1 1 2
usemtl paint
f 1 2 3 4
f 5 8 7 6
usemtl tire
f -8 -4 -3 -7
f 2 6 7 3
f 1 5 6 2
f 4 3 7 8
`;
const mtl='newmtl paint\nKd 0.8 0.1 0.2\nnewmtl tire\nKd 0.1 0.1 0.1\n';
test('OBJ и MTL превращаются в цветной RatCore-рецепт с безопасным масштабом',()=>{
 const result=objCarRecipe(cube,mtl),T=createEngine({}).tools;
 assert.equal(result.triangles,12);assert.equal(result.ops.length,2);
 assert.equal(result.ops[0].args.color,'#cc1a33');assert.equal(result.ops[1].args.color,'#1a1a1a');
 for(const {args:{positions}} of result.ops)for(let i=0;i<positions.length;i+=3){assert.ok(Math.abs(positions[i])<=.86+1e-9);assert.ok(positions[i+1]>=0&&positions[i+1]<=1.7);assert.ok(Math.abs(positions[i+2])<=1.675+1e-9);}
 const mesh=T.build.fromRecipe({modelId:'test-import',ops:result.ops,preserveColors:true,stitch:false});assert.ok(mesh.ok,JSON.stringify(mesh.error));
 assert.equal(T.build.inspect({mesh:mesh.data}).data.triCount,12);
 const reversed=objCarRecipe(cube,mtl,{reverse:true});assert.equal(reversed.ops[0].args.positions[0],-result.ops[0].args.positions[0]);
 assert.equal(parseMtl('newmtl hi\nKd 2 -1 0.5').hi,'#ff0080');
});
test('валидирует индексы, объём и пустые/повреждённые файлы',()=>{
 for(const input of ['', 'v 0 0 nan\nf 1 2 3', 'v 0 0 0\nf 0 1 2', 'v 0 0 0\nf 1 2 3', 'v 0 0 0\nv 1 0 0\nv 2 0 0\nf 1 2 3'])assert.throws(()=>objCarRecipe(input));
 assert.throws(()=>objCarRecipe('x'.repeat(MODEL_LIMITS.bytes+1)),/большой/);
 assert.throws(()=>objCarRecipe(cube,'',{up:'w'}),/оси/);
 assert.equal(objCarRecipe(cube,'').ops[0].args.color,'#a5a6a0');
});
test('ориентация авто и ось Z корректируются без изменения габаритов',()=>{
 const sideways=cube.replaceAll(/v ([^ ]+) ([^ ]+) ([^\n]+)/g,(_,x,y,z)=>`v ${z} ${y} ${x}`);
 assert.equal(objCarRecipe(sideways,mtl).sideways,true);
 const zup=cube.replaceAll(/v ([^ ]+) ([^ ]+) ([^\n]+)/g,(_,x,y,z)=>`v ${x} ${z} ${y}`);
 const result=objCarRecipe(zup,mtl,{up:'z'});assert.equal(result.triangles,12);assert.equal(result.sideways,false);
});
