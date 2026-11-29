#!/usr/bin/env node
/* Guard a candidate adapter against regressions on every held-out exam item.
   Passing this finite exam is not a guarantee against forgetting. */
import { readFile, appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { scoreOutputs } from './score-learn.mjs';

export function compare(before, after) {
  if (!Array.isArray(before?.results) || !Array.isArray(after?.results)
      || before.results.length === 0 || before.results.length !== after.results.length) {
    throw new Error('Missing or mismatched evaluation results');
  }
  const keyed = (rows) => {
    const map = new Map();
    for (const row of rows) {
      if (!row || typeof row.id !== 'string' || !row.id || map.has(row.id)
          || typeof row.instruction !== 'string' || typeof row.adapter !== 'string'
          || !Array.isArray(row.mustContain) || !row.mustContain.every(w => typeof w === 'string' && w.length > 0)
          || (row.mustFormat !== undefined && !['think', 'json', 'game-action', 'youtube-script'].includes(row.mustFormat))
          || (!row.mustContain.length && !row.mustFormat)) {
        throw new Error('Invalid or duplicate evaluation item');
      }
      map.set(row.id, row);
    }
    return map;
  };
  const prior = keyed(before.results), next = keyed(after.results);
  const regressions = [];
  let previous = 0, candidate = 0;
  for (const [id, a] of prior) {
    const b = next.get(id);
    if (!b || a.instruction !== b.instruction || a.mustFormat !== b.mustFormat
        || JSON.stringify(a.mustContain) !== JSON.stringify(b.mustContain)) {
      throw new Error('Evaluation set changed between runs');
    }
    const aPass = scoreOutputs([a]).adapter.passed === 1;
    const bPass = scoreOutputs([b]).adapter.passed === 1;
    previous += Number(aPass);
    candidate += Number(bPass);
    if (aPass && !bPass) regressions.push(id);
  }
  return { publish: regressions.length === 0 && candidate >= previous,
           before: previous, after: candidate, total: prior.size, regressions };
}

async function main() {
  const [oldPath, newPath] = process.argv.slice(2);
  if (!oldPath || !newPath) throw new Error('Expected before and after evaluation files');
  const result = compare(JSON.parse(await readFile(oldPath)), JSON.parse(await readFile(newPath)));
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `publish=${result.publish}\nbefore=${result.before}\nafter=${result.after}\n`);
  }
  console.log('::notice::QWEN_LEARN ' + JSON.stringify(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exit(1); });
}
