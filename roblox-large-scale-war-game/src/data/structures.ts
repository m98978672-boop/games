/** Постройки, которые ставят игроки и боты-сапёры. */
export interface StructDef {
  id: string; name: string; note: string;
  cost: number; hp: number; armor: number;
  /** одна штука на каждые `per` человек стороны-сервера; min — сколько можно всегда */
  per: number; min: number;
  w: string[];
  /** полуразмеры основания и высота */
  hx: number; hz: number; h: number;
  heal?: number; radar?: number; spawn?: boolean; mine?: boolean; solid?: boolean;
}

export const STRUCTS: StructDef[] = [
  { id: 'taa', name: 'Авто-зенитка', note: 'Сама ищет и сбивает авиацию', cost: 42000, hp: 520, armor: 25, per: 12, min: 2, w: ['aa30'], hx: 1.6, hz: 1.6, h: 3.2 },
  { id: 'tsam', name: 'Авто-ЗРК', note: 'Ракеты по самолётам, дальше зенитки', cost: 88000, hp: 520, armor: 25, per: 20, min: 1, w: ['samm'], hx: 1.8, hz: 1.8, h: 3.8 },
  { id: 'rad', name: 'Радар ПВО', note: '+35% дальности всей ПВО рядом', cost: 50000, hp: 450, armor: 20, per: 25, min: 1, w: [], hx: 1.6, hz: 1.6, h: 6, radar: 130 },
  { id: 'tmg', name: 'Пулемётная турель', note: 'Автоматически бьёт по пехоте', cost: 24000, hp: 480, armor: 40, per: 12, min: 2, w: ['mg12'], hx: 1.2, hz: 1.2, h: 2.2 },
  { id: 'tat', name: 'Противотанковая турель', note: 'Автоматически бьёт по броне', cost: 52000, hp: 700, armor: 90, per: 16, min: 1, w: ['c90'], hx: 1.6, hz: 1.6, h: 2.6 },
  { id: 'bunk', name: 'ДОТ', note: 'Крепкий бетон с пулемётом', cost: 38000, hp: 1600, armor: 180, per: 20, min: 1, w: ['mg14'], hx: 2.4, hz: 2.2, h: 2.6, solid: true },
  { id: 'rep', name: 'Ремпункт', note: 'Чинит технику и лечит бойцов', cost: 30000, hp: 600, armor: 15, per: 25, min: 1, w: [], hx: 2.4, hz: 2, h: 3, heal: 26 },
  { id: 'post', name: 'Точка высадки', note: 'Пехота появляется здесь', cost: 60000, hp: 900, armor: 30, per: 50, min: 1, w: [], hx: 2.4, hz: 2.4, h: 3.4, spawn: true },
  { id: 'store', name: 'Склад', note: 'Боты привозят сюда припасы на будущее; враг может взорвать — трофей $25 000', cost: 18000, hp: 950, armor: 45, per: 15, min: 1, w: [], hx: 3.2, hz: 2.6, h: 3.6, solid: true },
  { id: 'wall', name: 'Бетонная стена', note: 'Держит технику и снаряды', cost: 4000, hp: 1500, armor: 160, per: 4, min: 6, w: [], hx: 3, hz: 0.6, h: 3, solid: true },
  { id: 'bag', name: 'Мешки с песком', note: 'Укрытие для пехоты', cost: 2000, hp: 600, armor: 60, per: 4, min: 6, w: [], hx: 2, hz: 0.6, h: 1.3, solid: true },
  { id: 'hog', name: 'Противотанковый ёж', note: 'Не пускает машины', cost: 3000, hp: 1200, armor: 260, per: 4, min: 6, w: [], hx: 1, hz: 1, h: 1.6, solid: true },
  { id: 'mine', name: 'Мина', note: 'Взрывается под техникой', cost: 5000, hp: 40, armor: 0, per: 6, min: 4, w: [], hx: 0.5, hz: 0.5, h: 0.3, mine: true },
];
export const STR: Record<string, StructDef> = Object.fromEntries(STRUCTS.map((s) => [s.id, s]));

export const structLimit = (s: StructDef, people: number) => Math.max(s.min, Math.floor(people / s.per));

/** Здания базы. Координаты местные: z вперёд — в сторону врага. */
export interface BuildingDef {
  id: string; name: string; hp: number; armor: number;
  x: number; z: number; yaw: number; hx: number; hz: number; h: number;
}

export const BUILDINGS: BuildingDef[] = [
  { id: 'hq', name: 'Штаб', hp: 20000, armor: 120, x: 0, z: -58, yaw: 0, hx: 15, hz: 11, h: 17 },
  { id: 'plant', name: 'Завод', hp: 5200, armor: 60, x: -54, z: -26, yaw: 0, hx: 14, hz: 11, h: 10 },
  { id: 'barr', name: 'Казармы', hp: 3600, armor: 40, x: 50, z: -20, yaw: 0, hx: 11, hz: 7, h: 6 },
  { id: 'radar', name: 'Станция ПВО', hp: 2800, armor: 40, x: 56, z: -62, yaw: 0, hx: 6, hz: 6, h: 18 },
  { id: 'fuel', name: 'Склад топлива', hp: 2400, armor: 25, x: -60, z: -72, yaw: 0, hx: 9, hz: 7, h: 6 },
  { id: 'hangar', name: 'Ангар', hp: 3800, armor: 40, x: -118, z: -84, yaw: 0, hx: 12, hz: 9, h: 9 },
];
export const BLD: Record<string, BuildingDef> = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
