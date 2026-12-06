import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const svg = await readFile(new URL('../map-plan.svg', import.meta.url), 'utf8');

test('концепт сохраняет два больших и два малых острова и разнообразные мосты', () => {
  for (const id of ['west-island','east-island','west-islet','east-islet','forest-river','forest-lake','roads'])
    assert.match(svg, new RegExp(`id="${id}"`));
  const bridges = [...svg.matchAll(/id="bridge-(\d+)" data-kind="(main|river|islet)"/g)]
    .map(([,id,kind]) => [Number(id),kind]);
  assert.deepEqual(bridges, [[1,'main'],[2,'main'],[3,'main'],[4,'main'],[5,'river'],[6,'river'],[7,'river'],[8,'islet'],[9,'islet']]);
  for (const forest of ['А','Б','В','Г','Д']) assert.match(svg, new RegExp(`ЛЕС ${forest}`));
  assert.match(svg, /мини-гора/);
  assert.match(svg, /не действующая игровая карта/);
});


test('план содержит индивидуальные здания и условные обозначения природы и инфраструктуры', () => {
  const buildings = [...svg.matchAll(/id="building-\d+" data-kind="([a-z]+)"/g)].map(m => m[1]);
  assert.ok(buildings.length >= 80);
  for (const kind of ['house','office','warehouse','workshop','factory','airport']) assert.ok(buildings.includes(kind));
  for (const id of ['tree-symbols','forest-areas','runway','quay-1','quay-2']) assert.match(svg, new RegExp(`id="${id}"`));
  assert.match(svg, /УСЛОВНЫЕ ОБОЗНАЧЕНИЯ/);
  assert.match(svg, /горизонтали холма/);
});
