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
    // Instrument render calls without adding production debug globals.
    await page.route('**/polycity/editor.js?*',async route=>{
      const response=await route.fetch(),source=await response.text();
      const needle='  checked(T.look.renderWebGL2({ids,';
      assert.ok(source.includes(needle));
      await route.fulfill({response,body:source.replace(needle,"  window.__renders.push({water:ids.includes('city-water'),building:ids.includes('city-detail-building'),bridge:ids.includes('city-detail-bridge'),actor:ids.find(id=>id.startsWith('walker-'))||null});\n"+needle)});
    });
    await page.addInitScript(()=>{window.__renders=[]});
    await page.goto(process.env.POLYCITY_URL||'http://127.0.0.1:8143/polycity/');
    await page.waitForFunction(()=>document.querySelector('#loading').hidden||!document.querySelector('#load-retry').hidden,null,{timeout:180000});
    assert.equal(await page.locator('#load-status').innerText(),'Город загружен');
    assert.equal(await page.evaluate(()=>window.__renders.at(-1).water),true);
    assert.equal(await page.evaluate(()=>window.__renders.at(-1).building&&window.__renders.at(-1).bridge),true);
    await page.locator('#detail-building').click();const buildingView=await page.screenshot();
    await page.locator('#detail-bridge').click();const bridgeView=await page.screenshot();
    assert.notDeepEqual(buildingView,bridgeView,'detail buttons should move the camera');
    await page.locator('#walk-toggle').click();
    assert.match(await page.locator('#view-mode').innerText(),/ПРОГУЛКА/);
    assert.equal(await page.evaluate(()=>window.__renders.at(-1).actor),'walker-0');
    const before=await page.locator('#walk-position').innerText();
    if(mobile){
      const rect=await page.locator('[data-pan=forward]').boundingBox();const cdp=await page.context().newCDPSession(page);
      const touchPoints=[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}];
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});await page.waitForTimeout(2800);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
    }else{await page.keyboard.down('w');await page.waitForTimeout(2800);await page.keyboard.up('w');}
    const after=await page.locator('#walk-position').innerText();assert.notEqual(before,after,'walking must change position');
    const actorFrames=await page.evaluate(()=>window.__renders.map(r=>r.actor).filter(id=>id&&id!=='walker-0'));
    assert.ok(new Set(actorFrames).size>1,'moving must render multiple animation frames');
    assert.equal(await page.evaluate(()=>window.__renders.at(-1).actor),'walker-0','release returns to idle');
    await page.locator('#walk-exit').click();assert.match(await page.locator('#view-mode').innerText(),/РЕДАКТОР/);
    await page.locator('#map-toggle').click();assert.equal(await page.evaluate(()=>window.__renders.at(-1).water||window.__renders.at(-1).building||window.__renders.at(-1).bridge),false,'water and details hide with map');
    await page.locator('#detail-building').click();assert.equal(await page.evaluate(()=>window.__renders.at(-1).building),true,'detail button shows map again');
    assert.deepEqual(errors,[]);console.log('PASS walking',mobile?'touch emulation':'desktop',before,'→',after);await page.close();
  }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
