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
const js = ['public/voices.js', 'shared/shared.js', 'shared/fight.js', 'shared/game.js', 'public/room.js', 'public/client.js'].map((f) => {
  const src = source(f);
  if (/<\/script/i.test(src)) throw new Error(f + ' contains </script');
  return `<script>\n${src}\n</script>`;
}).join('\n');
const out = `<meta charset="utf-8">
<title>RoxTown Carnage</title>
<style>
:root { color-scheme: dark; }
${style}
</style>
${body.trim()}
${js}
`;
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'crosstown-artifact.html'), out);
console.log('wrote dist/crosstown-artifact.html', (out.length / 1024).toFixed(0) + ' KB');
