import world from '../world.json' with { type: 'json' };

export { world };
export const BASE = { id: 'base', name: 'Твоя база', x: -105, z: 85, color: '#ffb347' };
export const CITIES = world.cities.map((city) => ({ ...city, x: city.position[0], z: city.position[2] }));
export const CITY = Object.fromEntries(CITIES.map((city) => [city.id, city]));
export const RAW = {
  wood: { name: 'Дерево', price: 7, color: '#d7a36d', city: 'forest' },
  steel: { name: 'Сталь', price: 9, color: '#8bb8e8', city: 'steel' },
  plastic: { name: 'Пластик', price: 8, color: '#65d8c3', city: 'port' },
};
export const PRODUCTS = {
  crates: { name: 'Ящики', recipe: { wood: 2, plastic: 1 }, time: 8, price: 55, color: '#ffb347' },
  furniture: { name: 'Мебель', recipe: { wood: 3, steel: 2 }, time: 14, price: 125, color: '#8bb8e8' },
  electronics: { name: 'Электроника', recipe: { steel: 2, plastic: 3 }, time: 18, price: 190, color: '#a79aff' },
};
export const PRODUCT_IDS = Object.keys(PRODUCTS);
export const RAW_IDS = Object.keys(RAW);
export const TECH = [
  { id: 'warehouse1', name: 'Склад I', cost: 220, needs: [], text: '+40 сырья и +20 товаров', icon: '▤' },
  { id: 'furniture', name: 'Мебель', cost: 300, needs: ['warehouse1'], text: 'Открывает линию мебели', icon: '▧' },
  { id: 'electronics', name: 'Электроника', cost: 600, needs: ['furniture'], text: 'Открывает линию электроники', icon: '▦' },
  { id: 'automation', name: 'Автопроизводство', cost: 650, needs: ['furniture'], text: 'Линии сами ставят товары в очередь', icon: '⚙' },
  { id: 'production2', name: 'Скорость линий', cost: 550, needs: ['automation'], text: 'Производство на 25% быстрее', icon: 'ϟ' },
  { id: 'autoSupply', name: 'Автозакупка', cost: 700, needs: ['automation', 'fleet2'], text: 'Сырьё закупается автоматически', icon: '↻' },
  { id: 'fleet2', name: 'Второй грузовик', cost: 450, needs: ['warehouse1'], text: 'Второй грузовик и параллельные рейсы', icon: '▰' },
  { id: 'fleet3', name: 'Третий грузовик', cost: 900, needs: ['fleet2'], text: 'Третий грузовик и ещё больше рейсов', icon: '▰' },
  { id: 'speed1', name: 'Мощный мотор', cost: 400, needs: ['fleet2'], text: 'Грузовики на 25% быстрее', icon: '➤' },
  { id: 'capacity1', name: 'Большой кузов', cost: 450, needs: ['fleet2'], text: 'Грузоподъёмность 24 единицы', icon: '▣' },
  { id: 'warehouse2', name: 'Склад II', cost: 650, needs: ['warehouse1'], text: '+80 сырья и +40 товаров', icon: '▤' },
  { id: 'expansion', name: 'Расширение базы', cost: 1100, needs: ['warehouse2'], text: '+60 сырья и +30 товаров', icon: '⌂' },
  { id: 'market1', name: 'Маркетплейс', cost: 350, needs: ['warehouse2'], text: 'Интернет-заказы оплачиваются на 10% выше', icon: '◎' },
  { id: 'officeRemote', name: 'Удалённый офис', cost: 300, needs: ['market1'], text: 'Офисные продажи на 10% выгоднее', icon: '⌁' },
  { id: 'contracts', name: 'Премиум-контракты', cost: 800, needs: ['market1', 'electronics'], text: 'Крупные заказы и премиальная оплата', icon: '★' },
  { id: 'logistics', name: 'Логистический штаб', cost: 1800, needs: ['fleet3', 'expansion', 'contracts'], text: '+15% ко всем продажам', icon: '♜' },
];
export const TECH_BY_ID = Object.fromEntries(TECH.map((item) => [item.id, item]));

export const CHAPTERS = [
  { name: 'Первый рейс', subtitle: 'Ящики уже на складе. Отправь их в Центральный.', reward: 180, goals: [{ type: 'deliver', target: 2, city: 'hub', label: 'Доставь 2 заказа в Центральный' }, { type: 'produce', target: 3, label: 'Произведи 3 товара' }] },
  { name: 'Склад и сырьё', subtitle: 'Расширь склад и наладь поставки.', reward: 260, goals: [{ type: 'tech', id: 'warehouse1', label: 'Купи «Склад I»' }, { type: 'supply', target: 2, label: 'Получи 2 поставки сырья' }, { type: 'produce', target: 6, label: 'Произведи 6 товаров' }] },
  { name: 'Новый маршрут', subtitle: 'Лесной и Стальград ждут твои грузы.', reward: 420, goals: [{ type: 'deliver', target: 3, city: 'forest', label: 'Доставь 3 заказа в Лесной' }, { type: 'deliver', target: 2, city: 'steel', label: 'Доставь 2 заказа в Стальград' }, { type: 'tech', id: 'fleet2', label: 'Купи второй грузовик' }] },
  { name: 'Мебельный цех', subtitle: 'Открой мебель и отправь её в Солнечный.', reward: 520, goals: [{ type: 'tech', id: 'furniture', label: 'Открой линию мебели' }, { type: 'produce', product: 'furniture', target: 5, label: 'Произведи 5 единиц мебели' }, { type: 'deliver', target: 3, city: 'sun', label: 'Доставь 3 заказа в Солнечный' }] },
  { name: 'Портовый контракт', subtitle: 'Наладь пластик и большие поставки.', reward: 650, goals: [{ type: 'deliver', target: 4, city: 'port', label: 'Доставь 4 заказа в Портовый' }, { type: 'supply', target: 3, label: 'Получи 3 поставки сырья' }, { type: 'tech', id: 'capacity1', label: 'Купи большой кузов' }] },
  { name: 'Электроника', subtitle: 'Новый продукт открывает дорогие контракты.', reward: 780, goals: [{ type: 'tech', id: 'electronics', label: 'Открой электронику' }, { type: 'produce', product: 'electronics', target: 4, label: 'Произведи 4 единицы электроники' }, { type: 'deliver', target: 3, city: 'hub', label: 'Доставь 3 заказа в Центральный' }] },
  { name: 'Автоматизация', subtitle: 'Пусть линии работают, пока грузовики в пути.', reward: 900, goals: [{ type: 'tech', id: 'automation', label: 'Купи автопроизводство' }, { type: 'produce', target: 12, label: 'Произведи 12 товаров' }, { type: 'deliver', target: 4, label: 'Доставь 4 интернет-заказа' }] },
  { name: 'Третий грузовик', subtitle: 'Три рейса одновременно — три источника дохода.', reward: 1050, goals: [{ type: 'tech', id: 'fleet3', label: 'Купи третий грузовик' }, { type: 'deliver', target: 5, label: 'Доставь 5 интернет-заказов' }, { type: 'tech', id: 'warehouse2', label: 'Купи «Склад II»' }] },
  { name: 'Междугородняя сеть', subtitle: 'Соедини все шесть городов регулярными рейсами.', reward: 1250, goals: [{ type: 'cities', target: 6, label: 'Доставь хотя бы по одному заказу во все 6 городов' }, { type: 'deliver', target: 6, label: 'Доставь 6 интернет-заказов' }, { type: 'tech', id: 'market1', label: 'Купи маркетплейс' }] },
  { name: 'Премиум-контракты', subtitle: 'Крупные партии дают большую прибыль.', reward: 1450, goals: [{ type: 'tech', id: 'contracts', label: 'Открой премиум-контракты' }, { type: 'deliver', target: 5, label: 'Доставь 5 интернет-заказов' }, { type: 'produce', target: 15, label: 'Произведи 15 товаров' }] },
  { name: 'Логистический штаб', subtitle: 'Собери финальную инфраструктуру компании.', reward: 1800, goals: [{ type: 'tech', id: 'expansion', label: 'Расширь базу' }, { type: 'tech', id: 'logistics', label: 'Построй логистический штаб' }, { type: 'deliver', target: 6, label: 'Доставь 6 интернет-заказов' }] },
  { name: 'Большой финал', subtitle: 'Последняя серия рейсов и итог компании.', reward: 3000, goals: [{ type: 'deliver', target: 8, label: 'Доставь 8 интернет-заказов' }, { type: 'produce', target: 20, label: 'Произведи 20 товаров' }, { type: 'time', target: 3600, label: 'Проведи в активной игре не меньше 60 минут' }] },
];

const start = [[-71, 85], [-53, 85], [0, 85]];
const routes = {
  hub: [...start, [0, 0], [0, 32]],
  forest: [...start, [0, 0], [-175, 0], [-175, -110], [-400, -110], [-400, -175]],
  steel: [...start, [0, 0], [0, -350]],
  port: [...start, [0, 0], [0, -285], [420, -285], [420, -120]],
  sun: [...start, [0, 0], [420, 0], [420, 260], [350, 260]],
  east: [...start, [0, 260], [-365, 260]],
};
export function routeTo(city, truck = 0) { const route = (routes[city] || routes.hub).map(([x, z]) => ({ x, z })); if (truck > 0) { const lane = 85 - truck * 13; route.splice(0, 3, { x: -71, z: lane }, { x: -53, z: lane }, { x: -53, z: 85 }, { x: 0, z: 85 }); } return route; }
export function routeLength(city, truck = 0) { const route = routeTo(city, truck); return route.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - route[i].x, point.z - route[i].z), 0); }
export const ROAD_LINKS = [
  ['forest', 'steel', [[-400, -175], [-400, -110], [-175, -110], [-175, 0], [0, 0], [0, -350]]],
  ['steel', 'port', [[0, -350], [0, -285], [420, -285], [420, -120]]],
  ['port', 'sun', [[420, -120], [420, 260], [350, 260]]],
  ['sun', 'east', [[350, 260], [-365, 260]]],
  ['east', 'forest', [[-365, 260], [-420, 260], [-420, -110], [-400, -110], [-400, -175]]],
  ['hub', 'sun', [[0, 32], [0, 0], [420, 0], [420, 260], [350, 260]]],
  ['hub', 'east', [[0, 32], [0, 0], [0, 260], [-365, 260]]],
];
