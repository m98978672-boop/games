// Optional CC0 traffic pack; separate from saves and the user's custom car.
const DB='polycity-cc0-traffic-pack', STORE='models';
function open(){return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'});};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Хранилище недоступно'));
  req.onblocked=()=>reject(Error('Хранилище занято другой вкладкой'));
});}
async function transaction(mode,action){
  const db=await open();try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let value;
    try{const request=action(store);request.onsuccess=()=>{value=request.result};request.onerror=()=>reject(request.error);}catch(error){reject(error);return;}
    tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error||Error('Ошибка хранилища'));tx.onabort=()=>reject(tx.error||Error('Запись отменена'));
  });}finally{db.close();}
}
export const savePackModel=model=>transaction('readwrite',s=>s.put(model));
export const getPackModels=()=>transaction('readonly',s=>s.getAll());
export const clearPackModels=()=>transaction('readwrite',s=>s.clear());
