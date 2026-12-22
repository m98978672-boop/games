// Реестр блоков. tex — имена текстур (см. render/textures.js).
// shape: cube | cross | torch | slab | ladder | none
// model: особая геометрия поверх формы (костёр, кактус, топливная бочка).

export const BLOCKS = [];
export const B = {};

function def(key, name, opts = {}) {
  const id = BLOCKS.length;
  const shape = opts.shape || 'cube';
  const solid = opts.solid ?? (shape === 'cube' || shape === 'slab');
  const opaque = opts.opaque ?? (shape === 'cube' && !opts.cutout && !opts.liquid);
  const tex = typeof opts.tex === 'string'
    ? { top: opts.tex, side: opts.tex, bottom: opts.tex }
    : opts.tex ? { bottom: opts.tex.side, ...opts.tex } : null;
  const block = {
    id,
    key,
    name,
    shape,
    solid,
    opaque,
    tex,
    cutout: !!opts.cutout,
    liquid: !!opts.liquid,
    climbable: !!opts.climbable,
    height: opts.height ?? 1,
    hardness: opts.hardness ?? 1,
    tool: opts.tool || null,
    tier: opts.tier || 0,            // минимальный уровень кирки, чтобы выпал предмет
    drop: opts.drop === undefined ? key : opts.drop,
    light: opts.light || 0,
    blast: opts.blast ?? (opts.hardness ?? 1),
    explosive: opts.explosive || null,
    sound: opts.sound || 'stone',
    facing: opts.facing || null,
    model: opts.model || null,
  };
  BLOCKS.push(block);
  B[key] = id;
  return id;
}

def('air', 'Воздух', { shape: 'none', solid: false, opaque: false, hardness: 0, drop: null });
def('grass', 'Дёрн', { tex: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, hardness: 0.7, tool: 'shovel', drop: 'dirt', sound: 'grass' });
def('dirt', 'Земля', { tex: 'dirt', hardness: 0.6, tool: 'shovel', sound: 'grass' });
def('stone', 'Камень', { tex: 'stone', hardness: 3.2, tool: 'pick', tier: 1, drop: 'cobblestone', blast: 3 });
def('cobblestone', 'Булыжник', { tex: 'cobblestone', hardness: 3.2, tool: 'pick', tier: 1, blast: 3 });
def('planks', 'Доски', { tex: 'planks', hardness: 1.4, tool: 'axe', sound: 'wood' });
def('log', 'Бревно', { tex: { top: 'log_top', side: 'log_side', bottom: 'log_top' }, hardness: 1.8, tool: 'axe', sound: 'wood' });
def('leaves', 'Листва', { tex: 'leaves', cutout: true, hardness: 0.3, drop: null, sound: 'grass' });
def('sand', 'Песок', { tex: 'sand', hardness: 0.6, tool: 'shovel', sound: 'sand' });
def('gravel', 'Гравий', { tex: 'gravel', hardness: 0.7, tool: 'shovel', sound: 'sand' });
def('water', 'Вода', { tex: 'water', liquid: true, solid: false, hardness: 100, drop: null, blast: 100, sound: 'sand' });
def('glass', 'Стекло', { tex: 'glass', cutout: true, hardness: 0.3, drop: null, sound: 'glass' });
def('bricks', 'Кирпич', { tex: 'bricks', hardness: 3, tool: 'pick', tier: 1, blast: 4 });
def('stone_bricks', 'Каменные кирпичи', { tex: 'stone_bricks', hardness: 3.5, tool: 'pick', tier: 1, blast: 5 });
def('coal_ore', 'Угольная руда', { tex: 'coal_ore', hardness: 3.5, tool: 'pick', tier: 1, drop: 'coal' });
def('iron_ore', 'Железная руда', { tex: 'iron_ore', hardness: 4, tool: 'pick', tier: 1, drop: 'iron_ore' });
def('sulfur_ore', 'Серная руда', { tex: 'sulfur_ore', hardness: 3.5, tool: 'pick', tier: 1, drop: 'sulfur' });
def('gold_ore', 'Золотая руда', { tex: 'gold_ore', hardness: 4, tool: 'pick', tier: 2, drop: 'gold' });
def('bedrock', 'Коренная порода', { tex: 'bedrock', hardness: 1000, blast: 1000, drop: null });
def('snow', 'Снег', { tex: 'snow', hardness: 0.4, tool: 'shovel', sound: 'sand' });
def('snowy_grass', 'Заснеженный дёрн', { tex: { top: 'snow', side: 'snow_side', bottom: 'dirt' }, hardness: 0.7, tool: 'shovel', drop: 'dirt', sound: 'sand' });
def('torch', 'Факел', { tex: 'torch', shape: 'torch', solid: false, hardness: 0.05, light: 14, sound: 'wood' });
def('crafting_table', 'Верстак', { tex: { top: 'table_top', side: 'table_side', bottom: 'planks' }, hardness: 1.5, tool: 'axe', sound: 'wood' });
def('furnace', 'Печь', { tex: { top: 'cobblestone', side: 'furnace_front', bottom: 'cobblestone' }, hardness: 3, tool: 'pick', tier: 1, blast: 4 });
def('chest', 'Ящик', { tex: { top: 'chest_top', side: 'chest_side', bottom: 'planks' }, hardness: 1000, blast: 1, drop: null, sound: 'wood' });
def('barrel', 'Бочка', { tex: { top: 'barrel_top', side: 'barrel_side', bottom: 'barrel_top' }, hardness: 1.4, tool: 'axe', sound: 'wood', drop: 'planks' });
def('dynamite', 'Динамит', { tex: { top: 'dynamite_top', side: 'dynamite_side', bottom: 'dynamite_top' }, hardness: 0.2, sound: 'cloth', blast: 0 });
def('bed', 'Кровать', { tex: { top: 'bed_top', side: 'bed_side', bottom: 'planks' }, shape: 'slab', height: 0.5625, hardness: 0.6, sound: 'cloth' });
def('campfire', 'Костёр', { tex: { top: 'campfire_top', side: 'campfire_side', bottom: 'log_top' }, shape: 'slab', model: 'campfire', height: 0.375, opaque: false, hardness: 1, light: 14, sound: 'wood' });
def('red_sand', 'Красный песок', { tex: 'red_sand', hardness: 0.6, tool: 'shovel', sound: 'sand' });
def('red_rock', 'Красный камень', { tex: 'red_rock', hardness: 3, tool: 'pick', tier: 1, drop: 'cobblestone' });
def('thatch', 'Солома', { tex: 'thatch', hardness: 0.6, sound: 'grass' });
def('dark_planks', 'Тёмные доски', { tex: 'dark_planks', hardness: 1.6, tool: 'axe', sound: 'wood' });
def('wool_red', 'Красная ткань', { tex: 'wool_red', hardness: 0.5, sound: 'cloth' });
def('wool_white', 'Белая ткань', { tex: 'wool_white', hardness: 0.5, sound: 'cloth' });
def('wool_green', 'Зелёная ткань', { tex: 'wool_green', hardness: 0.5, sound: 'cloth' });
def('wool_black', 'Чёрная ткань', { tex: 'wool_black', hardness: 0.5, sound: 'cloth' });
def('iron_block', 'Железный блок', { tex: 'iron_block', hardness: 5, tool: 'pick', tier: 2, blast: 12, sound: 'metal' });
def('ladder', 'Лестница', { tex: 'ladder', shape: 'ladder', solid: false, opaque: false, cutout: true, climbable: true, hardness: 0.3, sound: 'wood', facing: 'n' });
def('ladder_s', 'Лестница', { tex: 'ladder', shape: 'ladder', solid: false, opaque: false, cutout: true, climbable: true, hardness: 0.3, sound: 'wood', facing: 's', drop: 'ladder' });
def('ladder_e', 'Лестница', { tex: 'ladder', shape: 'ladder', solid: false, opaque: false, cutout: true, climbable: true, hardness: 0.3, sound: 'wood', facing: 'e', drop: 'ladder' });
def('ladder_w', 'Лестница', { tex: 'ladder', shape: 'ladder', solid: false, opaque: false, cutout: true, climbable: true, hardness: 0.3, sound: 'wood', facing: 'w', drop: 'ladder' });
def('flower_red', 'Мак', { tex: 'flower_red', shape: 'cross', solid: false, hardness: 0.05, sound: 'grass' });
def('flower_yellow', 'Одуванчик', { tex: 'flower_yellow', shape: 'cross', solid: false, hardness: 0.05, sound: 'grass' });
def('tall_grass', 'Высокая трава', { tex: 'tall_grass', shape: 'cross', solid: false, hardness: 0.05, drop: null, sound: 'grass' });
def('mushroom', 'Гриб', { tex: 'mushroom', shape: 'cross', solid: false, hardness: 0.05, sound: 'grass' });
def('berry_bush', 'Ягодный куст', { tex: 'berry_bush', shape: 'cross', solid: false, hardness: 0.1, drop: 'berries', sound: 'grass' });
def('dead_bush', 'Сухой куст', { tex: 'dead_bush', shape: 'cross', solid: false, hardness: 0.05, drop: 'stick', sound: 'grass' });
def('cactus', 'Кактус', { tex: { top: 'cactus_top', side: 'cactus_side', bottom: 'cactus_top' }, model: 'cactus', opaque: false, cutout: true, hardness: 0.5, sound: 'cloth' });
def('sandbag', 'Мешки с песком', { tex: { top: 'sandbag_top', side: 'sandbag_side', bottom: 'sandbag_top' }, hardness: 1.2, tool: 'shovel', blast: 3.5, sound: 'sand' });
def('metal_sheet', 'Ржавый лист', { tex: 'metal_sheet', hardness: 3, tool: 'pick', tier: 2, blast: 2.5, sound: 'metal' });
def('fort_stone', 'Крепостной камень', { tex: 'fort_stone', hardness: 12, tool: 'pick', tier: 3, blast: 60, drop: 'cobblestone' });
def('gate', 'Ворота', { tex: 'gate', hardness: 1000, blast: 2, drop: null, sound: 'metal' }); // только взрывчатка
def('lantern', 'Фонарь', { tex: 'lantern', shape: 'torch', solid: false, hardness: 0.3, light: 15, sound: 'metal' });
def('bars', 'Решётка', { tex: 'bars', cutout: true, hardness: 8, tool: 'pick', tier: 3, blast: 30, sound: 'metal', drop: null });
def('mossy_cobblestone', 'Замшелый булыжник', { tex: 'mossy_cobblestone', hardness: 3.2, tool: 'pick', tier: 1, drop: 'cobblestone', blast: 3 });
def('path', 'Тропинка', { tex: { top: 'path_top', side: 'dirt', bottom: 'dirt' }, hardness: 0.6, tool: 'shovel', drop: 'dirt', sound: 'sand' });
def('hay', 'Сноп сена', { tex: { top: 'hay_top', side: 'hay_side', bottom: 'hay_top' }, hardness: 0.6, sound: 'grass' });
def('radio', 'Передатчик', { tex: { top: 'iron_block', side: 'radio', bottom: 'iron_block' }, hardness: 1000, blast: 1000, drop: null, sound: 'metal' });
def('pole', 'Стальная балка', { tex: 'steel', hardness: 6, tool: 'pick', tier: 2, blast: 20, sound: 'metal' });

// Новые блоки добавляются только в конец: их номера записаны в сохранениях.
def('fuel_barrel', 'Бочка с топливом', { tex: { top: 'fuel_top', side: 'fuel_side', bottom: 'fuel_top' }, model: 'drum', opaque: false, hardness: 1.5, tool: 'pick', blast: 0.8, sound: 'metal', explosive: { radius: 4.5, damage: 42, power: 5 } });
def('wire', 'Колючая проволока', { tex: 'wire', shape: 'cross', solid: false, opaque: false, cutout: true, hardness: 1.2, tool: 'pick', sound: 'metal', blast: 2 });

export const block = (id) => BLOCKS[id] || BLOCKS[0];
export const isLadder = (id) => id === B.ladder || id === B.ladder_s || id === B.ladder_e || id === B.ladder_w;
