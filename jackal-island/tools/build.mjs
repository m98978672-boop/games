// Сборка game.bundle.js из src/: `npm ci && npm run build` в папке игры.
// Один обычный скрипт нужен, чтобы игра запускалась и двойным щелчком (file://).
import { build } from 'esbuild';
import path from 'node:path';
import { root, sourceHash } from './source-hash.mjs';

await build({
  entryPoints: [path.join(root, 'src/main.js')],
  outfile: path.join(root, 'game.bundle.js'),
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2021',
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: `/* Остров Шакалов: собрано из src/ — не редактируйте вручную. src:${sourceHash()} */` },
  logLevel: 'info',
});
