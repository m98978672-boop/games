/* ============================================================
   rbx-publish/lib/rbxlx.js — парсер XML-файлов Roblox
   (.rbxlx / .rbxm). Использует нативный DOMParser (браузер)
   или jsdom (тесты в Node). Даёт тот же результат, что и
   бинарный парсер: плоский список инстансов с родителями.
   ============================================================ */

function num(text) {
  const v = parseFloat(text);
  return Number.isFinite(v) ? v : 0;
}

function vec3(el) {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const child of el.children) {
    if (child.tagName === 'X') x = num(child.textContent);
    else if (child.tagName === 'Y') y = num(child.textContent);
    else if (child.tagName === 'Z') z = num(child.textContent);
  }
  return [x, y, z];
}

function cframe(el) {
  const p = [0, 0, 0];
  const r = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (const child of el.children) {
    const tag = child.tagName;
    if (tag === 'X') p[0] = num(child.textContent);
    else if (tag === 'Y') p[1] = num(child.textContent);
    else if (tag === 'Z') p[2] = num(child.textContent);
    else if (/^R\d\d$/.test(tag)) r[Number(tag.slice(1))] = num(child.textContent);
  }
  return { p, r };
}

/* packed u32 = 0x00RRGGBB (rbx_xml: r << 16 | g << 8 | b) */
function packedColor(value) {
  const v = value >>> 0;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function readProp(item, el) {
  const name = (el.getAttribute('name') || '').toLowerCase();
  const tag = el.tagName;

  if (name === 'name' && (tag === 'string' || tag === 'ProtectedString')) {
    item.props.name = el.textContent;
    return;
  }
  if (name === 'cframe' && (tag === 'CoordinateFrame' || tag === 'CFrame')) {
    item.props.cframe = cframe(el);
    return;
  }
  if (name === 'size' && tag === 'Vector3') {
    item.props.size = vec3(el);
    return;
  }
  if (name === 'transparency' && (tag === 'float' || tag === 'double')) {
    item.props.transparency = num(el.textContent);
    return;
  }
  if ((name === 'color3uint8' || name === 'color') && tag === 'Color3uint8') {
    item.props.color = packedColor(parseInt(el.textContent, 10));
    return;
  }
  if ((name === 'color3uint8' || name === 'color') && tag === 'Color3') {
    // Либо <R><G><B>, либо packed int текстом.
    if (el.children.length === 0) {
      const text = el.textContent.trim();
      if (text) item.props.color = packedColor(parseInt(text, 10));
    } else {
      let rr = 0;
      let gg = 0;
      let bb = 0;
      for (const child of el.children) {
        if (child.tagName === 'R') rr = num(child.textContent);
        else if (child.tagName === 'G') gg = num(child.textContent);
        else if (child.tagName === 'B') bb = num(child.textContent);
      }
      item.props.color = [
        Math.round(rr * 255),
        Math.round(gg * 255),
        Math.round(bb * 255),
      ];
    }
  }
}

export function parseRbxlx(xmlString, DOMParserCtor) {
  const DP = DOMParserCtor || globalThis.DOMParser;
  if (!DP) throw new Error('DOMParser недоступен — передайте конструктор из jsdom');
  const doc = new DP().parseFromString(xmlString, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw new Error('XML не разобран: ' + err.textContent.slice(0, 200));

  const root = doc.documentElement;
  if (!root || root.tagName !== 'roblox') throw new Error('нет корня <roblox>');

  const items = [];
  const warnings = [];

  function walk(el, parentIdx) {
    const idx = items.length;
    items.push({
      cls: el.getAttribute('class') || '',
      props: {},
      parent: parentIdx,
    });
    const item = items[idx];
    for (const child of el.children) {
      if (child.tagName === 'Item') {
        walk(child, idx);
      } else if (child.tagName === 'Properties') {
        // Свойства обёрнуты в <Properties>; внутри — и вложенные Item тоже.
        for (const prop of child.children) {
          if (prop.tagName === 'Item') walk(prop, idx);
          else readProp(item, prop);
        }
      } else {
        readProp(item, child);
      }
    }
  }

  for (const child of root.children) {
    if (child.tagName === 'Item') walk(child, -1);
  }

  if (items.length === 0) warnings.push('в файле нет ни одного <Item>');
  return { items, warnings, format: 'xml' };
}
