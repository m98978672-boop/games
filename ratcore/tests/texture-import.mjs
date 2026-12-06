import assert from 'node:assert/strict';
import {createEngine} from '../ratcore.js';
import {encodePng} from '../src/assets/mesh-inspect.js';
import {createHeadlessWebGL2Context} from '../src/render/webgl2-renderer.js';
const e=createEngine({packs:['pack:ai-team']}),T=e.tools;
const png=encodePng(2,2,new Uint8Array([255,0,0,0,255,0,0,0,255,255,255,255]));
const texture=T.build.texImport({bytes:png});assert.equal(texture.ok,true,JSON.stringify(texture.error));
const exported=T.bridge.exportTexture({texture:texture.data});assert.equal(exported.ok,true);assert.deepEqual([exported.data.width,exported.data.height],[2,2]);assert.deepEqual(Array.from(exported.data.pixels.slice(0,8)),[255,0,0,255,0,255,0,255]);
assert.equal(T.build.texImport({bytes:new Uint8Array(10)}).ok,false);
const oversized=Uint8Array.from(png);new DataView(oversized.buffer).setUint32(16,2049);assert.equal(T.build.texImport({bytes:oversized}).ok,false);
const mesh=T.build.primitive({shape:'box',w:1,h:1,d:1,color:'#ffffff'}).data;
assert.equal(T.build.placeEntity({id:'paint',mesh,texture:texture.data,x:0,y:0,h:1,allowWater:true}).ok,true);
const gl=createHeadlessWebGL2Context();assert.equal(T.look.setBackend({backend:'webgl2',gl}).ok,true);
const rendered=T.look.renderWebGL2({ids:['paint'],width:100,height:100});assert.equal(rendered.ok,true,JSON.stringify(rendered.error));assert.equal(rendered.data.drawCalls,1);
assert.equal(T.build.placeEntity({id:'raw',mesh,texture:{id:'fake'},x:0,y:0,h:1,allowWater:true}).ok,false);
console.log('PASS bounded image import, sealed textures, UV WebGL draw, raw texture rejected');
// A small advertised PNG may not contain a second oversized IHDR or a deflate bomb.
const ihdr=png.slice(8,33);const duplicate=new Uint8Array(png.length+ihdr.length);duplicate.set(png.slice(0,33));duplicate.set(ihdr,33);duplicate.set(png.slice(33),58);
assert.equal(T.build.texImport({bytes:duplicate}).ok,false);
assert.equal(T.build.texImport({bytes:png.slice(0,32)}).ok,false);
const badRender=T.look.renderWebGL2({ids:['paint'],width:100,height:100,textureByTag:{object:{id:'fake'}}});assert.equal(badRender.ok,false);
const {inflateRaw}=await import('../src/assets/image-decode.js');const {deflateRawSync}=await import('node:zlib');assert.throws(()=>inflateRaw(deflateRawSync(Buffer.alloc(10000)),100));
console.log('PASS duplicate headers, truncation, deflate limit and unsealed overrides');

// Node has no browser bitmap decoder: async API must use the validated fallback.
const fast=await T.build.texImportFast({bytes:png});assert.equal(fast.ok,true,JSON.stringify(fast.error));
assert.deepEqual(Array.from(T.bridge.exportTexture({texture:fast.data}).data.pixels.slice(0,8)),[255,0,0,255,0,255,0,255]);
assert.equal((await T.build.texImportFast({bytes:new Uint8Array(10)})).ok,false);
assert.equal(T.pipe({steps:[{tool:'build.texImportFast',args:{bytes:png}}]}).ok,false);
console.log('PASS async fallback and rejection in synchronous pipe');
