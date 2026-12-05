import {Zip,ZipPassThrough,strToU8} from './third-party/fflate/fflate.js';
const notice=`CC0 library for PolyCity\n\n939 GLB 3D models (with embedded materials/textures where supplied) by Kenney.\nSource mirror: https://github.com/Hidencod/tge-assets at e5bd31ec8b339b25d66dd5816a21dd517bd1ae87\n96 road PNG textures by Kenney: https://kenney.nl/assets/road-textures\nRoad texture mirror: https://github.com/ETdoFresh/kenney.nl at 45df48c4d45f8716216b1a9e22df0b69cd9f5932\nLicense: CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/\nThese are independent CC0 assets, not original GTA models.\nGLB and PNG files are provided as an asset library: PolyCity does not automatically import them.\n`;
export async function buildLibraryZip(manifest,files,onProgress=()=>{}){
  const byId=new Map(files.map(x=>[x.id,x])),chunks=[];let zipError;
  const zip=new Zip((error,chunk)=>{if(error)zipError=error;else if(chunk)chunks.push(chunk);});
  const add=(name,data)=>{const entry=new ZipPassThrough(name);zip.add(entry);entry.push(data,true);if(zipError)throw zipError;};
  add('README.txt',strToU8(notice));
  for(let i=0;i<manifest.items.length;i++){
    const item=manifest.items[i],record=byId.get(item.id);
    if(!record||record.sha!==item.sha||!(record.data instanceof Blob)||record.data.size!==item.bytes)throw Error(`Нет файла ${item.id}. Заверши загрузку.`);
    const data=new Uint8Array(await record.data.arrayBuffer());
    add(`${item.source==='models'?'models':'textures'}/${item.id}${item.source==='models'?'.glb':''}`,data);
    onProgress(i+1,manifest.items.length);
  }
  zip.end();if(zipError)throw zipError;
  return new Blob(chunks,{type:'application/zip'});
}
