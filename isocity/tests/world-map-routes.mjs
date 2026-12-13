import assert from 'node:assert/strict';
import { worldMapData, mapRoutePosition, renderWorldMap, renderLocalMap } from '../src/world-map.js';
import { DEPOTS } from '../src/logistics.js';
import { CITIES, routeBiomes } from '../src/world.js';
import { CITY_SIZE, ROAD } from '../src/city.js';
import { ROUTE_SIZE } from '../src/routes.js';

class Node {
  constructor(name) { this.name = name; this.attrs = {}; this.children = []; this.events = {}; }
  setAttribute(key, value) { this.attrs[key] = String(value); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(name, handler) { this.events[name] = handler; }
}
globalThis.document = { createElementNS: (_, name) => new Node(name) };
const descendants = node => [node, ...node.children.flatMap(descendants)];
const world = worldMapData({ type: 'city', id: 0 }, {x: 0, z: 0}, CITY_SIZE, ROAD);
assert.equal(world.edges.length, CITIES.length);
for (const edge of world.edges) {
  assert.deepEqual(edge.biomes, routeBiomes(edge.edge));
  assert.equal(edge.network.junctions.length, 15);
  assert.deepEqual(edge.sites.map(site => site.id), DEPOTS.filter(site => site.remote && site.edge === edge.edge).map(site => site.id));
  for (const site of edge.sites) {
    const marker = worldMapData({type:'route',edge:edge.edge}, site.position, ROUTE_SIZE, ROAD).marker;
    const projected = mapRoutePosition(edge, site.position);
    assert.ok(Math.abs(marker.x - projected.x) < 1e-8 && Math.abs(marker.y - projected.y) < 1e-8, `местоположение на карте: ${site.id}`);
  }
}
const container = new Node('root'); let citySelected, routeSelected;
renderWorldMap(container, world, id => { citySelected = id; }, id => { routeSelected = id; }, 0);
let nodes = descendants(container);
assert.equal(nodes.filter(node => node.attrs['data-edge'] !== undefined).length, CITIES.length);
assert.equal(nodes.filter(node => node.attrs['data-biome'] !== undefined).length, CITIES.length * 5);
assert.equal(nodes.filter(node => node.attrs['data-map-site'] !== undefined).length, DEPOTS.filter(site => site.remote).length);
nodes.find(node => node.attrs['data-edge'] === '2').events.click(); assert.equal(routeSelected, 2);
nodes.find(node => node.attrs['data-city'] === '4').events.click(); assert.equal(citySelected, 4);
let prevented = false;
nodes.find(node => node.attrs['data-edge'] === '7').events.keydown({key: 'Enter', preventDefault() { prevented = true; }});
assert.equal(routeSelected, 7); assert.ok(prevented);
const edge = world.edges[0], local = new Node('root');
const route = {isRoute: true, edge: edge.edge, network: edge.network};
renderLocalMap(local, route, null, edge.sites, ROUTE_SIZE, ROAD);
assert.equal(descendants(local).filter(node => node.attrs['data-player'] === 'true').length, 0, 'на чужой трассе нет фиктивного грузовика');
renderLocalMap(local, route, edge.sites[0].position, edge.sites, ROUTE_SIZE, ROAD);
assert.equal(descendants(local).filter(node => node.attrs['data-player'] === 'true').length, 1);
console.log('Общая карта: биомы, дороги, базы, положение и выбор всех трасс проверены');
