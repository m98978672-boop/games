// Build a smaller CC0 Kenney character retaining original rigid skin weights,
// skeleton, UVs and walk/idle clips. The downloaded original is never changed.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [inputPath,outputPath]=process.argv.slice(2);if(!inputPath||!outputPath)throw Error('Usage: node prepare-walking-character.mjs original.glb output.glb');
const b=await readFile(inputPath),hash=createHash('sha256').update(b).digest('hex');
if(hash!=='c1cba637e1d946822df07385fabf9d1bc55255ce19e0e8f7124d767e03987126')throw Error('Unexpected character source');
const len=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+len));const bin=b.subarray(28+len);const animations=j.animations.filter(a=>['walk','idle'].includes(a.name));
const ids=new Set();for(const m of j.meshes){const p=m.primitives[0];for(const name of ['POSITION','TEXCOORD_0','JOINTS_0','WEIGHTS_0'])ids.add(p.attributes[name]);ids.add(p.indices)}for(const s of j.skins)ids.add(s.inverseBindMatrices);for(const a of animations)for(const s of a.samplers){ids.add(s.input);ids.add(s.output)}
const oldAccessors=j.accessors,oldViews=j.bufferViews;const remap=new Map(),views=[],accessors=[],pieces=[];let offset=0;
for(const id of [...ids].sort((a,b)=>a-b)){
 const a=oldAccessors[id],v=oldViews[a.bufferView],data=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),view={...v,byteOffset:offset};pieces.push(data);offset+=data.length;const pad=(4-offset%4)%4;if(pad){pieces.push(Buffer.alloc(pad));offset+=pad;}const vId=views.length;views.push(view);remap.set(id,accessors.length);accessors.push({...a,bufferView:vId});
}
for(const mesh of j.meshes){const p=mesh.primitives[0];p.attributes=Object.fromEntries(['POSITION','TEXCOORD_0','JOINTS_0','WEIGHTS_0'].map(k=>[k,remap.get(p.attributes[k])]));p.indices=remap.get(p.indices);}
for(const s of j.skins)s.inverseBindMatrices=remap.get(s.inverseBindMatrices);
for(const a of animations)for(const s of a.samplers){s.input=remap.get(s.input);s.output=remap.get(s.output)}
j.accessors=accessors;j.bufferViews=views;j.animations=animations;j.buffers=[{byteLength:offset}];
const raw=Buffer.from(JSON.stringify(j)),json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),out=Buffer.alloc(28+json.length+offset);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(json.length,12);out.writeUInt32LE(0x4e4f534a,16);json.copy(out,20);out.writeUInt32LE(offset,20+json.length);out.writeUInt32LE(0x004e4942,24+json.length);Buffer.concat(pieces).copy(out,28+json.length);await writeFile(outputPath,out);console.log(outputPath,out.length,createHash('sha256').update(out).digest('hex'));
