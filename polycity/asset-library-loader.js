const ROOTS={models:'https://raw.githubusercontent.com/Hidencod/tge-assets/e5bd31ec8b339b25d66dd5816a21dd517bd1ae87/',textures:'https://raw.githubusercontent.com/ETdoFresh/kenney.nl/45df48c4d45f8716216b1a9e22df0b69cd9f5932/'};
export function validateLibrary(manifest){
  if(manifest?.version!==1||manifest.license!=='CC0-1.0'||!Array.isArray(manifest.items)||!manifest.items.length||manifest.items.length>2000)throw Error('Неверный каталог библиотеки');
  const ids=new Set();
  for(const m of manifest.items){
    const pattern=m.source==='models'?/^packs\/[a-z0-9-]+\/[a-z0-9-]+\.glb$/:m.source==='textures'?/^kenney_roadtextures_2\/PNG\/Default\/roadTexture_\d+\.png$/:null;
    if(!pattern||!pattern.test(m.path)||!/^[a-zA-Z0-9._/-]+$/.test(m.id)||m.id.includes('..')||ids.has(m.id)||!Number.isSafeInteger(m.bytes)||m.bytes<1||m.bytes>2_000_000||!/^[0-9a-f]{40}$/.test(m.sha))throw Error('Неверный файл в каталоге');
    ids.add(m.id);
  }
  return manifest.items;
}
export async function gitBlobHash(bytes,digest=async b=>crypto.subtle.digest('SHA-1',b)){
  const header=new TextEncoder().encode(`blob ${bytes.length}\0`),input=new Uint8Array(header.length+bytes.length);
  input.set(header);input.set(bytes,header.length);
  return [...new Uint8Array(await digest(input))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export async function downloadLibrary(manifest,{existing=[],save,fetchFile=fetch,signal,onProgress=()=>{},concurrency=4,digest}={}){
  const items=validateLibrary(manifest),old=new Map(existing.map(e=>[e.id,e])),done=new Map(),active=new Map(),errors=[];
  for(const m of items){const e=old.get(m.id);if(e?.sha===m.sha && e.data instanceof Blob && e.data.size===m.bytes)done.set(m.id,m.bytes);}
  const queue=items.filter(x=>!done.has(x.id)),totalBytes=items.reduce((n,x)=>n+x.bytes,0);
  const report=(current='')=>onProgress({done:done.size,total:items.length,bytes:[...done.values(),...active.values()].reduce((a,b)=>a+b,0),totalBytes,current,errors:errors.slice()});
  report();
  async function worker(){while(queue.length&&!signal?.aborted){
    const item=queue.shift();let success=false,lastError;
    for(let attempt=0;attempt<3&&!success&&!signal?.aborted;attempt++){
      if(attempt)await new Promise(resolve=>setTimeout(resolve,300*2**(attempt-1)));
      if(signal?.aborted)break;
      const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,30000);
      signal?.addEventListener('abort',abort,{once:true});active.set(item.id,0);report(item.id);
      try{
        const response=await fetchFile(ROOTS[item.source]+item.path,{signal:controller.signal,credentials:'omit'});
        if(!response.ok||!response.body)throw Error(`HTTP ${response.status}`);
        const reader=response.body.getReader(),chunks=[];let size=0;
        for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>item.bytes){await reader.cancel();throw Error('Неверный размер');}chunks.push(value);active.set(item.id,size);report(item.id);}
        if(size!==item.bytes)throw Error('Файл загружен не полностью');
        const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
        if(await gitBlobHash(bytes,digest)!==item.sha)throw Error('Контрольная сумма не совпадает');
        if(signal?.aborted)throw Error('Остановлено');
        await save({id:item.id,sha:item.sha,data:new Blob([bytes],{type:item.source==='models'?'model/gltf-binary':'image/png'})});
        success=true;done.set(item.id,item.bytes);
      }catch(error){lastError=error;}
      finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);active.delete(item.id);report(item.id);}
    }
    if(!success&&!signal?.aborted){errors.push({id:item.id,message:lastError?.message||'Ошибка'});report(item.id);}
  }}
  await Promise.all(Array.from({length:Math.max(1,Math.min(6,concurrency))},worker));report();
  return {done:done.size,total:items.length,errors,aborted:!!signal?.aborted};
}
