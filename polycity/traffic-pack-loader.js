export function validateManifest(manifest){
  if(manifest?.version!==1||!Array.isArray(manifest.models)||!manifest.models.length||manifest.models.length>100)throw Error('Неверный каталог набора.');
  const names=new Set();
  for(const m of manifest.models){
    if(!/^[a-zA-Z0-9]+$/.test(m.id)||names.has(m.id)||m.file!==`model-pack/${m.id}.json`||!Number.isSafeInteger(m.bytes)||m.bytes<1||m.bytes>2_000_000||!/^[a-f0-9]{64}$/.test(m.sha256))throw Error('Неверная запись каталога.');
    names.add(m.id);
  }
  return manifest.models;
}
export async function downloadPack(manifest,{existing=[],save,fetchFile=fetch,signal,onProgress=()=>{},concurrency=3,digest=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b))}={}){
  const models=validateManifest(manifest),old=new Map(existing.map(m=>[m.id,m])),done=new Map(),live=new Map(),errors=[];
  for(const m of models)if(old.get(m.id)?.sha256===m.sha256 && Array.isArray(old.get(m.id)?.ops))done.set(m.id,m.bytes);
  const total=models.reduce((n,m)=>n+m.bytes,0), queue=models.filter(m=>!done.has(m.id));
  const report=(current='')=>onProgress({done:done.size,total:models.length,bytes:[...done.values(),...live.values()].reduce((a,b)=>a+b,0),totalBytes:total,current,errors:errors.slice()});
  report();
  async function worker(){
    while(queue.length && !signal?.aborted){
      const m=queue.shift();live.set(m.id,0);report(m.id);
      try{
        const response=await fetchFile(m.file,{signal,cache:'no-cache'});
        if(!response.ok||!response.body)throw Error(`HTTP ${response.status}`);
        const reader=response.body.getReader(),chunks=[];let size=0;
        for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>m.bytes){await reader.cancel();throw Error('Размер файла не совпадает');}chunks.push(value);live.set(m.id,size);report(m.id);}
        if(size!==m.bytes)throw Error('Файл загружен не полностью');
        const buffer=new Uint8Array(size);let at=0;for(const c of chunks){buffer.set(c,at);at+=c.length;}
        const hash=[...await digest(buffer)].map(x=>x.toString(16).padStart(2,'0')).join('');
        if(hash!==m.sha256)throw Error('Контрольная сумма не совпадает');
        const model=JSON.parse(new TextDecoder().decode(buffer));
        if(model.id!==m.id||!Array.isArray(model.ops)||!model.ops.length)throw Error('Повреждённая модель');
        if(signal?.aborted)throw Error('Загрузка остановлена');
        await save({id:m.id,sha256:m.sha256,ops:model.ops});
        live.delete(m.id);done.set(m.id,m.bytes);
      }catch(error){live.delete(m.id);if(!signal?.aborted)errors.push({id:m.id,message:error.message||'Ошибка'});}
      report(m.id);
    }
  }
  await Promise.all(Array.from({length:Math.max(1,Math.min(4,concurrency))},worker));
  report();return {done:done.size,total:models.length,errors,aborted:!!signal?.aborted};
}
