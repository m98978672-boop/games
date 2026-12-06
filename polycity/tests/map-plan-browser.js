// Browser-only geometry test for the conceptual SVG. It checks the diagram,
// not in-game terrain or whether a 3D vehicle can traverse the eventual map.
export function verifyMapPlan(doc = document) {
  const fail = message => { throw new Error(message); };
  const get = id => doc.getElementById(id) || fail(`Missing ${id}`);
  const islands = ['west-island', 'east-island', 'west-islet', 'east-islet'].map(get);
  const river = get('forest-river'), lake = get('forest-lake');
  const roads = [...doc.querySelectorAll('#roads path')];
  const bridges = [...doc.querySelectorAll('#bridges path')];
  if (bridges.length !== 9 || roads.length === 0) fail('Expected nine bridges and roads');
  const land = point => islands.some(island => island.isPointInFill(point)) &&
    !river.isPointInStroke(point) && !lake.isPointInFill(point);
  const endpoints = [[0, 1], [0, 1], [0, 1], [0, 1], [0, 0], [0, 0], [0, 0], [2, 0], [1, 3]];
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i], length = b.getTotalLength();
    const a = b.getPointAtLength(0), z = b.getPointAtLength(length), middle = b.getPointAtLength(length / 2);
    if (b.id !== `bridge-${i + 1}` || !islands[endpoints[i][0]].isPointInFill(a) ||
        !islands[endpoints[i][1]].isPointInFill(z) || !land(a) || !land(z) || land(middle))
      fail(`Bridge ${i + 1} must join the specified banks over water`);
    if (i >= 4 && i <= 6 && !river.isPointInStroke(middle)) fail(`Bridge ${i + 1} must cross the forest river`);
    if (!roads.some(road => road.isPointInStroke(a)) || !roads.some(road => road.isPointInStroke(z)))
      fail(`Bridge ${i + 1} has a disconnected approach`);
    if (Math.abs(a.y - z.y) > 0.01 || a.x >= z.x) fail(`Bridge ${i + 1} is not aligned with its approach`);
    // Sample across the full 16-unit deck, not just its centreline. Both
    // ends must sit on land and every point of water must lie under the deck.
    for (let dy = -7; dy <= 7; dy++) {
      const start = new DOMPoint(a.x + .1, a.y + dy), end = new DOMPoint(z.x - .1, z.y + dy);
      if (!land(start) || !land(end)) fail(`Bridge ${i + 1} has an unsupported edge at y=${a.y + dy}`);
      for (let x = a.x; x <= z.x; x += .5) {
        const p = new DOMPoint(x, a.y + dy);
        if (!land(p) && !b.isPointInStroke(p)) fail(`Bridge ${i + 1} leaves water uncovered`);
      }
    }
    // Avoid long decks painted over solid ground: measured at the centreline.
    let firstWater = null, lastWater = null;
    for (let x = a.x; x <= z.x; x += .25) {
      if (!land(new DOMPoint(x, a.y))) { if (firstWater === null) firstWater = x; lastWater = x; }
    }
    if (firstWater === null || firstWater - a.x > 16 || z.x - lastWater > 16)
      fail(`Bridge ${i + 1} extends too far over land`);
  }
  // Sample centrelines to catch water crossings without an explicit deck.
  for (const road of roads) {
    const length = road.getTotalLength();
    for (let t = 0; t <= length; t += 1) {
      const p = road.getPointAtLength(t);
      if (!land(p) && !bridges.some(b => b.isPointInStroke(p))) fail(`Unbridged water at ${p.x}, ${p.y}`);
    }
  }
  // Building footprints are individual shapes, on land and outside forests,
  // waterways, road centre strokes and the runway in the schematic map.
  const buildings = [...doc.querySelectorAll('#buildings rect')];
  const forest = [...doc.querySelectorAll('#forest-areas path')], runway = get('runway');
  if (buildings.length < 80) fail('Expected individual buildings on the map');
  for (const kind of ['house', 'office', 'warehouse', 'workshop', 'factory', 'airport'])
    if (!buildings.some(b => b.dataset.kind === kind)) fail(`Missing ${kind}`);
  for (const b of buildings) {
    const box = b.getBBox();
    for (let x = box.x; x <= box.x + box.width; x++) for (let y = box.y; y <= box.y + box.height; y++) {
      const point = new DOMPoint(x, y);
      if (!land(point) || forest.some(f => f.isPointInFill(point)) ||
          roads.some(r => r.isPointInStroke(point)) || runway.isPointInStroke(point))
        fail(`${b.id} overlaps water, forest, road or runway at ${x}, ${y}`);
    }
  }
  for (const quay of [get('quay-1'), get('quay-2')]) {
    if (!islands[0].isPointInFill(quay.getPointAtLength(0)) || land(quay.getPointAtLength(quay.getTotalLength())))
      fail(`${quay.id} must connect the western shore to water`);
  }
  for (let t = 0; t <= runway.getTotalLength(); t++)
    if (roads.some(r => r.isPointInStroke(runway.getPointAtLength(t)))) fail('Runway crosses a road');
  // Raster flood fill checks that the visible road/deck network is one component.
  const canvas = doc.createElementNS('http://www.w3.org/1999/xhtml', 'canvas');
  canvas.width = 1190; canvas.height = 630;
  const ctx = canvas.getContext('2d'); ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const path of [...roads, ...bridges]) ctx.stroke(new Path2D(path.getAttribute('d')));
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const size = canvas.width * canvas.height, seen = new Uint8Array(size), queue = new Int32Array(size);
  let components = 0;
  for (let k = 0; k < size; k++) {
    if (!pixels[k * 4 + 3] || seen[k]) continue;
    components++; if (components > 1) fail('Road and bridge network is disconnected');
    let tail = 0, head = 0; queue[tail++] = k; seen[k] = 1;
    while (head < tail) {
      const v = queue[head++], x = v % canvas.width, y = Math.floor(v / canvas.width);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || X >= canvas.width || Y < 0 || Y >= canvas.height) continue;
        const next = Y * canvas.width + X;
        if (!seen[next] && pixels[next * 4 + 3]) { seen[next] = 1; queue[tail++] = next; }
      }
    }
  }
  if (components !== 1) fail('No road network');
  return {bridges: bridges.length, islands: islands.length, components};
}
