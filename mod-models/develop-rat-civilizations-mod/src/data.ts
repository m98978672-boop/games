/** Domain data for the Rat Civilizations field guide. */

export type SpeciesId = "rat" | "mouse" | "cat";
export type RoleId = "worker" | "soldier" | "king";
export type CoatId = "ash" | "black" | "sand" | "ginger" | "lilac";
export type AnimId =
  | "IDLE"
  | "SNIFF"
  | "WALK"
  | "RUN"
  | "DIG"
  | "BUILD"
  | "ATTACK"
  | "HURT"
  | "EAT"
  | "SLEEP"
  | "DEATH";

export type ItemId =
  | "cheese_wedge"
  | "cheese_block"
  | "golden_cheese"
  | "rat_feed"
  | "mouse_feed"
  | "cat_food"
  | "tuna_can"
  | "peanut"
  | "feed_bowl";

export interface AnimDef {
  id: AnimId;
  ru: string;
  ticks: number;
  loop: boolean;
  hold: boolean;
  note: string;
}

export const ANIMS: AnimDef[] = [
  {
    id: "IDLE",
    ru: "Покой",
    ticks: 40,
    loop: true,
    hold: false,
    note: "Дыхание, виляние хвоста, подёргивание ушей и повороты головы.",
  },
  {
    id: "SNIFF",
    ru: "Нюх",
    ticks: 30,
    loop: true,
    hold: false,
    note: "Нос покачивается; мышь встаёт на задние лапы, кошка принюхивается.",
  },
  {
    id: "WALK",
    ru: "Шаг",
    ticks: 16,
    loop: true,
    hold: false,
    note: "Диагональные пары лап: передняя левая + задняя правая.",
  },
  {
    id: "RUN",
    ru: "Бег",
    ticks: 8,
    loop: true,
    hold: false,
    note: "Тело вытянуто, хвост вынесен назад, широкий мах лап.",
  },
  {
    id: "DIG",
    ru: "Копать",
    ticks: 20,
    loop: true,
    hold: false,
    note: "Голова вниз, передние лапы гребут по очереди, тело раскачивается.",
  },
  {
    id: "BUILD",
    ru: "Строить",
    ticks: 30,
    loop: true,
    hold: false,
    note: "Лапы поднимают блок, наклон к земле и постановка кивком головы.",
  },
  {
    id: "ATTACK",
    ru: "Атака",
    ticks: 12,
    loop: false,
    hold: false,
    note: "Выпад головой; кошка бьёт правой передней лапой.",
  },
  {
    id: "HURT",
    ru: "Урон",
    ticks: 6,
    loop: false,
    hold: false,
    note: "Шаг назад, уши прижаты, хвост прибит к земле.",
  },
  {
    id: "EAT",
    ru: "Есть",
    ticks: 20,
    loop: true,
    hold: false,
    note: "Наклоны головы к миске у кормушки, крошки и сердечки.",
  },
  {
    id: "SLEEP",
    ru: "Сон",
    ticks: 60,
    loop: true,
    hold: false,
    note: "Голова завёрнута, хвост вокруг тела, медленное дыхание.",
  },
  {
    id: "DEATH",
    ru: "Гибель",
    ticks: 24,
    loop: false,
    hold: true,
    note: "Завал на бок с удержанием позы до смены движения.",
  },
];

export const ANIM_MAP = Object.fromEntries(ANIMS.map((a) => [a.id, a])) as Record<
  AnimId,
  AnimDef
>;

export const MODEL_PARTS = [
  "body",
  "head",
  "snout",
  "nose",
  "ear_left",
  "ear_right",
  "crown",
  "leg_front_left",
  "leg_front_right",
  "leg_back_left",
  "leg_back_right",
  "tail",
];

export interface SpeciesDef {
  id: SpeciesId;
  index: string;
  name: string;
  latin: string;
  eyebrow: string;
  tagline: string;
  description: string;
  traits: string[];
  coats: CoatId[];
  defaultCoat: CoatId;
  accent: string;
}

export const SPECIES: Record<SpeciesId, SpeciesDef> = {
  rat: {
    id: "rat",
    index: "01",
    name: "Крыса",
    latin: "Rattus norvegicus",
    eyebrow: "Specimen 01 · Грызун",
    tagline: "Длинный хвост, острый нос, цепкие лапы.",
    description:
      "Серая или чёрная крыса — основа цивилизации: копает норы, таскает сыр и строит убежища. Длинное тело, заострённая морда, круглые уши с розовой серединой и тонкий кольчатый хвост, который тянется по земле.",
    traits: ["Длинное тело", "Заострённая морда", "Кольчатый хвост"],
    coats: ["ash", "black"],
    defaultCoat: "ash",
    accent: "#8d8378",
  },
  mouse: {
    id: "mouse",
    index: "02",
    name: "Мышь",
    latin: "Mus musculus",
    eyebrow: "Specimen 02 · Грызун",
    tagline: "Компактная, ушастая, с кремовым брюшком.",
    description:
      "Компактное тело, большие круглые уши, тонкий хвост и кремовое брюхо. В нюхе мышь встаёт на задние лапы, а в беге почти незаметна — только мелькает длинный хвост.",
    traits: ["Компактное тело", "Большие круглые уши", "Тонкий хвост"],
    coats: ["sand"],
    defaultCoat: "sand",
    accent: "#c9ab82",
  },
  cat: {
    id: "cat",
    index: "03",
    name: "Кошка",
    latin: "Felis catus",
    eyebrow: "Specimen 03 · Хищник",
    tagline: "Широкая морда, высокие уши, упрямый характер.",
    description:
      "Крупное тело, широкая короткая морда, высокие треугольные уши и толстый поднятый хвост. Полоски на шерсти выдают характер: рыжая — гроза кладовых, лиловая — тень нора.",
    traits: ["Крупное тело", "Треугольные уши", "Полоски на шерсти"],
    coats: ["ginger", "lilac"],
    defaultCoat: "ginger",
    accent: "#c9814a",
  },
};

export const SPECIES_ORDER: SpeciesId[] = ["rat", "mouse", "cat"];

export interface CoatDef {
  id: CoatId;
  species: SpeciesId;
  name: string;
  swatch: [string, string, string];
}

export const COATS: Record<CoatId, CoatDef> = {
  ash: { id: "ash", species: "rat", name: "Серая", swatch: ["#8c8880", "#d9d2c6", "#e3a59d"] },
  black: { id: "black", species: "rat", name: "Чёрная", swatch: ["#45413d", "#8a857c", "#d79a94"] },
  sand: { id: "sand", species: "mouse", name: "Бежевая", swatch: ["#d8bd95", "#f3e6cf", "#e8a99f"] },
  ginger: { id: "ginger", species: "cat", name: "Рыжая", swatch: ["#d78a4d", "#a55f2c", "#f2ddc4"] },
  lilac: { id: "lilac", species: "cat", name: "Лиловая", swatch: ["#9a91b2", "#6d658a", "#e0d8ea"] },
};

export interface RoleDef {
  id: RoleId;
  name: string;
  short: string;
  description: string;
}

export const ROLES: RoleDef[] = [
  {
    id: "worker",
    name: "Рабочий",
    short: "Труженик",
    description: "Копает норы, строит убежища и собирает корм для клана.",
  },
  {
    id: "soldier",
    name: "Солдат",
    short: "Страж",
    description:
      "Красная перевязь через грудь и повязка на правой передней лапе. Охраняет клан и ходит в набеги.",
  },
  {
    id: "king",
    name: "Король",
    short: "Владыка",
    description:
      "Золотая корона, золотой воротник и перстень-медальон. В покое держит голову высоко и носит корону с достоинством.",
  },
];

export const ROLE_MAP = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<
  RoleId,
  RoleDef
>;

export type ItemSection = "cheese" | "feed" | "treats";

export interface ItemVariant {
  kind: "stage" | "fill";
  label: string;
  options: string[];
}

export interface ItemDef {
  id: ItemId;
  index: string;
  name: string;
  code: string;
  section: ItemSection;
  blurb: string;
  description: string;
  stats: { label: string; value: string }[];
  color: string;
  swatch: [string, string, string];
  variant?: ItemVariant;
  piece: string;
}

export const ITEM_SECTION_NAMES: Record<ItemSection, string> = {
  cheese: "Сыр и лакомства",
  feed: "Корма",
  treats: "Лакомства и блоки",
};

export const ITEMS: ItemDef[] = [
  {
    id: "cheese_wedge",
    index: "01",
    name: "Клин сыра",
    code: "cheese_wedge",
    section: "cheese",
    blurb: "Сырный клин-трёхгранная призма",
    description:
      "Настоящая трёхгранная призма из ступенчатых вокселей: жёлтая мякоть с дырками и оранжевая корочка по краям. Грызуны идут за ним по запаху, а поев — подлечиваются.",
    stats: [
      { label: "Голод", value: "+4" },
      { label: "Лечение", value: "2 HP" },
    ],
    color: "#e9b949",
    swatch: ["#f2c14e", "#e08a2c", "#c98f2e"],
    piece: "Клин · 3D",
  },
  {
    id: "cheese_block",
    index: "02",
    name: "Блок сыра",
    code: "cheese_block",
    section: "cheese",
    blurb: "16×16×16, четыре стадии отрезания",
    description:
      "Плотный блок из четырёх сырных пластов. Крафтится из девяти клиньев и разбирается обратно. ПКМ отрезает клин: модель последовательно теряет пласт за пластом.",
    stats: [
      { label: "Голод", value: "+36" },
      { label: "Крафт", value: "9 клиньев ↔ блок" },
    ],
    color: "#e9b949",
    swatch: ["#f2c14e", "#e08a2c", "#f8d878"],
    piece: "Блок · 3D",
    variant: {
      kind: "stage",
      label: "Стадия отрезания",
      options: ["Целый блок", "−1 клин", "−2 клина", "−3 клина"],
    },
  },
  {
    id: "golden_cheese",
    index: "03",
    name: "Золотой сыр",
    code: "golden_cheese",
    section: "cheese",
    blurb: "Большой золотой клин с короной",
    description:
      "Роскошный клин с золотой короной на вершине и рубином в ободе. Редкое лакомство, которое берегут для короля: сильно лечит и возвращает силы.",
    stats: [
      { label: "Голод", value: "+8" },
      { label: "Лечение короля", value: "Регенерация III · 0:10" },
    ],
    color: "#d8a93a",
    swatch: ["#f0c453", "#b47f24", "#c8463d"],
    piece: "Клин · 3D",
  },
  {
    id: "rat_feed",
    index: "04",
    name: "Корм для крыс",
    code: "rat_feed",
    section: "feed",
    blurb: "Мешочек с гранулами и повязкой",
    description:
      "Мешочек с гранулами и повязкой с отпечатком лапы. Ведёт крыс за собой, лечит их и запускает размножение. Достаточно щедрой горсти у норы.",
    stats: [
      { label: "Голод", value: "+6" },
      { label: "Эффект", value: "Размножение крыс" },
    ],
    color: "#9a6b3c",
    swatch: ["#c9a97a", "#a33b2c", "#6b4a2a"],
    piece: "Мешочек · 3D",
  },
  {
    id: "mouse_feed",
    index: "05",
    name: "Корм для мышей",
    code: "mouse_feed",
    section: "feed",
    blurb: "Мешочек семян для мышей",
    description:
      "Лёгкий мешочек семян с голубой повязкой и россыпью зёрен у основания. Ведёт мышей, подлечивает их и запускает размножение — то же, что корм для крыс, но для мышиного народа.",
    stats: [
      { label: "Голод", value: "+6" },
      { label: "Эффект", value: "Размножение мышей" },
    ],
    color: "#b59962",
    swatch: ["#e2cfa6", "#5f7f9a", "#c9a35a"],
    piece: "Мешочек · 3D",
  },
  {
    id: "cat_food",
    index: "06",
    name: "Кошачий корм",
    code: "cat_food",
    section: "feed",
    blurb: "Миска с горкой сухого корма",
    description:
      "Миска с горкой сухого корма. Лечит кошек и ненадолго делает их ручными: подобревший хищник успевает забыть, что вы — крыса.",
    stats: [
      { label: "Голод", value: "+6" },
      { label: "Лечение кошек", value: "3 HP" },
    ],
    color: "#8a5a3c",
    swatch: ["#3f6b6b", "#8a5a3c", "#c99a63"],
    piece: "Миска · 3D",
  },
  {
    id: "tuna_can",
    index: "07",
    name: "Банка тунца",
    code: "tuna_can",
    section: "treats",
    blurb: "Октагональная банка с крышкой",
    description:
      "Октагональная банка тунца с металлической крышкой, кольцом для открывания и полосатой этикеткой с рыбкой. Сильное лакомство кошек: привязанность растёт быстрее, чем открывается крышка.",
    stats: [
      { label: "Голод", value: "+8" },
      { label: "Эффект", value: "+35 к привязанности" },
    ],
    color: "#5a8a8a",
    swatch: ["#c9ccd0", "#3f7373", "#e7d9b8"],
    piece: "Банка · 3D",
  },
  {
    id: "peanut",
    index: "08",
    name: "Арахис",
    code: "peanut",
    section: "treats",
    blurb: "Две сросшиеся скорлупки",
    description:
      "Арахис из двух сросшихся скорлупок с продольными рёбрышками. Быстрый снек грызунов: грызть нечего, а импульс есть.",
    stats: [
      { label: "Голод", value: "+2" },
      { label: "Эффект", value: "Бодрость 0:20" },
    ],
    color: "#c9a265",
    swatch: ["#d9b47a", "#a9824e", "#ecd3a4"],
    piece: "Орех · 3D",
  },
  {
    id: "feed_bowl",
    index: "09",
    name: "Кормушка",
    code: "feed_bowl",
    section: "treats",
    blurb: "Блок с тремя стадиями наполнения",
    description:
      "Настоящий блок-кормушка: глиняная чаша с широким бортиком. Наполняется ПКМ любым кормом и имеет три стадии. Звери подходят к полной кормушке и едят анимацией EAT.",
    stats: [
      { label: "Наполнение", value: "Любой корм" },
      { label: "Стадии", value: "Пусто · Половина · Полно" },
    ],
    color: "#b9714f",
    swatch: ["#b9714f", "#8a5a3c", "#e7d3b3"],
    piece: "Блок · 3D",
    variant: {
      kind: "fill",
      label: "Наполнение кормушки",
      options: ["Пусто", "Наполовину", "Полно"],
    },
  },
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<
  ItemId,
  ItemDef
>;

/** Motion caption, with a special case for the royal idle. */
export function motionTitle(id: AnimId, role: RoleId): string {
  if (id === "IDLE" && role === "king") return "King idle";
  return ANIM_MAP[id].ru;
}

export function motionNote(id: AnimId, role: RoleId, species: SpeciesId): string {
  if (id === "IDLE" && role === "king") {
    return "Королевский покой: голова высоко, корона видна, движения сдержанные.";
  }
  if (id === "SNIFF" && species === "mouse") {
    return "Мышь встаёт на задние лапы и покачивает носом.";
  }
  if (id === "SNIFF" && species === "cat") {
    return "Кошка опускает голову и быстро принюхивается.";
  }
  if (id === "ATTACK" && species === "cat") {
    return "Удар правой передней лапой с замахом и разворотом корпуса.";
  }
  if (id === "ATTACK") {
    return "Быстрый выпад головой вперёд, лапы в упоре.";
  }
  if (id === "DIG" && species === "cat") {
    return "Кошка не копает норы, но пробует землю передними лапами.";
  }
  return ANIM_MAP[id].note;
}
