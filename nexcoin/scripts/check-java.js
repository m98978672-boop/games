// Синтаксическая проверка Java-файлов через tree-sitter (требует npm install tree-sitter tree-sitter-java)
const Parser = require('tree-sitter');
const Java = require('tree-sitter-java');
const fs = require('fs');
const parser = new Parser();
parser.setLanguage(Java);
let bad = 0;
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, 'utf8');
  const tree = parser.parse(src);
  const errs = [];
  (function walk(node) {
    if (node.isError) errs.push(`line ${node.startPosition.row + 1}: ${node.text.slice(0, 100)}`);
    for (let i = 0; i < node.childCount; i++) walk(node.child(i));
  })(tree.rootNode);
  console.log(`${f}: ${errs.length ? 'ERRORS' : 'OK'} (errors: ${errs.length})`);
  errs.slice(0, 30).forEach(e => console.log('  ' + e));
  if (errs.length) bad++;
}
process.exit(bad ? 1 : 0);
