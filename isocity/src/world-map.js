// Города расположены неравномерно; трассы по-прежнему соединяют соседей кольца.
import { ruralSitePosition, RURAL_SPAN } from './rural.js?v=rural-network-2';
import { CITIES, CITY_COUNT, neighbour, routeBiomes, routeSectionAt, BIOME_NAMES } from './world.js?v=rural-network-2';

export const BIOME_COLORS = { field: '#d3b85f', forest: '#52a86b', river: '#62b9db', mountain: '#a6a4ae', village: '#e3996c' };
export function worldMapData(location, position, size, roadWidth, destination = null) {
  const positions = [[435, 82], [650, 110], [843, 185], [680, 310], [852, 505], [654, 606], [495, 490], [338, 615], [164, 505], [300, 290], [225, 170]];
  const nodes = CITIES.map((name, id) => {
    const [x, y] = positions[id];
    const dx = x - 500, dy = y - 350, length = Math.hypot(dx, dy);
    return { id, name, x, y, dx: dx / length, dy: dy / length, selected: destination === id };
  });
  const edges = nodes.map((from, edge) => ({ edge, from, to: nodes[neighbour(edge, 1)], biomes: routeBiomes(edge) }));
  let marker;
  if (location.type === 'route') {
    const edge = edges[location.edge];
    const half = (size - roadWidth) / 2;
    const t = Math.max(0, Math.min(1, (position.x + half) / (2 * half)));
    marker = { x: edge.from.x + (edge.to.x - edge.from.x) * t, y: edge.from.y + (edge.to.y - edge.from.y) * t, t };
  } else marker = { x: nodes[location.id].x, y: nodes[location.id].y };
  return { nodes, edges, marker };
}
const NS = 'http://www.w3.org/2000/svg';
function svgEl(name, attrs = {}, text) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}
function line(root, x1, y1, x2, y2, attrs = {}) { root.append(svgEl('line', { x1, y1, x2, y2, ...attrs })); }
function label(root, x, y, text, attrs = {}) { root.append(svgEl('text', { x, y, ...attrs }, text)); }
export function renderWorldMap(container, data, onChoose) {
  const svg = svgEl('svg', { viewBox: '0 0 1000 700', role: 'group', 'aria-label': 'Карта всех одиннадцати городов и соединяющих трасс' });
  svg.append(svgEl('rect', { x: 0, y: 0, width: 1000, height: 700, rx: 20, fill: '#162d2a' }));
  // На карте показаны территории между разбросанными городами, а не идеальный круг.
  svg.append(svgEl('path', { d: 'M 45 430 Q 90 245 260 230 T 425 385 Q 330 545 45 570 Z', fill: '#214936', opacity: 0.7 }));
  svg.append(svgEl('path', { d: 'M 560 205 Q 690 125 932 235 L 965 420 Q 795 445 655 370 Z', fill: '#42573a', opacity: 0.6 }));
  svg.append(svgEl('path', { d: 'M 470 35 Q 385 190 515 325 T 565 670', fill: 'none', stroke: '#46889a', 'stroke-width': 11, opacity: 0.45 }));
  for (const edge of data.edges) {
    const { from, to } = edge;
    line(svg, from.x, from.y, to.x, to.y, { stroke: '#0d1c1b', 'stroke-width': 20, 'stroke-linecap': 'round' });
    edge.biomes.forEach((biome, i) => {
      const lerp = t => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      const a = lerp(i / edge.biomes.length), b = lerp((i + 1) / edge.biomes.length);
      line(svg, a.x, a.y, b.x, b.y, { stroke: BIOME_COLORS[biome], 'stroke-width': 8 });
    });
  }
  for (const node of data.nodes) {
    const g = svgEl('g', { role: 'button', tabindex: 0, 'aria-label': `${node.name}: выбрать маршрут`, class: 'map-city', 'data-city': node.id });
    g.append(svgEl('circle', { cx: node.x, cy: node.y, r: 13, fill: node.selected ? '#f1bf60' : '#d9eee3', stroke: '#17362d', 'stroke-width': 4 }));
    const anchor = Math.abs(node.dx) < 0.2 ? 'middle' : node.dx > 0 ? 'start' : 'end';
    const tx = node.x + (anchor === 'middle' ? 0 : node.dx > 0 ? 22 : -22);
    const ty = node.y + (anchor === 'middle' ? node.dy > 0 ? 34 : -22 : 6);
    label(g, tx, ty, node.name, { 'text-anchor': anchor, fill: '#f2f2e8', 'font-size': 19, 'font-weight': 650 });
    g.addEventListener('click', () => onChoose(node.id));
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChoose(node.id); } });
    svg.append(g);
  }
  const { x, y } = data.marker;
  svg.append(svgEl('circle', { cx: x, cy: y, r: 18, fill: 'none', stroke: '#76e0f2', 'stroke-width': 4, 'pointer-events': 'none' }));
  svg.append(svgEl('circle', { cx: x, cy: y, r: 5, fill: '#76e0f2', 'pointer-events': 'none' }));
  container.replaceChildren(svg);
}
export function renderLocalMap(container, city, position, sites, size, roadWidth) {
  if (city.isRoute) {
    const section = routeSectionAt(city.edge, position.x, size, roadWidth);
    const svg = svgEl('svg', { viewBox: '0 0 450 150', role: 'img', 'aria-label': `Трасса и окружающие дороги: участок ${section.index + 1} из ${section.total}` });
    const biomes = routeBiomes(city.edge), network = city.network;
    const projectX = x => 8 + Math.max(0, Math.min(1, (x + (size - roadWidth) / 2) / (size - roadWidth))) * 432;
    const projectZ = z => 65 + Math.max(-1, Math.min(1, (z - network.gateZ) / RURAL_SPAN)) * 37;
    line(svg, projectX(network.xs[0]), 28, projectX(network.xs.at(-1)), 28, { stroke: '#dfd0a8', 'stroke-width': 3 });
    line(svg, projectX(network.xs[0]), 102, projectX(network.xs.at(-1)), 102, { stroke: '#dfd0a8', 'stroke-width': 3 });
    for (const x of network.xs) line(svg, projectX(x), 28, projectX(x), 102, { stroke: '#dfd0a8', 'stroke-width': 2 });
    biomes.forEach((biome, i) => {
      for (let n = 0; n < 9; n++) svg.append(svgEl('rect', { x: 8 + (i * 9 + n) * 9.6, y: 57, width: 8, height: 16, rx: 2, fill: BIOME_COLORS[biome] }));
      label(svg, 8 + i * 86.4, 133, BIOME_NAMES[biome], { fill: '#d6e7db', 'font-size': 14 });
    });
    for (const site of sites) {
      const p = ruralSitePosition(site, network);
      const dot = svgEl('circle', { cx: projectX(p.x), cy: projectZ(p.z), r: 4, fill: '#ffd45b', stroke: '#433a27', 'stroke-width': 1 });
      dot.append(svgEl('title', {}, site.name)); svg.append(dot);
    }
    svg.append(svgEl('circle', { cx: projectX(position.x), cy: projectZ(position.z), r: 5, fill: '#75e1f4', stroke: '#102b2a', 'stroke-width': 1.5 }));
    container.replaceChildren(svg); return;
  }
  const svg = svgEl('svg', { viewBox: '0 0 260 260', role: 'img', 'aria-label': `Схема улиц города ${CITIES[city.id]}` });
  svg.append(svgEl('rect', { x: 0, y: 0, width: 260, height: 260, rx: 8, fill: '#3c694e' }));
  const project = x => (x + size / 2) / size * 240 + 10;
  for (const r of city.roadX) line(svg, project(r), 8, project(r), 252, { stroke: '#1e3331', 'stroke-width': 5 });
  for (const r of city.roadZ) line(svg, 8, project(r), 252, project(r), { stroke: '#1e3331', 'stroke-width': 5 });
  for (const site of sites) {
    const dot = svgEl('circle', { cx: project(city.roadX[site.i]), cy: project(city.roadZ[site.j]), r: 3.8, fill: site.id === 'service' ? '#81e4a1' : site.id === 'dealer' ? '#68d6ed' : '#e7c768' });
    dot.append(svgEl('title', {}, site.name)); svg.append(dot);
  }
  svg.append(svgEl('circle', { cx: project(position.x), cy: project(position.z), r: 6, fill: '#74e6f5', stroke: '#102b2a', 'stroke-width': 2 }));
  container.replaceChildren(svg);
}
