// Каталог транспорта: 35 типов кузова x 20 марок = 700 моделей.
export type CargoClass = "box" | "flat" | "fridge" | "bulk" | "tank" | "cont" | "cars" | "heavy";

export const CLASS_NAME: Record<CargoClass, string> = {
  box: "Фургон",
  flat: "Платформа",
  fridge: "Рефрижератор",
  bulk: "Сыпучие",
  tank: "Цистерна",
  cont: "Контейнер",
  cars: "Автовоз",
  heavy: "Негабарит",
};

export interface Body {
  id: string;
  name: string;
  cls: CargoClass;
  tier: number;
  cap: number; // тонны
  l: number; // длина кузова машины (м), без прицепа
  w: number;
  h: number;
  r: number; // радиус колеса
  axles: number;
  trailer?: number; // длина прицепа
  kmh: number;
}

const b = (
  id: string, name: string, cls: CargoClass, tier: number, cap: number,
  l: number, w: number, h: number, r: number, axles: number, kmh: number, trailer?: number,
): Body => ({ id, name, cls, tier, cap, l, w, h, r, axles, kmh, trailer });

export const BODIES: Body[] = [
  b("moto", "Мотогрузовик", "box", 1, 0.4, 3.2, 1.5, 1.9, 0.3, 2, 65),
  b("pickup", "Пикап", "flat", 1, 0.8, 5, 1.9, 1.8, 0.38, 2, 120),
  b("caddy", "Каблучок", "box", 1, 0.7, 4.2, 1.8, 1.9, 0.33, 2, 115),
  b("minivan", "Минивэн", "box", 1, 1, 4.8, 1.9, 2, 0.35, 2, 120),
  b("van", "Цельнометаллический фургон", "box", 1, 1.6, 5.8, 2.05, 2.6, 0.38, 2, 115),
  b("flat_s", "Лёгкий бортовой", "flat", 1, 1.8, 6, 2.1, 2.3, 0.38, 2, 105),
  b("fridge_s", "Лёгкий рефрижератор", "fridge", 2, 1.7, 6, 2.1, 2.7, 0.38, 2, 105),
  b("bread", "Хлебный фургон", "box", 1, 1.9, 6, 2.1, 2.6, 0.38, 2, 100),
  b("post", "Почтовый фургон", "box", 2, 2.6, 6.6, 2.2, 2.9, 0.42, 2, 100),
  b("box_m", "Среднетоннажный фургон", "box", 2, 5, 8, 2.4, 3.4, 0.46, 2, 95),
  b("fridge_m", "Средний рефрижератор", "fridge", 3, 5, 8, 2.4, 3.4, 0.46, 2, 95),
  b("flat_m", "Средний бортовой", "flat", 2, 5.5, 8.2, 2.4, 2.8, 0.46, 2, 95),
  b("tent", "Тентованный грузовик", "box", 3, 7, 8.8, 2.45, 3.4, 0.48, 3, 92),
  b("dump_s", "Малый самосвал", "bulk", 2, 4, 6.4, 2.3, 2.7, 0.46, 2, 90),
  b("dump_m", "Трёхосный самосвал", "bulk", 3, 12, 8, 2.5, 3.1, 0.52, 3, 88),
  b("dump_xl", "Карьерный самосвал", "bulk", 6, 45, 8.8, 3.5, 4.2, 0.95, 2, 62),
  b("mixer", "Бетономешалка", "bulk", 4, 14, 8.6, 2.5, 3.6, 0.52, 4, 80),
  b("milk", "Молоковоз", "tank", 2, 4.5, 7.4, 2.4, 2.8, 0.46, 2, 92),
  b("fuel", "Топливозаправщик", "tank", 3, 9, 8.6, 2.5, 3, 0.5, 3, 88),
  b("gas", "Газовоз", "tank", 4, 11, 9, 2.5, 3.2, 0.5, 3, 85),
  b("garbage", "Мусоровоз", "bulk", 3, 8, 8.2, 2.5, 3.3, 0.5, 3, 82),
  b("crane", "Кран-манипулятор", "flat", 4, 10, 9, 2.5, 3.1, 0.5, 3, 85),
  b("tow", "Эвакуатор", "cars", 2, 3.5, 7.8, 2.35, 2.6, 0.44, 2, 100),
  b("log", "Сортиментовоз", "flat", 4, 13, 9.2, 2.5, 3.4, 0.54, 3, 82),
  b("grain", "Зерновоз", "bulk", 4, 15, 9.2, 2.5, 3.3, 0.52, 3, 86),
  b("cont_r", "Контейнеровоз", "cont", 4, 16, 9.4, 2.5, 3.6, 0.52, 3, 86),
  b("semi_tent", "Тягач с тентом", "box", 5, 21, 6, 2.5, 3.7, 0.52, 3, 95, 12.4),
  b("semi_fridge", "Тягач с рефрижератором", "fridge", 5, 21, 6, 2.5, 3.7, 0.52, 3, 95, 12.4),
  b("semi_tank", "Тягач с цистерной", "tank", 6, 26, 6, 2.5, 3.5, 0.52, 3, 90, 11.6),
  b("semi_cont", "Тягач-контейнеровоз", "cont", 5, 27, 6, 2.5, 3.7, 0.52, 3, 92, 12.4),
  b("semi_cars", "Тягач-автовоз", "cars", 5, 18, 6, 2.5, 3.8, 0.5, 3, 90, 12.8),
  b("semi_log", "Тягач-лесовоз", "flat", 6, 28, 6.2, 2.5, 3.6, 0.54, 3, 85, 12),
  b("semi_dump", "Тягач с самосвальным прицепом", "bulk", 6, 30, 6.2, 2.5, 3.5, 0.54, 3, 86, 9.4),
  b("semi_low", "Тягач с низкорамником", "heavy", 7, 42, 6.6, 2.6, 3.6, 0.56, 3, 78, 12.8),
  b("semi_mod", "Модульный тяжеловоз", "heavy", 8, 90, 7.2, 2.8, 3.8, 0.6, 4, 62, 16),
];

export interface Brand {
  name: string;
  c: [number, number, number]; // основные цвета
  a: number; // акцент
  cab: number; // 0 плоская, 1 с обтекателем, 2 капотная, 3 ступенчатая, 4 двойная
  stripe: number; // 0..3
  grille: number; // 0..3
  roof: number; // 0 ничего, 1 фары, 2 трубы, 3 маячок, 4 рейлинг
  price: number;
  power: number;
  cap: number;
  eco: number; // расход, меньше - лучше
}

const m = (
  name: string, c: [number, number, number], a: number, cab: number, stripe: number, grille: number, roof: number,
  price: number, power: number, cap: number, eco: number,
): Brand => ({ name, c, a, cab, stripe, grille, roof, price, power, cap, eco });

export const BRANDS: Brand[] = [
  m("Бурлак", [0x3f7d6b, 0xd9d2c0, 0xb5482e], 0xe8d9a8, 0, 0, 0, 0, 0.8, 0.86, 0.95, 1.12),
  m("Кедр", [0x56713a, 0x8a6b43, 0xd6cba6], 0xd6cba6, 2, 1, 1, 0, 0.84, 0.9, 1, 1.1),
  m("Вектор", [0xe5e8e6, 0x2f6ea3, 0x4a4f55], 0x2f6ea3, 1, 2, 2, 0, 0.95, 1.02, 0.98, 0.96),
  m("Зубр", [0x7a3a26, 0x4b5a4a, 0xa88b5b], 0xd9a441, 2, 0, 3, 2, 1.02, 1.05, 1.14, 1.16),
  m("Норд", [0x2d5f8b, 0xe8ecec, 0x8fb3c4], 0xf0f0ea, 1, 3, 2, 1, 1.14, 1.1, 1.02, 0.92),
  m("Ладья", [0xc9483b, 0xf1e9da, 0x2c7a78], 0xf1e9da, 0, 1, 1, 4, 0.9, 0.95, 1, 1),
  m("Молот", [0xd98e2b, 0x34383c, 0x9c9d98], 0x24282b, 3, 2, 3, 3, 1.08, 1.08, 1.16, 1.14),
  m("Степняк", [0xd6b45a, 0x6d8f4e, 0xe6dcc0], 0x7a4a2a, 0, 3, 0, 1, 0.86, 0.92, 1.04, 1.04),
  m("Гранит", [0x6b7278, 0x9a3f35, 0xc7c9c4], 0xe0b23c, 3, 0, 1, 2, 1.1, 1.06, 1.2, 1.12),
  m("Полюс", [0xdfe7ea, 0x3d8fae, 0xe0662f], 0xe0662f, 1, 1, 0, 3, 1.18, 1.12, 1, 0.94),
  m("Буран", [0x2a4a5e, 0xc7d4d8, 0xcf3f3a], 0xcf3f3a, 4, 2, 1, 1, 1.12, 1.16, 0.96, 1.02),
  m("Искра", [0xe2523a, 0xf4c542, 0x3a3f44], 0xf7f3e8, 0, 2, 2, 0, 0.92, 1.04, 0.9, 0.86),
  m("Атлас", [0x24505a, 0xb9a98a, 0xe9e4d8], 0xe8a13a, 3, 3, 2, 4, 1.24, 1.14, 1.12, 1),
  m("Компас", [0x4f8fb5, 0xf0eee6, 0x2f3a40], 0xf6d04d, 4, 0, 0, 4, 1.04, 1, 1.04, 0.98),
  m("Вихрь", [0xf0b429, 0x1f6f78, 0xf2f2ee], 0x2b2f33, 1, 0, 3, 0, 1.2, 1.25, 0.92, 0.96),
  m("Мамонт", [0x6a4a3a, 0x8c9a5b, 0xb9c0c0], 0xf0e6cc, 2, 3, 2, 3, 1.28, 1.1, 1.28, 1.2),
  m("Рубеж", [0x55603f, 0x9a8f6a, 0x3a4048], 0xc9c2a4, 4, 1, 3, 2, 1.16, 1.12, 1.15, 1.1),
  m("Сокол", [0xf2f0ea, 0xb8322c, 0x31506e], 0xb8322c, 2, 2, 0, 1, 1.32, 1.28, 1, 0.94),
  m("Орбита", [0xcfd6d6, 0x2f8f83, 0xe67f3c], 0x23373b, 3, 1, 0, 0, 1.45, 1.22, 1.1, 0.78),
  m("Титан", [0x23282c, 0xc0392f, 0xd8c28a], 0xd8b04a, 1, 3, 1, 2, 1.7, 1.35, 1.3, 1),
];

export interface Model {
  id: number;
  body: Body;
  brand: Brand;
  name: string;
  code: string;
  price: number;
  cap: number;
  kmh: number;
  accel: number;
  tank: number; // литры
  use: number; // литров на км (игровых)
  level: number;
  color: number;
}

const LEVELS = [1, 1, 2, 3, 5, 7, 9, 12, 15];
const nice = (v: number) => {
  const p = Math.pow(10, Math.max(2, Math.floor(Math.log10(v)) - 2));
  return Math.round(v / p) * p;
};

export const MODELS: Model[] = BODIES.flatMap((body, bi) =>
  BRANDS.map((brand, ri) => {
    const cap = Math.round(body.cap * brand.cap * 10) / 10;
    const code = `${brand.name[0]}${(bi + 1) * 100 + ri * 3 + 10}`;
    return {
      id: bi * BRANDS.length + ri,
      body,
      brand,
      code,
      name: `${brand.name} ${code}`,
      price: nice((8000 + 30000 * Math.pow(body.cap, 1.1)) * brand.price),
      cap,
      kmh: Math.round(body.kmh * (0.8 + brand.power * 0.2)),
      accel: Math.round((9 / (1 + Math.pow(body.cap, 0.45) * 0.42)) * brand.power * 10) / 10,
      tank: Math.round(30 + Math.pow(body.cap, 0.75) * 14),
      use: Math.round((3 + Math.pow(body.cap, 0.7) * 1.5) * brand.eco * 10) / 10,
      level: LEVELS[body.tier] + (brand.price > 1.25 ? 1 : 0),
      color: brand.c[bi % 3],
    };
  }),
);

export const STARTER_MODEL = MODELS.findIndex((x) => x.body.id === "caddy"); // «Бурлак», каблучок
export const totalLength = (x: Model) => x.body.l + (x.body.trailer ? x.body.trailer - 0.6 : 0);

// ---------- легковой трафик (не продаётся в автосалоне) ----------
// Все 700 моделей выше — грузовые. Для городского трафика нужен другой
// состав: легковые машины, автобусы и лишь часть грузовиков. Архетипы ниже
// строятся в vehicles.ts (buildPassengerVehicle), индекс в общем списке
// машин = MODELS.length + индекс в PASSENGER_MODELS.
export type TrafficKind = "car" | "utility" | "truck";

export interface PassengerArch {
  id: string;
  name: string;
  kind: "car" | "utility";
  l: number;
  w: number;
  h: number;
  r: number;
  kmh: number;
  accel: number; // м/с^2
  brake: number; // м/с^2
  colors: number[];
}

const CAR_COLORS = [0xf2f2f0, 0xc7ccd1, 0x70767e, 0x1d2024, 0x263f5c, 0x2f6db3, 0xb3322c, 0x671e26, 0x2e5d46, 0xcbbfa5, 0xd97b2f];
export const TAXI_COLOR = 0xf5c21e;

const pa = (
  id: string, name: string, kind: "car" | "utility", l: number, w: number, h: number, r: number, kmh: number, accel: number, brake: number, colors: number[],
): PassengerArch => ({ id, name, kind, l, w, h, r, kmh, accel, brake, colors });

export const PASSENGER_ARCH: PassengerArch[] = [
  pa("sedan", "Седан", "car", 4.6, 1.8, 1.42, 0.33, 170, 3.4, 6, [...CAR_COLORS, TAXI_COLOR]),
  pa("hatch", "Хэтчбек", "car", 4.25, 1.8, 1.5, 0.33, 165, 3.4, 6, [...CAR_COLORS, TAXI_COLOR]),
  pa("wagon", "Универсал", "car", 4.8, 1.85, 1.52, 0.34, 165, 3.2, 6, CAR_COLORS.slice(0, 10)),
  pa("coupe", "Купе", "car", 4.35, 1.85, 1.28, 0.34, 190, 3.9, 6.5, [0x1d2024, 0xb3322c, 0xf2f2f0, 0xc7ccd1, 0x2f6db3, 0xd97b2f, 0x2e5d46, 0x671e26]),
  pa("suv", "Внедорожник", "car", 4.7, 1.95, 1.78, 0.39, 175, 3.0, 6, CAR_COLORS),
  pa("cross", "Кроссовер", "car", 4.45, 1.9, 1.62, 0.37, 175, 3.2, 6, CAR_COLORS),
  pa("minivan", "Минивэн", "car", 4.95, 1.95, 1.98, 0.36, 160, 2.7, 5.5, CAR_COLORS.slice(0, 9)),
  pa("pickupP", "Пикап", "car", 5.05, 1.95, 1.82, 0.38, 170, 2.9, 5.5, CAR_COLORS.slice(0, 9)),
  pa("vanP", "Пассажирский фургон", "utility", 5.6, 2.0, 2.05, 0.38, 150, 2.2, 5, [0xf2f2f0, 0x70767e, 0xcbbfa5, 0x2f6db3, 0x263f5c, 0x2e5d46, 0xb3322c]),
  pa("bus", "Городской автобус", "utility", 11, 2.5, 3.0, 0.5, 110, 1.7, 4.5, [0xf5c21e, 0x2f6db3, 0xf2f2f0, 0x3f9160, 0xb3322c, 0xd97b2f]),
  pa("coach", "Междугородний автобус", "utility", 12, 2.55, 3.25, 0.52, 125, 1.9, 4.5, [0xf2f2f0, 0x9fb4c4, 0x2f5d8a, 0xc7ccd1, 0x4a6b4f]),
];

export interface PassengerModel {
  arch: PassengerArch;
  color: number;
  taxi: boolean;
}

export const PASSENGER_MODELS: PassengerModel[] = PASSENGER_ARCH.flatMap((arch) =>
  arch.colors.map((color) => ({ arch, color, taxi: color === TAXI_COLOR && (arch.id === "sedan" || arch.id === "hatch") })),
);

/** Смещение легковых моделей в общем списке: индекс >= этого — не грузовик */
export const PASSENGER_OFFSET = MODELS.length;

export interface TrafficSpec {
  len: number; // полная длина с прицепом, м
  w: number;
  r: number; // радиус колеса
  kmh: number;
  kind: TrafficKind;
  accel: number;
  brake: number;
}

/** Единые ходовые характеристики любой машины из трафика (грузовик или легковая) */
export function trafficSpec(model: number): TrafficSpec {
  if (model < MODELS.length) {
    const m = MODELS[model];
    return {
      len: totalLength(m),
      w: m.body.w,
      r: m.body.r,
      kmh: m.kmh,
      kind: "truck",
      accel: Math.max(0.9, Math.min(2.0, 2.2 - m.body.cap * 0.012 - (m.body.trailer ? 0.25 : 0))),
      brake: Math.max(3, 4.6 - m.body.cap * 0.015),
    };
  }
  const p = PASSENGER_MODELS[model - PASSENGER_OFFSET];
  return { len: p.arch.l, w: p.arch.w, r: p.arch.r, kmh: p.arch.kmh, kind: p.arch.kind, accel: p.arch.accel, brake: p.arch.brake };
}
