// Схема кольца отражает реальные связи мира, не является географической картой.
import { CITIES, CITY_COUNT, neighbour, routeBiomes, routeSectionAt, BIOME_NAMES } from './world.js?v=lane-map-1';

export const BIOME_COLORS = { field: '#d3b85f', forest: '#52a86b', river: '#62b9db', mountain: '#a6a4ae', village: '#e3996c' };
export function worldMapData(location, position, size, roadWidth, destination = null) {
  const nodes = CITIES.map((name, id) => {
    const a = -Math.PI / 2 + id * Math.PI * 2 / CITY_COUNT;
    return { id, name, x: 500 + Math.cos(a) * 320, y: 350 + Math.sin(a) * 265, dx: Math.cos(a), dy: Math.sin(a), selected: destination === id };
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
  for (const edge of data.edges) {
    const { from, to } = edge;
    line(svg, from.x, from.y, to.x, to.y, { stroke: '#0d1c1b', 'stroke-width': 20, 'stroke-linecap': 'round' });
    edge.biomes.forEach((biome, i) => {
      const lerp = t => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      const a = lerp(i / edge.biomes.length), b = lerp((i + 1) / edge.biomes.length);
      line(svg, a.x, a.y, b.x, b.y, { stroke: BIOME_COLORS[biome], 'stroke-width': 8 });
    });
  }
  label(svg, 500, 328, 'ИЗОСИТИ', { 'text-anchor': 'middle', fill: '#ebd79d', 'font-size': 32, 'font-weight': 800, 'letter-spacing': 3 });
  label(svg, 500, 359, '11 городов · кольцевые трассы', { 'text-anchor': 'middle', fill: '#b5cbc2', 'font-size': 18 });
  label(svg, 500, 386, 'Выберите город для маршрута', { 'text-anchor': 'middle', fill: '#8cb6a9', 'font-size': 16 });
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
    const svg = svgEl('svg', { viewBox: '0 0 450 105', role: 'img', 'aria-label': `Трасса: участок ${section.index + 1} из ${section.total}` });
    const biomes = routeBiomes(city.edge);
    biomes.forEach((biome, i) => {
      for (let n = 0; n < 9; n++) svg.append(svgEl('rect', { x: 8 + (i * 9 + n) * 9.6, y: 35, width: 8, height: 22, rx: 2, fill: BIOME_COLORS[biome] }));
      label(svg, 8 + i * 86.4, 78, BIOME_NAMES[biome], { fill: '#d6e7db', 'font-size': 16 });
    });
    svg.append(svgEl('path', { d: `M ${12 + section.index * 9.6} 12 l -6 12 h 12 z`, fill: '#75e1f4' }));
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
