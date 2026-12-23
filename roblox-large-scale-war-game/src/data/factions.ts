/** Две стороны войны. Индекс 0 — Гранит (север), 1 — Степь (юг). */
export type Team = 0 | 1;

export interface Faction {
  id: 'granite' | 'steppe';
  name: string;
  /** родительный падеж: «победа Гранита» */
  gen: string;
  /** винительный: «вступить в Гранит» */
  acc: string;
  look: string;
  home: string;
  /** цвета интерфейса */
  ui: { base: string; soft: string; deep: string };
  /** палитра моделей: форма, броня, постройки */
  pal: Record<string, number>;
}

export const FACTIONS: [Faction, Faction] = [
  {
    id: 'granite',
    name: 'Гранит',
    gen: 'Гранита',
    acc: 'Гранит',
    look: 'Серо-синие шинели, закрытые шлемы, гранёная броня',
    home: 'Северный берег, снег и скалы',
    ui: { base: '#51646f', soft: '#8b9da7', deep: '#35434c' },
    pal: {
      p: 0x67757f, c: 0x86939a, d: 0x464f57, l: 0xa3adb1, k: 0x25282a, m: 0x33383b,
      g: 0x2b3f4a, a: 0xc7cfd0, s: 0x5c635d, w: 0x6a5c49, r: 0x84463b,
      u: 0x5a6873, t: 0x424c55, v: 0x343d44, h: 0x74828b, b: 0x22272a, n: 0xc29a7c, q: 0x9aa6ab,
      o: 0x8b9194, i: 0x6d7478, j: 0x4d565c,
    },
  },
  {
    id: 'steppe',
    name: 'Степь',
    gen: 'Степи',
    acc: 'Степь',
    look: 'Охристые куртки, панамы и шарфы, округлые башни',
    home: 'Южный берег, сухая трава и песок',
    ui: { base: '#876a35', soft: '#b99f68', deep: '#594520' },
    pal: {
      p: 0x8f7f55, c: 0x70693f, d: 0x5b5036, l: 0xb5a67c, k: 0x2a2622, m: 0x3a3630,
      g: 0x3d4a43, a: 0x7c4633, s: 0x7d6c49, w: 0x7b603d, r: 0x8a4231,
      u: 0x93835a, t: 0x6a6142, v: 0x54492f, h: 0xa2916a, b: 0x4c3b28, n: 0xb88a66, q: 0x7c4633,
      o: 0xa39274, i: 0x8a6a4a, j: 0x6b5a3c,
    },
  },
];

/** Общие правила войны: одинаковые в браузере и в файле Roblox. */
export const RULES = {
  startBudget: 2_000_000,
  /** экстренная поддержка разгромленной стороны раз за игру */
  comeback: 5_000_000,
  /** транш государства, долларов на одного человека на сервере */
  tranchePerHead: 8_000,
  trancheEvery: 45,
  /** каждый следующий транш больше на столько */
  trancheGrowth: 0.02,
  soldierBase: 500,
  /** каждое взорванное здание базы отнимает у штаба эту долю прочности */
  chain: 0.12,
  /** авианалёты государств: первый и промежуток между ними, секунды */
  raidStart: 480,
  raidEvery: 70,
  maxPeople: 50,
  minPeople: 10,
  guards: 8,
};

export const trancheFor = (people: number, n: number) =>
  Math.round((people * RULES.tranchePerHead * (1 + RULES.trancheGrowth * n)) / 1000) * 1000;

export type GroupId =
  | 'tank' | 'armor' | 'light' | 'support' | 'arty' | 'aa' | 'heli' | 'plane' | 'bomber' | 'drone';

/** Лимиты оптимизации: одна машина на каждые `per` человек на сервере. */
export const GROUPS: Record<GroupId, { name: string; per: number }> = {
  tank: { name: 'Танки', per: 5 },
  armor: { name: 'Бронетехника', per: 4 },
  light: { name: 'Лёгкие и мотоциклы', per: 3 },
  support: { name: 'Снабжение и сапёры', per: 10 },
  arty: { name: 'Артиллерия', per: 10 },
  aa: { name: 'ПВО и зенитки', per: 6 },
  heli: { name: 'Вертолёты', per: 10 },
  plane: { name: 'Самолёты', per: 10 },
  bomber: { name: 'Бомбардировщики', per: 25 },
  drone: { name: 'Дроны', per: 8 },
};
export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];

/** Лимит на всю войну: 20 человек → 4 танка. */
export const serverLimit = (g: GroupId, people: number) => Math.max(2, Math.floor(people / GROUPS[g].per));
/** Лимит одной стороны: половина от общего. */
/** Лимиты на технику увеличены в 2 раза (по просьбе) */
export const teamLimit = (g: GroupId, people: number) => Math.floor(serverLimit(g, people) / 2) * 2;
