#!/usr/bin/env node
// ============================================================================
// AfterDark — генератор демо-роликов (абстрактные заглушки, без 18+ контента).
// ----------------------------------------------------------------------------
// Все клипы каталога — процедурные анимации ffmpeg (градиенты, шум Перлина,
// фракталы, клеточные автоматы). Они нужны только чтобы интерфейс работал
// «из коробки»: замените их своими файлами и записями в catalog.js.
//
// Запуск (нужен ffmpeg с libx264, aac и libwebp):
//   node afterdark/tools/make-demo-media.mjs
//   FFMPEG=/path/to/ffmpeg node afterdark/tools/make-demo-media.mjs
//   node afterdark/tools/make-demo-media.mjs --only neon-drift
//
// Что делает для каждого ролика:
//   media/<id>.mp4          — сам ролик (H.264 + AAC, faststart, ключевой кадр раз в 1 с)
//   media/<id>-720.mp4      — вариант 720p (у роликов с несколькими качествами)
//   media/<id>.webp         — постер 480px
//   media/<id>-sprite.webp  — лента из 12 кадров для превью при наведении и в плеере
//
// Бюджет: весь набор — около 4 МБ. Поэтому 24 кадра/с, а у «шумных» роликов
// (жизнь, клеточные автоматы, ковёр) — 12 кадров/с и крупные клетки.
// ============================================================================
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mediaDir = path.resolve(here, '..', 'media');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;

const HZ = 44100;
// Мягкий «пинг» для проверки громкости: две ноты по очереди, без резких атак.
const ping = (d) => `aevalsrc='0.22*sin(2*PI*220*t)*exp(-1.6*mod(t\\,4))+0.18*sin(2*PI*329.63*t)*exp(-1.6*mod(t+2\\,4))':s=${HZ}:d=${d}`;
// Свип + бас для спектра.
const sweep = (d) => `aevalsrc='0.25*sin(2*PI*(180+520*t/${d})*t)+0.2*sin(2*PI*55*t)':s=${HZ}:d=${d}`;
// Две разные ноты в каналах — чтобы волна рисовалась двумя цветами.
const stereo = (d) => `aevalsrc='0.4*sin(2*PI*110*t)+0.2*sin(2*PI*220*t)|0.4*sin(2*PI*165*t)+0.2*sin(2*PI*330*t)':s=${HZ}:d=${d}`;

// Графы фильтров. {W} и {H} подставляются под выбранное качество.
const CLIPS = [
  {
    id: 'neon-drift',
    duration: 20,
    variants: ['360p', '720p'],
    audio: ping,
    video: 'gradients=s={W}x{H}:r=24:c0=#ff3d6e:c1=#8b5cff:c2=#12121a:c3=#ff8a5c:n=4:speed=0.03:seed=7,vignette=PI/4.5,format=yuv420p',
  },
  {
    id: 'fractal-zoom',
    duration: 15,
    variants: ['360p'],
    crf: 37,
    audio: ping,
    video: 'mandelbrot=s={W}x{H}:r=24:start_scale=2.5:end_scale=0.25:end_pts=360:maxiter=120:inner=mincol,format=yuv420p',
  },
  {
    id: 'perlin-smoke',
    duration: 15,
    variants: ['360p'],
    crf: 32,
    audio: ping,
    video: 'perlin=s={W}x{H}:r=24:octaves=4:persistence=0.6:tscale=0.6:random_mode=seed:seed=11,format=gray,lutrgb=r=\'clip(val*1.7,0,255)\':g=\'clip(val*val/255*0.9,0,255)\':b=\'clip(46+val*0.95,0,255)\',vignette=PI/5,format=yuv420p',
  },
  {
    id: 'spectrum',
    duration: 12,
    variants: ['360p'],
    crf: 32,
    inputs: (d) => [sweep(d), `anoisesrc=c=pink:a=0.35:d=${d}:r=${HZ}:s=3`],
    graph: (w, h, d, fps) => `[0:a][1:a]amix=inputs=2:normalize=0,asplit=2[a][b];[a]showspectrum=s=${w}x${h}:mode=combined:color=magma:scale=cbrt:fscale=log:slide=scroll:drange=70,fps=${fps},format=yuv420p[v]`,
  },
  {
    id: 'life',
    duration: 20,
    variants: ['360p'],
    fps: 12,
    crf: 35,
    audio: ping,
    video: 'life=s=80x45:r=12:rule=B3/S23:mold=14:ratio=0.35:seed=42:life_color=#ff3d6e:death_color=#0c0c12:mold_color=#3a1a4a,scale={W}:{H}:flags=neighbor,format=yuv420p',
  },
  {
    id: 'rule-30',
    duration: 10,
    variants: ['360p'],
    fps: 12,
    crf: 32,
    audio: ping,
    video: 'cellauto=s=160x90:r=12:rule=30:ratio=0.5:seed=5:scroll=1:full=0,scale={W}:{H}:flags=neighbor,lutrgb=r=\'clip(val*1.1,0,255)\':g=\'clip(val*0.42,0,255)\':b=\'clip(30+val*0.75,0,255)\',format=yuv420p',
  },
  {
    id: 'zoneplate',
    duration: 8,
    variants: ['360p'],
    fps: 12,
    crf: 33,
    audio: ping,
    video: 'zoneplate=s={W}x{H}:r=12:kx2=60:ky2=60:kt=20:kt2=4,lutrgb=r=\'clip(val*1.25,0,255)\':g=\'clip(val*0.8,0,255)\':b=\'clip(255-val*0.55,0,255)\',setrange=limited,format=yuv420p',
  },
  {
    id: 'sierpinski',
    duration: 15,
    variants: ['360p'],
    fps: 12,
    crf: 33,
    audio: ping,
    video: 'sierpinski=s=160x90:r=12:type=carpet:seed=3:jump=30,scale={W}:{H}:flags=neighbor,lutrgb=r=\'clip(val*1.1-20,0,255)\':g=\'clip(val*0.35,0,255)\':b=\'clip(30+val*0.8,0,255)\',vignette=PI/5,format=yuv420p',
  },
  {
    id: 'waves-vertical',
    duration: 10,
    variants: ['360p'],
    crf: 34,
    inputs: (d) => [stereo(d)],
    graph: (w, h, d, fps) => `color=c=#0b0b12:s=${w}x${h}:r=${fps}[bg];[0:a]asplit=2[a][b];[a]showwaves=s=${w}x${h}:mode=cline:rate=${fps}:colors=#ff3d6e|#8b5cff:scale=sqrt:draw=full:n=1/8,format=rgba[w];[bg][w]overlay=format=auto,format=yuv420p[v]`,
  },
  {
    id: 'vertical-glow',
    duration: 6,
    variants: ['360p'],
    crf: 32,
    audio: ping,
    video: 'gradients=s={W}x{H}:r=24:c0=#1fd6b5:c1=#8b5cff:c2=#0a0a0d:c3=#ff3d6e:n=4:speed=0.06:seed=21:type=radial,format=yuv420p',
  },
  {
    id: 'long-meditation',
    duration: 360,
    variants: ['180p'],
    crf: 35,
    fps: 12,
    audio: null, // шесть минут тишины: длинный ролик для проверки перемотки и «Продолжить»
    video: 'perlin=s={W}x{H}:r=12:octaves=3:persistence=0.5:tscale=0.22:random_mode=seed:seed=9,format=gray,lutrgb=r=\'clip(20+val*0.9,0,255)\':g=\'clip(val*val/255*1.1,0,255)\':b=\'clip(70+val*1.2,0,255)\',vignette=PI/4,format=yuv420p',
  },
  {
    id: 'mandala',
    duration: 30,
    variants: ['360p'],
    crf: 32,
    audio: ping,
    video: 'gradients=s={W}x{H}:r=24:c0=#ff8a5c:c1=#8b5cff:c2=#0a0a0d:c3=#ff3d6e:n=4:speed=0.02:seed=99:type=spiral,format=yuv420p',
  },
];

const SIZES = {
  '180p': [320, 180], '240p': [426, 240], '360p': [640, 360], '480p': [854, 480],
  '720p': [1280, 720], '1080p': [1920, 1080], '1440p': [2560, 1440], '2160p': [3840, 2160],
};
const VERTICAL = new Set(['waves-vertical', 'vertical-glow']);
const SPRITE_FRAMES = 12;

function run(args) {
  const res = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (res.error) throw new Error(`не удалось запустить ${FFMPEG}: ${res.error.message}`);
  if (res.status !== 0) throw new Error(`ffmpeg завершился с кодом ${res.status}`);
}

function sizeOf(file) {
  return existsSync(file) ? (statSync(file).size / 1024).toFixed(0) + ' КБ' : '—';
}

mkdirSync(mediaDir, { recursive: true });
let total = 0;
for (const clip of CLIPS) {
  if (only && clip.id !== only) continue;
  const vertical = VERTICAL.has(clip.id);
  const d = clip.duration;
  const fps = clip.fps || 24;
  for (const variant of clip.variants) {
    const [w, h] = SIZES[variant];
    const [vw, vh] = vertical ? [h, w] : [w, h];
    const suffix = clip.variants.length > 1 ? '-' + variant.replace('p', '') : '';
    const out = path.join(mediaDir, `${clip.id}${suffix}.mp4`);
    const crf = typeof clip.crf === 'object' ? clip.crf[variant] : (clip.crf || (variant === '720p' ? 33 : 31));
    const hasAudio = Boolean(clip.audio || clip.inputs);
    const encode = [
      '-t', String(d),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p',
      '-profile:v', 'main', '-g', String(fps), '-keyint_min', String(fps), '-sc_threshold', '0',
      '-movflags', '+faststart',
      ...(hasAudio ? ['-c:a', 'aac', '-b:a', '24k', '-ac', '2', '-ar', String(HZ)] : ['-an']),
      out,
    ];
    if (clip.graph) {
      // Источники звука + визуализатор: граф собирается в filter_complex.
      const inputs = clip.inputs(d);
      run([...inputs.flatMap((src) => ['-f', 'lavfi', '-i', src]), '-filter_complex', clip.graph(vw, vh, d, fps), '-map', '[v]', '-map', '[b]', ...encode]);
    } else if (clip.audio) {
      // Вся цепочка фильтров — это готовый граф из одного источника:
      // ffmpeg принимает его как вход lavfi, отдельно -vf не нужен.
      const graph = clip.video.replaceAll('{W}', vw).replaceAll('{H}', vh);
      run(['-f', 'lavfi', '-i', graph, '-f', 'lavfi', '-i', clip.audio(d), '-map', '0:v', '-map', '1:a', ...encode]);
    } else {
      const graph = clip.video.replaceAll('{W}', vw).replaceAll('{H}', vh);
      run(['-f', 'lavfi', '-i', graph, '-map', '0:v', ...encode]);
    }
    total += statSync(out).size;
    console.log(`  ✓ ${path.basename(out)}  ${sizeOf(out)}`);
  }

  // Постер и лента кадров — из варианта наименьшего размера (он есть всегда).
  const base = path.join(mediaDir, `${clip.id}${clip.variants.length > 1 ? '-' + clip.variants[0].replace('p', '') : ''}.mp4`);
  const poster = path.join(mediaDir, `${clip.id}.webp`);
  const sprite = path.join(mediaDir, `${clip.id}-sprite.webp`);
  const posterScale = vertical ? 'scale=270:480:flags=lanczos' : 'scale=480:270:flags=lanczos';
  run(['-ss', String(Math.max(0, +(d * 0.35).toFixed(2))), '-i', base, '-frames:v', '1', '-vf', posterScale, '-c:v', 'libwebp', '-quality', '80', poster]);
  const spriteScale = vertical ? 'scale=90:160:flags=lanczos' : 'scale=160:90:flags=lanczos';
  run(['-i', base, '-vf', `fps=${SPRITE_FRAMES}/${d},${spriteScale},tile=${SPRITE_FRAMES}x1`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '72', sprite]);
  total += statSync(poster).size + statSync(sprite).size;
  console.log(`  ✓ ${clip.id}: постер ${sizeOf(poster)}, лента ${sizeOf(sprite)}`);
}
console.log(`\nГотово: ${(total / 1024 / 1024).toFixed(2)} МБ в ${path.relative(process.cwd(), mediaDir)}`);
