// Optional browser smoke: install playwright-core, serve repo root, set
// CHROMIUM_PATH and POLYCITY_URL (default http://127.0.0.1:8143/polycity/).
// On Linux Chromium may require additional system libraries.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
  const executablePath=process.env.CHROMIUM_PATH;if(!executablePath)throw Error('Set CHROMIUM_PATH to a Chromium executable');
  const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],headless:true});
  try{for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1400,height:900},isMobile:mobile,hasTouch:mobile});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.POLYCITY_URL||'http://127.0.0.1:8143/polycity/');
    await page.waitForFunction(()=>document.querySelector('#loading').hidden||!document.querySelector('#load-retry').hidden,null,{timeout:180000});
    assert.equal(await page.locator('#load-status').innerText(),'Город загружен');
    await page.locator('#walk-toggle').click();
    assert.match(await page.locator('#view-mode').innerText(),/ПРОГУЛКА/);
    const before=await page.locator('#walk-position').innerText();
    if(mobile){
      const rect=await page.locator('[data-pan=forward]').boundingBox();const cdp=await page.context().newCDPSession(page);
      const touchPoints=[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}];
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});await page.waitForTimeout(2800);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
    }else{await page.keyboard.down('w');await page.waitForTimeout(2800);await page.keyboard.up('w');}
    const after=await page.locator('#walk-position').innerText();assert.notEqual(before,after,'walking must change position');
    await page.locator('#walk-exit').click();assert.match(await page.locator('#view-mode').innerText(),/РЕДАКТОР/);
    assert.deepEqual(errors,[]);console.log('PASS walking',mobile?'touch emulation':'desktop',before,'→',after);await page.close();
  }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
