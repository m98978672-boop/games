// These assets really pass through RatCore's photo reconstruction. Individual
// PNG files remain available as sources; identical scene instances share meshes.
export const HEAD_VIEWS=['front','back','side','top'];
export const HEAD_BOUNDS={x:[-.17,.17],y:[0,.39],z:[-.15,.15]};
export const BOLLARD_VIEWS=['front','side','top'];
export const BOLLARD_BOUNDS={x:[-.21,.21],y:[0,.78],z:[-.21,.21]};
function checkedPhoto(build,images,views,bounds,resolution,color){
  if(!Array.isArray(images) || images.length!==views.length)throw new Error(`Нужны ${views.length} ракурса`);
  const r=build.photo({images:images.map((image,i)=>({image,view:views[i]})),bounds,resolution,strictViews:true,projectColors:true,color});
  if(!r.ok)throw new Error(r.error.message);
  const report=build.inspect({mesh:r.data.mesh});
  if(!report.ok)throw new Error(report.error.message);
  const d=report.data.defects;
  if(!report.data.watertight || !d.normalsChecked || ['open','nonManifold','degen','uvZero','uvFlip','normalMismatch','tJunctions'].some(k=>d[k]!==0))throw new Error('Дефекты восстановленной модели');
  return r.data.mesh;
}
export const buildPhotoHead=(build,images)=>checkedPhoto(build,images,HEAD_VIEWS,HEAD_BOUNDS,36,'#bd8a66');
export const buildPhotoBollard=(build,images)=>checkedPhoto(build,images,BOLLARD_VIEWS,BOLLARD_BOUNDS,24,'#43474b');
async function loadViews(prefix,views,fetcher,timeoutMs=10000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    return await Promise.all(views.map(async v=>{
      const response=await fetcher(new URL(`./references/${prefix}-${v}.png`,import.meta.url),{signal:controller.signal});
      if(!response.ok)throw new Error(`Не загружен ракурс ${prefix}/${v}`);
      const bytes=new Uint8Array(await response.arrayBuffer());
      let raw='';for(let i=0;i<bytes.length;i+=0x8000)raw+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
      return btoa(raw);
    }));
  }finally{clearTimeout(timer);}
}
export async function loadPhotoHead(build,fetcher=fetch){return buildPhotoHead(build,await loadViews('person-head',HEAD_VIEWS,fetcher));}
export async function loadPhotoBollard(build,fetcher=fetch){return buildPhotoBollard(build,await loadViews('bollard',BOLLARD_VIEWS,fetcher));}
