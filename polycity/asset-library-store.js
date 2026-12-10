// Separate database for downloadable CC0 GLB/PNG files; does not affect saves or the traffic pack.
const DB='polycity-cc0-asset-library', STORE='files';
function open(){return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'});};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Хранилище недоступно'));req.onblocked=()=>reject(Error('Хранилище занято другой вкладкой'));
});}
async function request(mode,action){const db=await open();try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode);let value;const r=action(tx.objectStore(STORE));r.onsuccess=()=>{value=r.result};r.onerror=()=>reject(r.error);tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error||Error('Операция отменена'));tx.onerror=()=>reject(tx.error||Error('Ошибка хранилища'));
});}finally{db.close();}}
export const getLibraryFiles=()=>request('readonly',s=>s.getAll());
export const saveLibraryFile=file=>request('readwrite',s=>s.put(file));
export const clearLibraryFiles=()=>request('readwrite',s=>s.clear());
