// Optional: NODE_PATH=/path/to/node_modules CHROMIUM_PATH=/path/to/chromium
// RATCORE_TEST_URL=http://127.0.0.1:8150/ node ratcore/tests/texture-import-browser.cjs
const {chromium}=require('playwright-core');const assert=require('node:assert/strict');
(async()=>{if(!process.env.CHROMIUM_PATH)throw Error('Set CHROMIUM_PATH');const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
 const page=await browser.newPage();await page.route('**/__ratcore_test__',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'}));await page.goto((process.env.RATCORE_TEST_URL||'http://127.0.0.1:8150/')+'__ratcore_test__');await page.addScriptTag({url:'/ratcore/ratcore.bundle.js'});
 const result=await page.evaluate(async()=>{
  const t=RatCore.createEngine({packs:['pack:ai-team']}).tools,c=document.createElement('canvas');c.width=2;c.height=2;const ctx=c.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(0,0,1,2);ctx.fillStyle='#00ff00';ctx.fillRect(1,0,1,2);const png=new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer());
  const pending=t.build.texImportFast({bytes:png});png.fill(0);const fast=await pending;
  const pixels=fast.ok?Array.from(t.bridge.exportTexture({texture:fast.data}).data.pixels.slice(0,8)):null;
  const invalid=await t.build.texImportFast({bytes:new Uint8Array(10)});
  const good=new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer());const big=good.slice();new DataView(big.buffer).setUint32(16,2049);
  const over=await t.build.texImportFast({bytes:big}),dry=await t.build.texImportFast({bytes:good},{dryRun:true});
  return {nativeAvailable:typeof createImageBitmap==='function',fast,pixels,invalid,over,dry};
 });assert.equal(result.nativeAvailable,true);assert.equal(result.fast.ok,true,JSON.stringify(result.fast));assert.equal(result.fast.data.tool,'build.texImportFast');assert.deepEqual(result.pixels,[255,0,0,255,0,255,0,255]);assert.equal(result.invalid.ok,false);assert.equal(result.over.ok,false);assert.equal(result.dry.ok,true);assert.equal(result.dry.data.dryRun,true);console.log('PASS native image decode, sealed pixels, cloned input, bounds and dry run');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
