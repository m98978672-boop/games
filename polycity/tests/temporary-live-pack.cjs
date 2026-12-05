const {chromium:pw}=require(process.env.PLAYWRIGHT_CORE),assert=require('node:assert/strict');
(async()=>{const browser=await pw.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--enable-webgl','--enable-unsafe-swiftshader','--use-angle=swiftshader'],headless:true});
try{for(const mobile of [false,true]){
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1100,height:760},isMobile:mobile,hasTouch:mobile}), errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/polycity/main.js?*',async route=>{let res=await route.fetch(),s=(await res.text()).replace('const packTrafficActive=new Set();','const packTrafficActive=new Set(); window.__packTrafficActive=packTrafficActive;').replace('  city = createCity(T, GamesEngine.rng(7742).next,{photoHead,photoBollard});','  city = createCity(T, GamesEngine.rng(7742).next,{photoHead,photoBollard}); window.__city=city;');await route.fulfill({response:res,body:s});});
 await page.goto('https://m98978672-boop.github.io/games/polycity/model-download.html?live=1');await page.waitForFunction(()=>!document.querySelector('#download').disabled,{timeout:30000});
 await page.evaluate(()=>{window.__progress=[];new MutationObserver(()=>window.__progress.push(document.querySelector('#percent').textContent)).observe(document.querySelector('#percent'),{childList:true,subtree:true})});
 await page.getByRole('button',{name:'Загрузить модели'}).click();await page.waitForFunction(()=>document.querySelector('#percent').textContent==='100%',null,{timeout:120000});
 assert.match(await page.locator('#count').textContent(),/20 \/ 20/);assert.ok((await page.evaluate(()=>window.__progress)).length>1);
 await page.reload(); await page.waitForFunction(()=>document.querySelector('#percent').textContent==='100%',null,{timeout:30000});
 await page.getByRole('link',{name:'Открыть игру'}).click();await page.waitForFunction(()=>document.querySelector('#start') && !document.querySelector('#start').disabled,null,{timeout:180000});await page.waitForFunction(()=>window.__packTrafficActive?.size===56,null,{timeout:180000});
 assert.equal(await page.evaluate(()=>document.querySelector('#start').disabled),false);await page.locator('#start').click();
 assert.equal(await page.evaluate(()=>window.__city.actors.filter(x=>x.id.startsWith('car-pack-')).length),56);
 assert.deepEqual(errors,[]);console.log(mobile?'mobile':'desktop','20 real downloads, progress, reload, 56 traffic replacements and game start');await page.close();
}}finally{await browser.close()}})().catch(e=>{console.error(e);console.log('::error::'+String(e.message).replaceAll('%','%25').replaceAll('\n','%0A').slice(0,1000));process.exitCode=1});
