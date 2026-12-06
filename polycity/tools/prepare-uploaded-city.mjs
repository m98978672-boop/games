// Prepare only streams currently used by the runtime; the original GLB is never modified.
// Run: node polycity/tools/prepare-uploaded-city.mjs <original.glb> polycity/assets/uploaded-city.glb
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [source,dest]=process.argv.slice(2);if(!source||!dest)throw Error('Expected source and destination');
const input=await readFile(source),sha=createHash('sha256').update(input).digest('hex');
if(sha!=='cebb90953615e3891696dc5eec8ec26df6563583a0fbb040e91f3a477ac7fb79')throw Error('Unexpected source GLB');
const len=input.readUInt32LE(12),json=JSON.parse(input.subarray(20,20+len));const binStart=20+len+8,bin=input.subarray(binStart);const pick=[0,1,2,4];let offset=0;const pieces=[];
json.bufferViews=pick.map(i=>{const view=json.bufferViews[i],bytes=bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength);const start=offset;pieces.push(bytes);offset+=bytes.length;const padding=(4-offset%4)%4;if(padding){pieces.push(Buffer.alloc(padding));offset+=padding;}return {...view,byteOffset:start};});
json.accessors=[json.accessors[0],json.accessors[1],{...json.accessors[3],bufferView:0}];json.meshes[0].primitives[0].attributes={POSITION:0,TEXCOORD_0:1};json.meshes[0].primitives[0].indices=2;
json.images=[{...json.images[0],bufferView:3}];json.textures=[json.textures[0]];json.materials=[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:1},doubleSided:true}];json.buffers[0].byteLength=offset;
const raw=Buffer.from(JSON.stringify(json)),jp=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,0x20)]),out=Buffer.alloc(12+8+jp.length+8+offset);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(jp.length,12);out.writeUInt32LE(0x4e4f534a,16);jp.copy(out,20);out.writeUInt32LE(offset,20+jp.length);out.writeUInt32LE(0x004e4942,24+jp.length);Buffer.concat(pieces).copy(out,28+jp.length);await writeFile(dest,out);console.log(dest,out.length,createHash('sha256').update(out).digest('hex'));
