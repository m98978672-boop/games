import {downloadPack,validateManifest} from './traffic-pack-loader.js';
import {getPackModels,savePackModel,clearPackModels} from './traffic-pack-store.js';
const el=id=>document.getElementById(id),download=el('download'),stop=el('stop'),play=el('play'),clear=el('clear');
let manifest,existing=[],controller=null;
const mb=n=>(n/1024/1024).toFixed(1).replace('.',',');
function update(p){
  const complete=p.done===p.total&&!p.errors.length;
  const percent=complete?100:Math.min(99,Math.floor(100*p.bytes/p.totalBytes));
  el('percent').textContent=`${percent}%`;el('progress').value=percent;
  el('count').textContent=`${p.done} / ${p.total} моделей`;
  play.hidden=p.done===0;
  if(complete)el('status').textContent='Готово! Модели сохранены. Открой игру — машины начнут появляться в потоке.';
  else if(controller)el('status').textContent=`Загружено ${mb(p.bytes)} из ${mb(p.totalBytes)} МБ. ${p.current?`Сейчас: ${p.current}.`:''} Не закрывай эту страницу.`;
  else el('status').textContent=p.done?`Сохранено ${p.done} из ${p.total}. Нажми «Продолжить», чтобы загрузить остальное.`:'Нажми «Загрузить модели». Игра не нужна для загрузки.';
}
async function refresh(){
  existing=await getPackModels();
  const entries=validateManifest(manifest),valid=entries.filter(m=>existing.some(x=>x.id===m.id&&x.sha256===m.sha256&&Array.isArray(x.ops)));
  update({done:valid.length,total:entries.length,bytes:valid.reduce((n,m)=>n+m.bytes,0),totalBytes:entries.reduce((n,m)=>n+m.bytes,0),errors:[]});
  download.textContent=valid.length===entries.length?'Загружено':valid.length?'Продолжить загрузку':'Загрузить модели';
  download.disabled=valid.length===entries.length;clear.disabled=existing.length===0;
}
download.onclick=async()=>{
  controller=new AbortController();download.disabled=true;clear.disabled=true;stop.hidden=false;
  try{
    const result=await downloadPack(manifest,{existing,save:savePackModel,signal:controller.signal,onProgress:update});
    controller=null;stop.hidden=true;await refresh();
    if(result.aborted)el('status').textContent='Загрузка остановлена. Уже сохранённые модели останутся; можно продолжить.';
    else if(result.errors.length){const e=result.errors[0];el('status').textContent=`Не загружено: ${result.errors.length}. ${e.id}: ${e.message}. Проверь интернет и нажми «Продолжить загрузку».`;}
  }catch(error){controller=null;stop.hidden=true;el('status').textContent=`Ошибка: ${error.message}. Проверь место в браузере и попробуй снова.`;download.disabled=false;clear.disabled=false;}
};
stop.onclick=()=>{controller?.abort();stop.disabled=true;setTimeout(()=>{stop.disabled=false;},500);};
clear.onclick=async()=>{if(!confirm('Удалить этот набор из браузера? Игровые сохранения не изменятся.'))return;try{await clearPackModels();await refresh();}catch(e){el('status').textContent=`Не удалось удалить набор: ${e.message}`;}};
(async()=>{try{
  const response=await fetch('model-pack/manifest.json',{cache:'no-cache'});if(!response.ok)throw Error(`Каталог: HTTP ${response.status}`);
  manifest=await response.json();validateManifest(manifest);if(!globalThis.crypto?.subtle)throw Error('Браузер не поддерживает проверку файлов');
  await refresh();
}catch(error){el('count').textContent='Недоступно';el('status').textContent=`Не удалось подготовить загрузку: ${error.message}. Открой страницу в обычном браузере и проверь доступ к хранилищу.`;}})();
