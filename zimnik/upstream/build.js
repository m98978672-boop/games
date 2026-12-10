// Bundles everything into one offline HTML file: dist/index.html
const fs = require('fs'), path = require('path');
const root = __dirname, src = path.join(root, 'src');
let html = fs.readFileSync(path.join(src, 'template.html'), 'utf8');
const font = (family, subset, weight) => fs.readFileSync(path.join(root, `node_modules/@fontsource/${family}/files`, `${family}-${subset}-${weight}-normal.woff2`)).toString('base64');
const planck = fs.readFileSync(path.join(root, 'node_modules/planck/dist/planck.min.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*$/m, '');
const files = fs.readdirSync(src).filter(f => /^\d\d_.*\.js$/.test(f)).sort();
const game = '(function(){\n' + files.map(f => '// ---- ' + f + '\n' + fs.readFileSync(path.join(src, f), 'utf8')).join('\n') + '\n})();';
for (const weight of [500, 600, 700]) {
  const suffix = String(weight);
  html = html.replace(`{{FONT${suffix}}}`, font('barlow-condensed', 'latin', weight));
  html = html.replace(`{{FONTEXT${suffix}}}`, font('barlow-condensed', 'latin-ext', weight));
  html = html.replace(`{{ROBOTO${suffix}}}`, font('roboto-condensed', 'cyrillic', weight));
  html = html.replace(`{{ROBOTOEXT${suffix}}}`, font('roboto-condensed', 'cyrillic-ext', weight));
}
html = html.split('{{PLANCK}}').join(planck.replace(/<\/script>/g, '<\\/script>'));
html = html.replace('{{GAME}}', () => game);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
// Keep the standalone GitHub Pages launcher in sync with the tested bundle.
const publicGamePage = path.resolve(root, '..', '..', 'zimnik-game', 'index.html');
if (fs.existsSync(path.dirname(publicGamePage))) fs.writeFileSync(publicGamePage, html);
// artifact variant: the host wraps the page in its own document skeleton
let art = html.replace(/<!doctype html>\s*/i, '').replace(/<html[^>]*>\s*/i, '').replace(/<head>\s*/i, '').replace(/<\/head>\s*/i, '')
  .replace(/<body>\s*/i, '').replace(/<\/body>\s*/i, '').replace(/<\/html>\s*/i, '')
  .replace(/<meta charset="utf-8">\s*/i, '').replace(/<meta name="viewport"[^>]*>\s*/i, '').replace(/<meta name="theme-color"[^>]*>\s*/i, '');
art = art.replace('<style>', '<style>html,body{height:100%;margin:0;background:#0d0b09}');
fs.writeFileSync(path.join(root, 'dist', 'artifact.html'), art);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB', files.join(' '));
