// Build the optional pack from Kenney Car Kit 1.4 OBJ + MTL files.
// Usage: node polycity/tools/build-cc0-traffic-pack.mjs <source OBJ directory>
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {objCarRecipe} from '../local-car-import.js';
const source=process.argv[2];if(!source)throw Error('Provide Kenney OBJ directory');
const folder='polycity/model-pack';mkdirSync(folder,{recursive:true});
const names=readdirSync(source).filter(n=>n.endsWith('.obj')&&!n.startsWith('wheel')).map(n=>n.slice(0,-4)).sort();
const models=[];
for(const name of names){
  let mtl=readFileSync(join(source,`${name}.mtl`),'utf8');
  // Match the darker windows used by the existing Kenney cars in PolyCity.
  mtl=mtl.replace(/(newmtl window\s*\nKd )[^\r\n]*/, '$10.2549 0.3373 0.3647');
  const result=objCarRecipe(readFileSync(join(source,`${name}.obj`),'utf8'),mtl,{up:'y',reverse:true});
  const bytes=Buffer.from(JSON.stringify({id:name,ops:result.ops}));
  const hash=createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(folder,`${name}.json`),bytes);
  models.push({id:name,file:`model-pack/${name}.json`,bytes:bytes.length,sha256:hash});
  console.log(name,result.triangles,bytes.length);
}
writeFileSync(join(folder,'manifest.json'),JSON.stringify({version:1,title:'Kenney Car Kit 1.4',author:'Kenney',license:'CC0-1.0',source:'https://kenney.nl/assets/car-kit',models},null,2)+'\n');
