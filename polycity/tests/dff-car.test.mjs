import {test} from 'node:test';import assert from 'node:assert/strict';
import {dffCarToObj} from '../dff-car.js';import {objCarRecipe} from '../local-car-import.js';import {createEngine} from '../../ratcore/ratcore.js';
const version=0x1803ffff;
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n>>>0);return b};
const f32=n=>{const b=Buffer.alloc(4);b.writeFloatLE(n);return b};
const u16=n=>{const b=Buffer.alloc(2);b.writeUInt16LE(n);return b};
const chunk=(id,...parts)=>{const body=Buffer.concat(parts);return Buffer.concat([u32(id),u32(body.length),u32(version),body])};
const ext=(...parts)=>chunk(3,...parts),structure=(...p)=>chunk(1,...p);
function example(){
 const verts=[[-1,-2,0],[1,-2,0],[1,2,0],[-1,2,0],[-1,-2,1],[1,-2,1],[1,2,1],[-1,2,1]];
 const tris=[[0,1,2],[0,2,3],[4,7,6],[4,6,5],[0,4,5],[0,5,1],[1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]];
 const frame=Buffer.concat([...[1,0,0,0,1,0,0,0,1,2,3,4].map(f32),u32(0xffffffff),u32(3)]);
 const frameList=chunk(14,structure(u32(1),frame),ext(chunk(0x0253f2fe,Buffer.from('body\0'))));
 const triangles=Buffer.concat(tris.map(([a,b,c])=>Buffer.concat([u16(b),u16(a),u16(0),u16(c)])));
 const geomStruct=structure(u32(2),u32(tris.length),u32(verts.length),u32(1),triangles,...[0,0,0,4].map(f32),u32(1),u32(0),...verts.flat().map(f32));
 const mat=chunk(7,structure(u32(0),Buffer.from([255,0,0,255]),u32(0),u32(0),f32(1),f32(1),f32(1)),ext());
 const matList=chunk(8,structure(u32(1),u32(0xffffffff)),mat);
 const geom=chunk(15,geomStruct,matList,ext());
 const geometryList=chunk(26,structure(u32(1)),geom);
 const atomic=chunk(20,structure(u32(0),u32(0),u32(5),u32(0)),ext());
 return chunk(16,structure(u32(1),u32(0),u32(0)),frameList,geometryList,atomic,ext());
}
const arraybuffer=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
test('DFF преобразуется в корректный рецепт RatCore без текстур',()=>{
 const input=example(),decoded=dffCarToObj(arraybuffer(input));assert.equal(decoded.triangles,12);assert.match(decoded.obj,/v 1 1 4/);assert.match(decoded.mtl,/Kd 1 0 0/);
 const recipe=objCarRecipe(decoded.obj,decoded.mtl,{up:'z'});assert.equal(recipe.triangles,12);assert.equal(recipe.ops[0].args.color,'#ff0000');
 const mesh=createEngine({}).tools.build.fromRecipe({modelId:'dff-test',ops:recipe.ops,preserveColors:true,stitch:false});assert.ok(mesh.ok,JSON.stringify(mesh.error));
});
test('ошибочные и обрезанные DFF отклоняются',()=>{
 assert.throws(()=>dffCarToObj(new ArrayBuffer(0)));assert.throws(()=>dffCarToObj(arraybuffer(example().subarray(0,120))));
 const input=example();input.writeUInt32LE(0xffffffff,4);assert.throws(()=>dffCarToObj(arraybuffer(input)));
});
