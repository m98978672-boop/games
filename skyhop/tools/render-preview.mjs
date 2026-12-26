import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium as playwright } from 'playwright-core';
import chromium, { inflate } from '@sparticuz/chromium';
import { root, createScene } from './world.mjs';

const { data, visuals } = createScene();
const bundle = await build({ entryPoints: [path.join(root, 'tools', 'preview-scene.mjs')], bundle: true, write: false, format: 'iife', platform: 'browser', minify: true, target: 'es2020' });
const js = bundle.outputFiles[0].text;
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}body{font-family:Arial,"DejaVu Sans",sans-serif;color:#f4f9ff;background:radial-gradient(ellipse at 72% 20%,#42689b 0%,#263e6a 36%,#142442 75%,#101c36 100%)}
#scene{position:absolute;inset:0;width:100%;height:100%;display:block}.vignette{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 55% 48%,transparent 42%,rgba(9,17,34,.22) 100%)}
.brand{position:absolute;left:42px;top:34px;display:flex;gap:15px;align-items:center}.mark{width:13px;height:63px;background:#70ffe0;border-radius:8px;box-shadow:0 0 24px #70ffe080}.title{font-size:34px;font-weight:800;letter-spacing:2px;line-height:1}.sub{margin-top:9px;font-size:13px;letter-spacing:3px;color:#b9d4ee;font-weight:700}.badge{position:absolute;right:42px;top:42px;border:1px solid #7ba5ce66;background:#14233fbd;border-radius:16px;padding:12px 18px;font-size:12px;font-weight:700;letter-spacing:1px;color:#d8f2ff}.badge b{color:#70ffe0}
.bottom{position:absolute;left:42px;right:42px;bottom:30px;display:flex;justify-content:space-between;gap:20px;align-items:flex-end}.features{display:flex;gap:10px;flex-wrap:wrap}.chip{border:1px solid #7ba5ce66;background:#14233fcf;border-radius:13px;padding:10px 13px;font-size:11px;letter-spacing:.6px;font-weight:700;color:#eaf7ff}.chip b{color:#70ffe0}.note{font-size:10px;letter-spacing:2px;color:#b1c8e8;font-weight:700;text-align:right}
</style></head><body><canvas id="scene"></canvas><div class="vignette"></div><div class="brand"><div class="mark"></div><div><div class="title">НЕБОПРЫГ</div><div class="sub">САДЫ ВЕТРА • 8+</div></div></div><div class="badge"><b>ROBLOX</b> • 6 ОСТРОВОВ • 43 ЗВЕЗДЫ</div><div class="bottom"><div class="features"><div class="chip"><b>×2</b> ДВОЙНОЙ ПРЫЖОК</div><div class="chip"><b>Q</b> РЫВОК</div><div class="chip"><b>4</b> ДВИЖУЩИЕСЯ ПЛАТФОРМЫ</div></div><div class="note">ВИЗУАЛИЗАЦИЯ МИРА<br>SKYHOP / 1.0</div></div><script>window.SKYHOP_SCENE=${JSON.stringify({ data, visuals }).replaceAll('<', '\\u003c')};</script><script>${js}</script></body></html>`;

if (process.platform === 'linux') {
  const bin = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'node_modules', '@sparticuz', 'chromium', 'bin');
  const lib = '/tmp/al2023/lib';
  if (!fs.existsSync(lib)) await inflate(path.join(bin, 'al2023.tar.br'));
  process.env.LD_LIBRARY_PATH = [lib, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
}
const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ executablePath, args: chromium.args, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error(error));
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__skyhopRendered === true, { timeout: 30000 });
  await page.screenshot({ path: path.join(root, 'preview.png'), type: 'png' });
  console.log(`preview.png: 1280×800, ${visuals.length} visible parts from the same world geometry.`);
} finally {
  await browser.close();
}
