// Optional desktop/touch regression for the visible, sloping bridge approaches.
// Set NODE_PATH, CHROMIUM_PATH and POLYCITY_URL as for walk-browser.cjs.
const {chromium}=require('playwright-core');const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
 for(const mobile of [false,true]){
  const context=await b.newContext({viewport:mobile?{width:390,height:844}:{width:1400,height:900},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/polycity/editor.js?*',async route=>{const response=await route.fetch();let source=await response.text();const needle='async function loadMap(){';assert.ok(source.includes(needle));source=source.replace(needle,"window.__approachTest=(x,h,yaw)=>{Object.assign(walk,{x,y:90,h,yaw,facing:yaw});draw()};\n"+needle);await route.fulfill({response,body:source})});
  await page.goto(process.env.POLYCITY_URL||'http://127.0.0.1:8150/polycity/');await page.waitForFunction(()=>document.querySelector('#loading').hidden||!document.querySelector('#load-retry').hidden,null,{timeout:180000});assert.equal(await page.locator('#load-status').innerText(),'Город загружен');await page.locator('#walk-toggle').click();
  for(const [start,height,yaw,target] of [[-15.2,6.56,-Math.PI/2,-20.2],[25,6.54,Math.PI/2,29.8]]){
   await page.evaluate(([x,h,yaw])=>window.__approachTest(x,h,yaw),[start,height,yaw]);
   let cdp;if(mobile){const rect=await page.locator('[data-pan=forward]').boundingBox();cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}]});}else await page.keyboard.down('w');
   await page.waitForFunction(([target,sign])=>{const m=document.querySelector('#walk-position').textContent.match(/X ([\d.-]+).*H ([\d.-]+)/);return m&&sign*Number(m[1])>=sign*target&&Number(m[2])>8;},[target,Math.sign(target-start)],{timeout:120000});
   if(mobile){await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach()}else await page.keyboard.up('w');
   console.log('PASS bridge approach',mobile?'touch':'desktop',start,'→',await page.locator('#walk-position').innerText());
  }
  assert.deepEqual(errors,[]);await context.close();
 }
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
