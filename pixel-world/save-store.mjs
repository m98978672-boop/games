// IndexedDB has a substantially larger quota than localStorage. Keep the old
// localStorage format as a migration path and fallback, never deleting it until
// the new transaction has committed successfully.
export function createSaveStore(indexedDB, localStorage, key) {
  const marker = key + '-backend', dbName = 'pixel-world-saves', storeName = 'worlds';
  const localGet = name => { try { return localStorage?.getItem(name) ?? null; } catch (_) { return null; } };
  function openDatabase() {
    if (!indexedDB) return Promise.reject(new Error('IndexedDB unavailable'));
    return new Promise((resolve,reject) => {
      const request=indexedDB.open(dbName,1);
      request.onupgradeneeded=()=>{ if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName); };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error || new Error('Cannot open save database'));
      request.onblocked=()=>reject(new Error('Save database is blocked'));
    });
  }
  async function databaseGet() {
    const db=await openDatabase();
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(storeName,'readonly'), request=tx.objectStore(storeName).get(key);
        request.onsuccess=()=>resolve(typeof request.result === 'string' ? request.result : null);
        request.onerror=()=>reject(request.error || new Error('Cannot read save'));
        tx.onabort=()=>reject(tx.error || new Error('Read transaction aborted'));
      });
    } finally { db.close(); }
  }
  async function databasePut(value) {
    const db=await openDatabase();
    try {
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(storeName,'readwrite');
        tx.objectStore(storeName).put(value,key);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error || new Error('Cannot write save'));
        tx.onabort=()=>reject(tx.error || new Error('Write transaction aborted'));
      });
    } finally { db.close(); }
  }
  return {
    async read() {
      if (localGet(marker)==='local') { const value=localGet(key); if (value !== null) return value; }
      try { const value=await databaseGet(); if (value !== null) return value; }
      catch (error) {
        if (localGet(marker)==='indexeddb' && localGet(key)===null) throw error;
      }
      const legacy=localGet(key);
      if (legacy === null && localGet(marker)==='indexeddb') throw new Error('Saved world is missing from IndexedDB');
      return legacy;
    },
    async write(value) {
      try {
        await databasePut(value);
        try { localStorage?.removeItem(key); } catch (_) { /* The database commit already succeeded. */ }
        try { localStorage?.setItem(marker,'indexeddb'); } catch (_) { /* No marker is needed without a readable legacy save. */ }
        return 'indexeddb';
      } catch (dbError) {
        if (!localStorage) throw dbError;
        const previous=localGet(marker);
        try { localStorage.setItem(marker,'local'); localStorage.setItem(key,value); return 'local'; }
        catch (error) {
          try { if (previous === null) localStorage.removeItem(marker); else localStorage.setItem(marker,previous); } catch (_) {}
          throw error;
        }
      }
    },
  };
}
