import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const result=await build({entryPoints:[path.join(root,'web','main.js')],bundle:true,minify:true,format:'iife',platform:'browser',target:'es2020',write:false,alias:{three:path.join(root,'node_modules','three')},legalComments:'eof'});
const output=result.outputFiles[0].text.replace(/^ +(?=\t)/gm,'').replace(/[\t ]+$/gm,'').replace(/\n+$/,'')+'\n';
fs.writeFileSync(path.join(root,'game.js'),output);
console.log('Cargo Tycoon 2.0 browser bundle: game.js');
