// Приёмник файлов для агента: страница с drag&drop + сохранение в <repo>/inbox/.
// Запуск: node tools/inbox/server.mjs [port]
// Зависимостей нет. Слушает 0.0.0.0, чтобы работать за прокси-превью.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.argv[2] || process.env.PORT || 4599);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const INBOX = path.join(ROOT, 'inbox');
const MAX_BYTES = Number(process.env.INBOX_MAX_BYTES || 1024 * 1024 * 1024); // 1 ГБ

await fsp.mkdir(INBOX, { recursive: true });

const page = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Inbox — скинуть файл агенту</title>
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
       background:radial-gradient(1200px 700px at 15% -10%,#1d2a4a,#0b0f17 60%);color:#e8eefc;
       display:flex;align-items:flex-start;justify-content:center;padding:28px 16px}
  main{width:100%;max-width:760px}
  h1{font-size:clamp(22px,4vw,30px);margin:0 0 6px}
  p.sub{margin:0 0 20px;color:#93a3c4}
  #drop{border:2px dashed #33456b;border-radius:18px;padding:38px 20px;text-align:center;cursor:pointer;
        background:#101728;transition:.18s;display:block}
  #drop:hover,#drop.over{border-color:#5b8cff;background:#142040;transform:translateY(-1px)}
  #drop b{display:block;font-size:18px;margin-bottom:6px}
  #drop span{color:#8fa1c5;font-size:14px}
  .hint{margin-top:14px;color:#7f8fb3;font-size:13px;text-align:center}
  ul{list-style:none;padding:0;margin:22px 0 0;display:grid;gap:8px}
  li{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 14px;
     background:#111a2c;border:1px solid #22314f;border-radius:12px;font-size:14px}
  li .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  li .s{color:#8fa1c5;font-variant-numeric:tabular-nums;flex:none}
  .ok{color:#5ce08d}.err{color:#ff7b72}
  progress{width:100%;height:8px;margin-top:16px;accent-color:#5b8cff;display:none}
  #status{margin-top:12px;font-size:14px;min-height:20px}
</style></head><body><main>
<h1>Скинь файл сюда</h1>
<p class="sub">Zip, изображения, что угодно — файл сразу попадёт в папку <code>inbox/</code> репозитория, и я смогу его распаковать.</p>
<label id="drop">
  <b>Перетащи файл или нажми, чтобы выбрать</b>
  <span>можно несколько · одиночный файл до 1 ГБ</span>
  <input id="file" type="file" multiple hidden>
</label>
<progress id="bar" max="100" value="0"></progress>
<div id="status"></div>
<ul id="list"></ul>
<p class="hint">Данные остаются в песочнице проекта. Страница перестанет работать, когда сессия закроется.</p>
</main>
<script>
const drop=document.getElementById('drop'),input=document.getElementById('file'),
      bar=document.getElementById('bar'),statusEl=document.getElementById('status'),list=document.getElementById('list');
const fmt=n=>n<1024?n+' Б':n<1048576?(n/1024).toFixed(1)+' КБ':n<1073741824?(n/1048576).toFixed(1)+' МБ':(n/1073741824).toFixed(2)+' ГБ';
async function refresh(){
  const r=await fetch('files').then(r=>r.json()).catch(()=>null);
  if(!r)return;
  list.innerHTML=r.files.map(f=>'<li><span class="n">'+f.name.replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]))+
    '</span><span class="s">'+fmt(f.size)+'</span></li>').join('');
  if(!r.files.length)list.innerHTML='<li><span class="n" style="color:#7f8fb3">пока пусто</span></li>';
}
function send(file){
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('POST','upload?name='+encodeURIComponent(file.name));
    xhr.upload.onprogress=e=>{if(e.lengthComputable){bar.style.display='block';bar.value=e.loaded/e.total*100;}};
    xhr.onload=()=>xhr.status<300?resolve(JSON.parse(xhr.responseText)):reject(new Error(xhr.status+' '+xhr.responseText));
    xhr.onerror=()=>reject(new Error('сеть'));
    xhr.send(file);
  });
}
async function handle(files){
  if(!files||!files.length)return;
  statusEl.className='';statusEl.textContent='Отправляю…';bar.style.display='block';bar.value=0;
  try{
    for(const f of files){
      const r=await send(f);
      statusEl.className='ok';
      statusEl.textContent='Готово: '+r.name+' ('+fmt(r.size)+') — файл в inbox/.';
    }
  }catch(e){statusEl.className='err';statusEl.textContent='Не вышло: '+e.message;}
  bar.value=0;bar.style.display='none';input.value='';refresh();
}
input.onchange=()=>handle(input.files);
drop.onclick=e=>{e.preventDefault();input.click();};
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('over');});
drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');handle(e.dataTransfer.files);});
refresh();
</script></body></html>`;

const safeName = (raw) => {
  const base = path.basename(String(raw || 'file.bin')).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return base && base !== '.' && base !== '..' ? base.slice(0, 180) : `file-${Date.now()}.bin`;
};

async function uniquePath(name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let candidate = path.join(INBOX, name);
  let i = 1;
  while (fs.existsSync(candidate)) candidate = path.join(INBOX, `${stem}-${i++}${ext}`);
  return candidate;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  };

  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return res.writeHead(200, { ...cors, 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  }

  if (req.method === 'GET' && url.pathname === '/files') {
    const entries = await fsp.readdir(INBOX, { withFileTypes: true });
    const files = [];
    for (const e of entries) {
      if (!e.isFile()) continue;
      const st = await fsp.stat(path.join(INBOX, e.name));
      files.push({ name: e.name, size: st.size, mtime: st.mtimeMs });
    }
    files.sort((a, b) => b.mtime - a.mtime);
    return res.writeHead(200, { ...cors, 'Content-Type': 'application/json' })
      .end(JSON.stringify({ files }));
  }

  if (req.method === 'POST' && (url.pathname === '/upload' || url.pathname === '/')) {
    const name = safeName(url.searchParams.get('name'));
    const target = await uniquePath(name);
    const tmp = `${target}.part`;
    let written = 0;
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > MAX_BYTES) {
      req.resume();
      return res.writeHead(413, { ...cors, 'Content-Type': 'application/json' })
        .end(JSON.stringify({ error: 'слишком большой файл' }));
    }
    const out = fs.createWriteStream(tmp);
    let aborted = false;
    req.on('data', (chunk) => {
      written += chunk.length;
      if (written > MAX_BYTES && !aborted) {
        aborted = true;
        req.destroy();
        out.destroy();
        fsp.rm(tmp, { force: true });
        if (!res.headersSent) res.writeHead(413, { ...cors, 'Content-Type': 'application/json' })
          .end(JSON.stringify({ error: 'слишком большой файл' }));
      }
    });
    req.pipe(out);
    out.on('error', () => {
      if (!res.headersSent) res.writeHead(500, { ...cors, 'Content-Type': 'application/json' }).end('{"error":"io"}');
    });
    out.on('finish', async () => {
      if (aborted) return;
      try {
        await fsp.rename(tmp, target);
        console.log(`[inbox] + ${path.basename(target)} (${written} B)`);
        res.writeHead(201, { ...cors, 'Content-Type': 'application/json' })
          .end(JSON.stringify({ ok: true, name: path.basename(target), size: written }));
      } catch (e) {
        res.writeHead(500, { ...cors, 'Content-Type': 'application/json' })
          .end(JSON.stringify({ error: String(e) }));
      }
    });
    return;
  }

  res.writeHead(404, { ...cors, 'Content-Type': 'text/plain; charset=utf-8' }).end('not found');
});

server.headersTimeout = 0;
server.requestTimeout = 0;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`inbox ready → http://0.0.0.0:${PORT}  (папка ${INBOX})`);
});
