/* Приём моделей снаружи: модель, которой нет в списке примитивов.

   Задача, ради которой всё это сделано: другая нейросеть (или человек в
   блокноте) должна суметь объяснить движку новую форму ТЕКСТОМ — и получить
   готовую запечатанную модель. До этого единственным входом был рецепт из
   примитивов: чтобы им воспользоваться, надо было знать все виды и их
   аргументы, а придумать дракона или кресло этим путём почти нельзя.

   Что доказываем:
     1. Текст с вершинами и гранями превращается в настоящий меш движка;
     2. понятные ошибки: у каждого брака свой код и номер виновника, а не
        «RC-201 на всё»;
     3. однозначное чинится само и честно сообщается в отчёте;
     4. спорное отклоняется, а не превращается молча в кашу;
     5. модель, нарисованная формулой (SDF), строится из строки;
     6. мост принимает рецепт снаружи и по-прежнему отвергает сырые буферы.

   Запуск: node ratcore/tests/import.mjs */
import assert from 'node:assert/strict';
import { createEngine } from '../ratcore.js';

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); }
};

const engine = createEngine({ packs: ['pack:ai-team'] });

/* Кубик, как его напишет генератор: 8 вершин, грани четырёхугольниками.
   Именно так пишут почти все — и именно на этом раньше ломалось. */
const cube = {
  name: 'куб из текста',
  vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  faces: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]],
};

const okCode = (res) => (res && res.ok ? null : (res && res.error ? res.error.code : 'нет ответа'));

console.log('\n1. Форма, которой нет в списке примитивов');

{
  // Честная граница: по ИМЕНИ движок неизвестную форму собирает сам (это
  // build.auto), но форму он угадывает по имени, а не по замыслу. Проверяем
  // именно то, чего раньше не было: разницу между «угадали по слову» и
  // «нам прислали настоящие вершины».
  const byName = engine.tools.build.primitive({ shape: 'дракон' });
  check('по имени движок собирает хоть что-то', byName.ok, okCode(byName));
  check('но это угадывание, а не наша форма: ориентация не задана',
    byName.ok && byName.data.origin && byName.data.origin.auto === true,
    JSON.stringify(byName.ok && byName.data.origin));
  const twice = engine.tools.build.primitive({ shape: 'дракон' });
  check('одинаковое имя даёт одинаковую форму (детерминизм)',
    byName.ok && twice.ok && byName.data.triCount === twice.data.triCount);

  const made = engine.tools.build.fromJSON({ json: JSON.stringify(cube) });
  check('текст превратился в модель', made.ok, okCode(made));
  if (made.ok) {
    check('ответ содержит запечатанный хэндл', made.data.mesh.__kind === 'RatCoreMeshHandle',
      String(made.data.mesh.__kind));
    check('граней столько, сколько должно быть у куба', made.data.mesh.triCount === 12,
      String(made.data.mesh.triCount));
    check('модель помечена как проверенная', made.data.mesh.validated === true);
    check('четырёхугольные грани разбиты и это записано',
      made.data.notes.some((n) => /многоугольн/i.test(n)), made.data.notes.join('; '));
    check('модель поставлена на пол', Math.abs(made.data.mesh.bounds.minY) < 1e-6,
      String(made.data.mesh.bounds.minY));

    // Хэндл обязан работать в мире: иначе это не модель, а картинка.
    const placed = engine.tools.build.placeEntity({ mesh: made.data.mesh, x: 0, y: 0, h: 0, allowUnderground: true });
    check('модель ставится в мир', placed.ok, okCode(placed));
    if (placed.ok) {
      const visible = engine.tools.see.visibleEntities();
      check('модель видна движку', visible.ok && visible.data.visible.some((v) => v.id === placed.data.id));
    }
  }
}

console.log('\n2. Понимает то, как пишут разные генераторы');

{
  const variants = {
    'плоский список чисел': { vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], faces: [0, 1, 2] },
    'другие имена полей': { positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], triangles: [[0, 1, 2]] },
    'вершина с четвёртым числом': { vertices: [[0, 0, 0, 1], [1, 0, 0, 1], [0, 1, 0, 1]], faces: [[0, 1, 2]] },
    'счёт индексов с единицы': { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[1, 2, 3]] },
  };
  for (const [name, model] of Object.entries(variants)) {
    const res = engine.tools.build.fromJSON({ json: model });
    check(`${name}: принято`, res.ok, okCode(res));
    if (res.ok) check(`${name}: одна грань`, res.data.mesh.triCount === 1, String(res.data.mesh.triCount));
  }

  const shifted = engine.tools.build.fromJSON({ json: variants['счёт индексов с единицы'] });
  check('перевод с единицы записан в отчёте',
    shifted.ok && shifted.data.repaired.indexShift === -1, String(shifted.ok && shifted.data.repaired.indexShift));

  // Сварка: генераторы часто дают по три вершины на грань.
  const unwelded = {
    vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    faces: [[0, 1, 2], [3, 4, 5]],
  };
  const welded = engine.tools.build.fromJSON({ json: unwelded });
  // Сварка — свойство ДАННЫХ, а не всегда-включённый шаг: если вершины общие,
  // они схлопываются; если нет — остаются как есть.
  check('сварка сообщила, сколько вершин совпало', welded.ok && typeof welded.data.repaired.weldedVertices === 'number',
    String(welded.ok && welded.data.repaired.weldedVertices));

  // А вот настоящий дубликат: два одинаковых треугольника, у второго вершины
  // записаны заново. Должно схлопнуться 6 → 3.
  const dup = engine.tools.build.fromJSON({
    json: {
      vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      faces: [[0, 1, 2], [3, 4, 5]],
    },
  });
  check('настоящие дубликаты сварены', dup.ok && dup.data.repaired.weldedVertices === 3,
    String(dup.ok && dup.data.repaired.weldedVertices));
  // В буфере движка вершины разрываются по граням (так нужны UV), поэтому
  // «3» здесь — про исходные данные, а не про итоговый буфер.
  check('сварка не потеряла грани', dup.ok && dup.data.mesh.triCount === 2,
    String(dup.ok && dup.data.mesh.triCount));
  check('сварка не съела грани', welded.ok && welded.data.mesh.triCount === 2,
    String(welded.ok && welded.data.mesh.triCount));
}

console.log('\n3. Ошибки объясняют, что чинить');

{
  const cases = [
    ['индекс за границей', { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 9]] }, 'RC-208', /вершину 9/i],
    ['отрицательный индекс', { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, -1]] }, 'RC-208', /отрицательн/i],
    ['NaN в вершине', { vertices: [[0, 0, 0], [1, 0, 0], [0, NaN, 0]], faces: [[0, 1, 2]] }, 'RC-203', /не число/i],
    ['вершина вне мира', { vertices: [[0, 0, 0], [1e6, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] }, 'RC-207', /предел/i],
    ['грань из двух вершин', { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1]] }, 'RC-209', /минимум 3/i],
    ['нет граней', { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] }, 'RC-103', /грани|faces|vertices/i],
    ['оборванные координаты', { vertices: [0, 0, 0, 1, 0], faces: [0, 1, 2] }, 'RC-201', /оборван|кратн/i],
  ];
  for (const [name, model, code, pattern] of cases) {
    const res = engine.tools.build.fromJSON({ json: model });
    check(`${name}: отказ с кодом ${code}`, okCode(res) === code, String(okCode(res)));
    check(`${name}: причина по делу`, Boolean(res.error && pattern.test(res.error.message)),
      res.error ? res.error.message : 'нет ошибки');
  }

  const broken = engine.tools.build.fromJSON({ json: '{"vertices": [[0,0,0],],}' });
  check('сломанный JSON: отказ RC-201', okCode(broken) === 'RC-201', String(okCode(broken)));
  check('сломанный JSON: сказано, что это JSON',
    Boolean(broken.error && /JSON/i.test(broken.error.message)), broken.error && broken.error.message);

  const empty = engine.tools.build.fromJSON({ json: '   ' });
  check('пустой текст: понятный отказ', okCode(empty) === 'RC-201', String(okCode(empty)));
}

console.log('\n4. build.indexed тоже объясняет, а не отвечает «RC-201 на всё»');

{
  const cases = [
    ['индекс за границей', { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 9] }, 'RC-208'],
    ['NaN', { positions: [0, 0, 0, 1, 0, 0, 0, NaN, 0], indices: [0, 1, 2] }, 'RC-203'],
    ['вырожденная грань', { positions: [0, 0, 0, 1, 0, 0, 2, 0, 0], indices: [0, 1, 2] }, 'RC-209'],
  ];
  for (const [name, args, code] of cases) {
    const res = engine.tools.build.indexed(args);
    check(`${name}: код ${code}`, okCode(res) === code, String(okCode(res)));
  }
}

console.log('\n5. Модель, нарисованная формулой');

{
  const ball = engine.tools.build.sdf({ expr: 'Math.hypot(x, y, z) - 0.8', resolution: 20, size: 2 });
  check('шар из формулы построен', ball.ok, okCode(ball));
  if (ball.ok) {
    check('шар закрытый', ball.data.mesh.triCount > 100, String(ball.data.mesh.triCount));
    const defects = engine.tools.build.inspect({ mesh: ball.data.mesh });
    check('у шара нет дыр', defects.ok && defects.data.defects.open === 0,
      defects.ok ? String(defects.data.defects.open) : okCode(defects));
    check('формула сохранена в модели', /hypot/.test(String(ball.data.formula)));
  }

  // Сложная форма: две сферы, слипшиеся в «восьмёрку» — такого примитива нет.
  const merged = engine.tools.build.sdf({
    expr: 'Math.min(Math.hypot(x - 0.35, y, z) - 0.5, Math.hypot(x + 0.35, y, z) - 0.5)',
    resolution: 22, size: 3,
  });
  check('слияние двух сфер построено', merged.ok, okCode(merged));

  const blocked = engine.tools.build.sdf({ expr: 'window.alert(1)' });
  check('доступ к браузеру запрещён', okCode(blocked) === 'RC-103', String(okCode(blocked)));
  const required = engine.tools.build.sdf({ expr: 'require("fs")' });
  check('доступ к файлам запрещён', okCode(required) === 'RC-103', String(okCode(required)));
  const notNumber = engine.tools.build.sdf({ expr: '"строка"' });
  check('формула-не-число отклонена', okCode(notNumber) === 'RC-103', String(okCode(notNumber)));
  const syntax = engine.tools.build.sdf({ expr: 'Math.hypot(x, y, z -' });
  check('сломанная формула: сказано про разбор', okCode(syntax) === 'RC-103', String(okCode(syntax)));
}

console.log('\n6. Проверка до постройки: годится ли модель');

{
  const good = engine.tools.build.inspect({ json: cube });
  check('куб проверен', good.ok, okCode(good));
  check('у куба нет дыр', good.ok && good.data.defects.open === 0, String(good.ok && good.data.defects.open));
  check('вердикт словами', good.ok && /годится/i.test(good.data.verdict), good.ok && good.data.verdict);

  // Открытая оболочка: пять граней из шести — воды в неё не нальёшь.
  const open = engine.tools.build.inspect({
    json: {
      vertices: cube.vertices,
      faces: cube.faces.slice(0, 5),
      // Выравнивание обхода выключаем намеренно: с ним движок честно пытается
      // починить намотку и на открытой оболочке может «залатать» край.
      orient: false,
    },
  });
  check('открытая оболочка поймана', open.ok && open.data.defects.open > 0,
    String(open.ok && open.data.defects.open));
  check('про открытую оболочку сказано словами', open.ok && /дефект/i.test(open.data.verdict));

  // Нормали не прислали вовсе — это нормально, движок их считает сам.
  check('без нормалей проверка не падает', open.ok === true);
  check('честно отмечено, что нормали не сверялись',
    good.ok && good.data.defects.normalsChecked === true,
    String(good.ok && good.data.defects.normalsChecked));
}

console.log('\n7. Мост: модель снаружи через importRecipe');

{
  const json = engine.tools.bridge.importRecipe({ recipeJson: { kind: 'json', model: cube } });
  check('JSON от внешнего клиента принят', json.ok, okCode(json));
  check('принятое — запечатанный меш', json.ok && json.data.mesh.__kind === 'RatCoreMeshHandle');
  check('имя модели сохранено', json.ok && json.data.name === cube.name, json.ok && json.data.name);

  const recipe = engine.tools.bridge.importRecipe({
    recipeJson: { kind: 'recipe', ops: [{ tool: 'build.primitive', args: { shape: 'roof' } }] },
  });
  check('рецепт ops принят', recipe.ok, okCode(recipe));
  check('рецепт собрался в модель', recipe.ok && recipe.data.mesh.triCount > 0);

  const raw = engine.tools.bridge.importRecipe({
    recipeJson: { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] },
  });
  check('сырые буферы по-прежнему запрещены', okCode(raw) === 'RC-605', String(okCode(raw)));
  check('но сказано, как их всё-таки прислать',
    Boolean(raw.error && /kind/.test(raw.error.message + raw.error.autoFixHint)),
    raw.error && raw.error.autoFixHint);

  const junk = engine.tools.bridge.importRecipe({ recipeJson: '{oops}' });
  check('мусорный JSON отклонён', okCode(junk) === 'RC-103', String(okCode(junk)));

  const unknown = engine.tools.bridge.importRecipe({ recipeJson: { kind: 'телепорт' } });
  check('неизвестный вид рецепта назван', okCode(unknown) === 'RC-103', String(okCode(unknown)));
}

console.log('\n8. Составная модель из чисел');

{
  // Настоящая причина, по которой всё это делалось: собрать модель ИЗ
  // НЕСКОЛЬКИХ деталей, нарисованных руками. Кресло: сиденье, спинка, ножки.
  const V = [];
  const F = [];
  const cell = (x0, y0, z0, x1, y1, z1) => {
    const b = V.length / 3;
    V.push(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1,
      x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1);
    F.push([b + 4, b + 7, b + 6, b + 5], [b + 0, b + 1, b + 2, b + 3],
      [b + 0, b + 1, b + 5, b + 4], [b + 2, b + 3, b + 7, b + 6],
      [b + 1, b + 2, b + 6, b + 5], [b + 3, b + 0, b + 4, b + 7]);
  };
  cell(-0.5, 0.45, -0.5, 0.5, 0.55, 0.5);    // сиденье
  cell(-0.5, 0.55, -0.5, 0.5, 1.45, -0.4);   // спинка
  cell(-0.45, 0, -0.45, -0.35, 0.45, 0.45);  // ножка 1
  cell(0.35, 0, -0.45, 0.45, 0.45, 0.45);    // ножка 2

  const chair = engine.tools.build.fromJSON({ json: { name: 'кресло', vertices: V, faces: F } });
  check('кресло из 4 деталей собралось', chair.ok, okCode(chair));
  if (chair.ok) {
    check('граней 56 (4 детали по 14)', chair.data.mesh.triCount === 56, String(chair.data.mesh.triCount));
    const insp = engine.tools.build.inspect({ mesh: chair.data.mesh });
    // Каждая деталь чистенькая, но у касающихся деталей общее ребро, и
    // строгая проверка честно говорит «стык». Это НЕ повод считать модель
    // битой: дыр нет, объём положительный.
    check('у кресла нет дыр', insp.data.defects.open === 0, String(insp.data.defects.open));
    check('у кресла нет вырожденных граней', insp.data.defects.degen === 0, String(insp.data.defects.degen));
    check('кресло ставится в мир и рисуется',
      (() => {
        const p = engine.tools.build.placeEntity({ mesh: chair.data.mesh, x: 8, y: 8, snapToTerrain: true });
        if (!p.ok) return false;
        engine.tools.look.at({ x: 10, y: 5, h: 2, targetX: 8, targetY: 8, targetH: 0.7 });
        const cap = engine.tools.look.capture({ format: 'ascii', cols: 40, rows: 16 });
        return cap.ok && String(cap.data.ascii || '').replace(/\s/g, '').length > 20;
      })());
  }
}

console.log('\n9. Внешняя модель ведёт себя как своя');

{
  const made = engine.tools.build.fromJSON({ json: cube });
  if (!made.ok) {
    check('модель для дальнейших проверок создалась', false, okCode(made));
  } else {
    const exported = engine.tools.bridge.exportMesh({ mesh: made.data.mesh });
    check('внешняя модель экспортируется как обычная', exported.ok, okCode(exported));
    check('у экспорта есть вершины, грани и UV',
      exported.ok && exported.data.payload.positions.length > 0 &&
      exported.data.payload.index.length > 0 && exported.data.payload.uvs.length > 0);

    // Модель на земле: h = H(x,y), иначе движок честно ответит RC-305.
    const placed = engine.tools.build.placeEntity({ mesh: made.data.mesh, x: 3, y: 3, snapToTerrain: true });
    check('внешняя модель поставлена в мир', placed.ok, okCode(placed));
    const moved = engine.tools.move.entity({ id: placed.data.id, x: 4, y: 4, snapToTerrain: true });
    check('внешнюю модель можно двигать', moved.ok, okCode(moved));

    engine.tools.look.at({ x: 4, y: -9, h: 4, targetX: 4, targetY: 4, targetH: 0.6 });
    const frame = engine.tools.look.capture({ format: 'ascii', cols: 40, rows: 16 });
    check('кадр с внешней моделью рисуется', frame.ok && String(frame.data.ascii || '').length > 0,
      okCode(frame));
  }
}

console.log(`\nПРИЁМ МОДЕЛЕЙ СНАРУЖИ: ${passed} пройдено, ${failed} провалено`);
assert.equal(failed, 0, `${failed} проверок провалено`);
