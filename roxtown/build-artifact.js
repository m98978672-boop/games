// Builds dist/crosstown-artifact.html: one self-contained page (no server) for publishing as a claude.ai artifact.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const html = rd('index.html');
const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const body = html.match(/<body>([\s\S]*?)<script/)[1].replace(/<div id="engine-badge-host"[^>]*><\/div>/, '');
const source = (f) => f === 'public/voices.js'
  ? zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'public', 'voices.js.gz'))).toString('utf8')
  : rd(f);
const ruVoiceFiles = {
  raceStart: 'ru-01-race-start.mp3', victory: 'ru-02-victory.mp3',
  policeWarning: 'ru-03-police-warning.mp3', killstreak: 'ru-04-killstreak.mp3',
  carjacking: 'ru-05-carjacking.mp3', panic: 'ru-06-panic.mp3',
  taunt: 'ru-07-taunt.mp3', calm: 'ru-08-calm.mp3',
};
const ruVoiceAssets = Object.fromEntries(Object.entries(ruVoiceFiles).map(([key, file]) => [
  key, fs.readFileSync(path.join(__dirname, 'public', file)).toString('base64'),
]));
const inlineVoiceAssets = `<script>window.CC_VOICE_RU_ASSETS=${JSON.stringify(ruVoiceAssets)};</script>`;
const js = ['public/voices.js', 'public/voices-ru.js', 'public/i18n.js', 'shared/shared.js', 'shared/story.js', 'shared/fight.js', 'shared/game.js', 'shared/world-transfer.js', 'public/room.js', 'public/client.js'].map((f) => {
  const src = source(f);
  if (/<\/script/i.test(src)) throw new Error(f + ' contains </script');
  return `<script>\n${src}\n</script>`;
}).join('\n');
const out = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>RoxTown Carnage</title>
<style>
:root { color-scheme: dark; }
${style}
</style>
${body.trim()}
${inlineVoiceAssets}
${js}
`;
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'crosstown-artifact.html'), out);
console.log('wrote dist/crosstown-artifact.html', (out.length / 1024).toFixed(0) + ' KB');
