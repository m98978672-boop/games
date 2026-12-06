// Optional Chromium regression comparing the same scene with and without
// spatial culling. No production test hooks are exposed to application users.
const {chromium}=require('playwright-core');const assert=require('node:assert/strict');
(async()=>{if(!process.env.CHROMIUM_PATH)throw Error('Set CHROMIUM_PATH');const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
 for(const mobile of [false,true]){
  const page=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1400,height:900},isMobile:mobile,hasTouch:mobile});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/polycity/editor.js?*',async route=>{const response=await route.fetch();let source=await response.text();const needle='const visibleMap=walk.active?mapChunks.filter(({bounds})=>cityChunkVisible(bounds,view,width,height)).map(c=>c.id):mapIds;';assert.ok(source.includes(needle));source=source.replace(needle,"const visibleMap=walk.active&&!window.__allCity?mapChunks.filter(({bounds})=>cityChunkVisible(bounds,view,width,height)).map(c=>c.id):mapIds;");source=source.replace('async function loadMap(){',"window.__testCamera=(yaw,pitch,all)=>{walk.yaw=yaw;walk.pitch=pitch;window.__allCity=all;draw()};\nasync function loadMap(){");await route.fulfill({response,body:source})});
  await page.goto(process.env.POLYCITY_URL||'http://127.0.0.1:8150/polycity/');await page.waitForFunction(()=>document.querySelector('#loading').hidden||!document.querySelector('#load-retry').hidden,null,{timeout:180000});assert.equal(await page.locator('#load-status').innerText(),'Город загружен');await page.locator('#walk-toggle').click();
  async function changedPixels(a,b){return page.evaluate(async ([a,b])=>{
   async function read(base64){const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),img=await createImageBitmap(new Blob([bytes],{type:'image/png'})),c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d');g.drawImage(img,0,0);img.close();return g.getImageData(0,0,c.width,c.height).data;}
   const x=await read(a),y=await read(b);let different=0;for(let i=0;i<x.length;i+=4)if(Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]))>4)different++;return {different,total:x.length/4};
  },[a.toString('base64'),b.toString('base64')]);}
  for(const [yaw,pitch] of [[0,0],[1.3,.4],[-1,-.5]]){
   await page.evaluate(([yaw,pitch])=>window.__testCamera(yaw,pitch,false),[yaw,pitch]);const culled=await page.screenshot();
   await page.evaluate(([yaw,pitch])=>window.__testCamera(yaw,pitch,true),[yaw,pitch]);const all=await page.screenshot();
   const diff=await changedPixels(culled,all);assert.ok(diff.different<=Math.max(5,diff.total*.00001),`culling changed visible pixels: ${mobile?'mobile':'desktop'} ${yaw}/${pitch}: ${JSON.stringify(diff)}`);
  }
  assert.deepEqual(errors,[]);console.log('PASS culling image comparison',mobile?'touch-sized':'desktop');await page.close();
 }
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
