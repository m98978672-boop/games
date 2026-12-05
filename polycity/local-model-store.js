// Only the user's browser stores this optional single model; no network calls.
const DB='polycity-local-vehicle',STORE='models',KEY='sport';
function open(){return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||Error('Хранилище браузера недоступно.'));
});}
async function request(mode,action){
 const db=await open();try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let result;
  try{const r=action(store);r.onsuccess=()=>{result=r.result};r.onerror=()=>reject(r.error);}catch(e){reject(e);return;}
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error||Error('Ошибка хранения модели.'));tx.onabort=()=>reject(tx.error||Error('Операция хранения отменена.'));
 });}finally{db.close();}
}
export const saveLocalModel=model=>request('readwrite',s=>s.put(model,KEY));
export const loadLocalModel=()=>request('readonly',s=>s.get(KEY));
export const clearLocalModel=()=>request('readwrite',s=>s.delete(KEY));
