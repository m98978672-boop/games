import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { types } from 'rbx-dom';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '..');
export const source = JSON.parse(fs.readFileSync(path.join(root, 'world.json'), 'utf8'));

const E = {
  material: { Plastic: 256, SmoothPlastic: 272, Neon: 288, Slate: 800, Grass: 1280, Metal: 1088, Wood: 512 },
  shape: { Ball: 0, Block: 1, Cylinder: 2 },
  surface: { Smooth: 0 },
  normal: { Top: 1 },
  textX: { Left: 0, Center: 2, Right: 1 },
  textY: { Center: 1 },
  font: { Arial: 'rbxasset://fonts/families/Arial.json', Gotham: 'rbxasset://fonts/families/GothamSSm.json' },
};

const v = (x, y, z) => types.vector3(x, y, z);
const vec = (a) => v(a[0], a[1], a[2]);
const rgb = (hex) => {
  const clean = hex.replace('#', '');
  return [parseInt(clean.slice(0, 2), 16) / 255, parseInt(clean.slice(2, 4), 16) / 255, parseInt(clean.slice(4, 6), 16) / 255];
};
const color = (hex) => types.taggedVariant('Color3', types.color3(...rgb(hex)));
const enumValue = (n) => types.taggedVariant('Enum', types.enumValue(n));
const vector = (a) => types.taggedVariant('Vector3', vec(a));
const vector2 = (x, y) => types.taggedVariant('Vector2', types.vector2(x, y));
const udim2 = (sx, ox, sy, oy) => types.taggedVariant('UDim2', types.udim2(types.udim(sx, ox), types.udim(sy, oy)));
const font = (bold = false) => types.taggedVariant('Font', types.font(E.font.Arial, bold ? 700 : 400, 0));
const content = (uri) => types.taggedVariant('Content', types.contentUri(uri));
const ref = (id) => types.taggedVariant('Ref', types.refFromString(id));
const identity = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const rz = (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
const ry = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const rx = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const multiply = (a, b) => Array.from({ length: 3 }, (_, i) => Array.from({ length: 3 }, (_, j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));
const matrix = (a = 0, b = 0, c = 0) => multiply(multiply(rz(c), ry(b)), rx(a));
const cf = (position, orientation = identity()) => types.taggedVariant('CFrame', types.cframeFromMatrix(vec(position), v(...orientation[0]), v(...orientation[1]), v(...orientation[2])));
const numberSequence = (entries) => types.taggedVariant('NumberSequence', types.numberSequence(entries.map(([t, n, e = 0]) => types.numberSequenceKeypoint(t, n, e))));
const colorSequence = (entries) => types.taggedVariant('ColorSequence', types.colorSequence(entries.map(([t, hex]) => types.colorSequenceKeypoint(t, types.color3(...rgb(hex))))));
const range = (a, b = a) => types.taggedVariant('NumberRange', types.numberRange(a, b));
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, n) => a.map((x) => x * n);
const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const normalize = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const look = (position, target) => {
  const back = normalize(position.map((x, i) => x - target[i]));
  const right = normalize(cross([0, 1, 0], back));
  const up = cross(back, right);
  return [[right[0], up[0], back[0]], [right[1], up[1], back[1]], [right[2], up[2], back[2]]];
};

let counter = 1;
let visuals = [];
const id = () => (counter++).toString(16);
const inst = (className, name, properties = {}, children = [], referent = id()) => ({ className, name, referent, properties, children });
const folder = (name, children = []) => inst('Folder', name, {}, children);
const model = (name, children = [], primary = null) => inst('Model', name, primary ? { PrimaryPart: ref(primary.referent) } : {}, children);
const stringValue = (name, value) => inst('StringValue', name, { Value: value });
const boolValue = (name, value) => inst('BoolValue', name, { Value: value });
const intValue = (name, value) => inst('IntValue', name, { Value: value });
const attrs = (values) => types.taggedVariant('Attributes', types.tagsEncode([])); // attributes are not used by the builder; metadata is explicit in WorldData.

function part(name, position, size, hex, opts = {}) {
  const { shape = 'Block', material = 'SmoothPlastic', anchored = true, collide = false, touch = false, query = false, transparency = 0, orientation = identity(), className = 'Part', children = [], castShadow = true, massless = false } = opts;
  const item = inst(className, name, {
    CFrame: cf(position, orientation), Size: vector(size), Color: color(hex), Material: enumValue(E.material[material] ?? E.material.SmoothPlastic),
    Anchored: anchored, CanCollide: collide, CanTouch: touch, CanQuery: query, Transparency: transparency, CastShadow: castShadow,
    TopSurface: enumValue(E.surface.Smooth), BottomSurface: enumValue(E.surface.Smooth),
    ...(className === 'Part' ? { Shape: enumValue(E.shape[shape] ?? 1) } : {}),
    ...(massless ? { Massless: true } : {}),
  }, children);
  if (transparency < 0.99 && !opts.noPreview) visuals.push({ name, position, size, color: hex, shape, material, transparency, orientation, castShadow });
  return item;
}

function weld(a, b) {
  const ac = a.properties.CFrame.CFrame; const bc = b.properties.CFrame.CFrame;
  const ar = ac.orientation; const br = bc.orientation;
  const transpose = (m) => [[m[0][0],m[1][0],m[2][0]],[m[0][1],m[1][1],m[2][1]],[m[0][2],m[1][2],m[2][2]]];
  const inverse = transpose(ar); const rotation = multiply(inverse, br); const delta = bc.position.map((n,i)=>n-ac.position[i]);
  const position = inverse.map((row)=>row[0]*delta[0]+row[1]*delta[1]+row[2]*delta[2]);
  return inst('WeldConstraint', `Weld_${b.name}`, { Part0: ref(a.referent), Part1: ref(b.referent), CFrame0: cf(position, rotation) });
}
function light(parent, hex, brightness = 1.5, range = 12) { parent.children.push(inst('PointLight', 'Glow', { Color: color(hex), Brightness: brightness, Range: range, Shadows: false })); }
function particles(parent, hex, opts = {}) {
  const { rate = 6, speed = [1, 3], lifetime = [0.8, 1.8], size = [[0, 0.35], [1, 0]], spread = [30, 30], acceleration = [0, 1.5, 0], enabled = true } = opts;
  parent.children.push(inst('ParticleEmitter', 'Sparkles', { Texture: content('rbxasset://textures/particles/sparkles_main.dds'), Color: colorSequence([[0, hex], [1, '#ffffff']]), Size: numberSequence(size), Transparency: numberSequence([[0, 0.05], [0.65, 0.15], [1, 1]]), Lifetime: range(...lifetime), Rate: rate, Speed: range(...speed), SpreadAngle: vector2(...spread), EmissionDirection: enumValue(E.normal.Top), Acceleration: vector(acceleration), LightEmission: 0.8, LightInfluence: 0, Enabled: enabled }));
}
function label(parent, text, hex = '#f4f9ff', opts = {}) {
  const { size = [240, 75], offset = [0, 7, 0], max = 140, background = false, textSize = 22 } = opts;
  const frame = inst('Frame', 'Panel', { Size: udim2(1, 0, 1, 0), BackgroundColor3: color('#14233f'), BackgroundTransparency: background ? 0.08 : 1, BorderSizePixel: 0 }, [
    inst('UICorner', 'Corner', { CornerRadius: types.taggedVariant('UDim', types.udim(0, 14)) }),
    inst('TextLabel', 'Text', { Size: udim2(1, -16, 1, -8), Position: udim2(0, 8, 0, 4), BackgroundTransparency: 1, BorderSizePixel: 0, Text: text, TextColor3: color(hex), TextStrokeColor3: color('#14233f'), TextStrokeTransparency: 0.35, TextSize: textSize, FontFace: font(true), TextXAlignment: enumValue(E.textX.Center), TextYAlignment: enumValue(E.textY.Center), TextWrapped: true, RichText: false, TextScaled: false }),
  ]);
  parent.children.push(inst('BillboardGui', 'Label', { Adornee: ref(parent.referent), Size: udim2(0, size[0], 0, size[1]), StudsOffset: vector(offset), StudsOffsetWorldSpace: vector([0, 0, 0]), MaxDistance: max, AlwaysOnTop: false, LightInfluence: 0, Active: false, Enabled: true }, [frame]));
}
function cylinder(name, position, radius, height, hex, opts = {}) { return part(name, position, [height, radius * 2, radius * 2], hex, { ...opts, shape: 'Cylinder', orientation: rz(Math.PI / 2) }); }
function beamBar(name, a, b, width, hex, material = 'Neon') {
  const mid = lerp(a, b, 0.5); const delta = b.map((n, i) => n - a[i]); const back = normalize(delta);
  const right = normalize(Math.abs(back[1]) < 0.99 ? cross([0, 1, 0], back) : cross([1, 0, 0], back));
  const up = cross(back, right); const length = Math.hypot(...delta);
  const orientation = [[right[0], up[0], back[0]], [right[1], up[1], back[1]], [right[2], up[2], back[2]]];
  return part(name, mid, [width, width, length], hex, { material, orientation });
}

function island(i, decorative = false) {
  const [x, y, z] = i.position; const r = i.radius; const children = [];
  const top = cylinder('Top', [x, y - 0.65, z], r, 1.3, i.top, { material: i.theme === 'hub' || i.theme === 'mint' ? 'Grass' : 'SmoothPlastic', collide: !decorative, query: !decorative }); children.push(top);
  children.push(cylinder('Rim', [x, y - 1.6, z], r + 0.45, 0.8, '#20344f'));
  children.push(cylinder('GlowRim', [x, y - 2.0, z], r + 0.3, 0.27, i.accent, { material: 'Neon', castShadow: false }));
  children.push(cylinder('RockLayer', [x, y - 4.2, z], r * 0.83, 4.3, i.rock, { material: 'Slate' }));
  children.push(part('RockCore', [x, y - 6.4, z], [r * 1.15, 7.5, r * 1.15], i.rock, { shape: 'Ball', material: 'Slate' }));
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 2 + 0.4; const rr = r * 0.63; const s = r * (0.18 + (j % 2) * 0.05);
    children.push(part(`FloatingRock${j}`, [x + Math.cos(a) * rr, y - 8 - j * 0.6, z + Math.sin(a) * rr], [s, s * 1.3, s], i.rock, { shape: 'Ball', material: 'Slate', orientation: matrix(0.3, a, 0.25) }));
  }
  if (!decorative) {
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4; const rr = r - 1.4;
      children.push(part(`RimLight${j}`, [x + Math.cos(a) * rr, y + 0.12, z + Math.sin(a) * rr], [1.3, 0.22, 1.3], i.accent, { shape: 'Ball', material: 'Neon', castShadow: false }));
    }
  }
  return model(decorative ? `Distant_${i.position.join('_')}` : `Island${i.id}`, children, top);
}

function tree(name, position, accent = '#75e2aa', scale = 1) {
  const [x,y,z] = position; const children = [];
  children.push(part('Trunk', [x,y+2*scale,z], [0.8*scale,4*scale,0.8*scale], '#795b76', { material:'Wood' }));
  children.push(part('Canopy', [x,y+4.5*scale,z], [5.8*scale,4.3*scale,5.5*scale], accent, { shape:'Ball' }));
  children.push(part('CanopyLeft', [x-1.6*scale,y+4.2*scale,z+0.3*scale], [3.9*scale,3.3*scale,3.8*scale], accent, { shape:'Ball' }));
  children.push(part('CanopyRight', [x+1.7*scale,y+4.3*scale,z-0.3*scale], [3.6*scale,3.1*scale,3.8*scale], accent, { shape:'Ball' }));
  children.push(part('LeafLight', [x,y+6.3*scale,z], [0.9*scale,0.9*scale,0.9*scale], '#e9fff6', { shape:'Ball', material:'Neon', castShadow:false }));
  return model(name, children);
}

function mushroom(name, position, accent = '#ff8fb4', scale = 1) {
  const [x,y,z] = position; return model(name, [
    part('Stem', [x,y+0.9*scale,z], [0.65*scale,1.8*scale,0.65*scale], '#f8e7d9'),
    part('Cap', [x,y+1.9*scale,z], [3.1*scale,1.25*scale,3.1*scale], accent, { shape:'Ball' }),
    part('Spot1', [x-0.7*scale,y+2.5*scale,z], [0.65*scale,0.18*scale,0.65*scale], '#fff3dc', { shape:'Ball' }),
    part('Spot2', [x+0.7*scale,y+2.4*scale,z+0.45*scale], [0.5*scale,0.16*scale,0.5*scale], '#fff3dc', { shape:'Ball' }),
  ]);
}

function crystal(name, position, accent = '#b8a1ff', scale = 1) {
  const [x,y,z] = position; const core = part('Core', [x,y+2.2*scale,z], [1.05*scale,4.4*scale,1.05*scale], accent, { material:'Neon', orientation:rz(-0.17), castShadow:false });
  light(core, accent, 1.3, 10); particles(core, accent, { rate: 4, speed: [0.4, 1.4], lifetime: [1, 2], spread: [24, 24] }); const children = [core,
    part('Tip', [x+0.35*scale,y+4.5*scale,z], [0.8*scale,1.1*scale,0.8*scale], '#f3eaff', { shape:'Ball', material:'Neon', castShadow:false }),
    part('ShardLeft', [x-1.2*scale,y+1.3*scale,z+0.35*scale], [0.65*scale,2.6*scale,0.65*scale], accent, { material:'Neon', orientation:rz(0.3), castShadow:false }),
    part('ShardRight', [x+1.1*scale,y+0.9*scale,z-0.2*scale], [0.55*scale,1.8*scale,0.55*scale], accent, { material:'Neon', orientation:rz(-0.35), castShadow:false }),
  ]; return model(name, children, core);
}

function flag(name, position, accent, index) {
  const [x,y,z] = position; const pad = part('Pad', [x,y+0.12,z], [7.4,0.22,7.4], accent, { material:'Neon', transparency:0.38, touch:true, query:true });
  particles(pad, accent, { rate: 8, speed:[0.6,2], lifetime:[1.2,2.2] });
  if (index > 0) label(pad, `${String(index).padStart(2,'0')}  /  ${source.islands[index].name.toUpperCase()}`, accent, { size:[280,66], offset:[0,7,0] });
  const pole = part('Pole', [x+2.4,y+3.4,z], [0.3,6.8,0.3], '#f1f5ff', { material:'Metal' });
  const flagPart = part('Flag', [x+3.8,y+5.6,z], [2.7,1.6,0.22], accent, { material:'Neon' });
  const tip = part('FlagTip', [x+5.2,y+5.6,z], [0.65,1.6,0.22], accent, { material:'Neon', orientation:rz(Math.PI/4) });
  return model(name, [pad,pole,flagPart,tip,part('Base', [x+2.4,y+0.3,z], [1.6,0.6,1.6], '#233652')], pad);
}

function portal(position, accent) {
  const [x,y,z] = position; const children = []; const radius = 7; const segments = 14;
  for (let j=0;j<segments;j++) {
    const a = j * Math.PI * 2 / segments; const b = (j+1) * Math.PI * 2 / segments;
    children.push(beamBar(`Ring${j}`, [x+Math.cos(a)*radius,y+8+Math.sin(a)*radius,z], [x+Math.cos(b)*radius,y+8+Math.sin(b)*radius,z], 0.65, accent));
  }
  children.push(part('PortalHaze', [x,y+8,z], [11.4,11.4,0.28], accent, { shape:'Ball', material:'Neon', transparency:0.87, castShadow:false }));
  children.push(part('PortalFloor', [x,y+0.35,z], [12,0.7,8], '#263a62', { collide:true }));
  const emitter = part('PortalEmitter', [x,y+8,z], [0.3,0.3,0.3], accent, { material:'Neon', transparency:1, castShadow:false });
  particles(emitter, accent, { rate:18, speed:[1,4], lifetime:[1,2.5], spread:[180,180], acceleration:[0,1,0] }); light(emitter, accent, 2.5, 18); children.push(emitter);
  label(emitter, 'ФИНИШ • ВЕРШИНА ВЕТРА', '#ffe6f4', { size:[320,62], offset:[0,9,0] });
  return model('Portal', children, emitter);
}

function star(idNumber, position, stage) {
  const [x,y,z] = position; const core = part('Core', [x,y,z], [0.3,0.3,0.3], '#ffe487', { material:'Neon', transparency:1, castShadow:false });
  const orb = part('Orb', [x,y,z], [1.05,1.05,1.05], '#ffe58d', { shape:'Ball', material:'Neon', anchored:false, massless:true, castShadow:false });
  light(orb,'#ffe58d',1.1,8); const children=[core,orb,weld(core,orb)];
  for (let j=0;j<5;j++) { const a=j*Math.PI*2/5; const ray=part(`Ray${j}`, [x+Math.sin(a)*0.82,y+Math.cos(a)*0.82,z], [0.34,1.45,0.34], '#ffd36b', { material:'Neon', anchored:false, massless:true, orientation:rz(-a), castShadow:false }); children.push(ray,weld(core,ray)); }
  children.push(part('Trigger', [x,y,z], [4.2,4.2,4.2], '#ffffff', { transparency:1, touch:true, query:false, castShadow:false }));
  const m=model(`Star${String(idNumber).padStart(2,'0')}`,children,core); m.children.push(intValue('Stage',stage),stringValue('StarId',`S${String(idNumber).padStart(2,'0')}`)); return m;
}

function movingPad(name, position, accent, axis, amplitude, speed, phase) {
  const [x,y,z] = position; const pad=part('Platform', [x,y-0.5,z], [7.4,1,7.4], '#8d92f4', { anchored:false, collide:true, query:true, material:'SmoothPlastic' });
  const attachment=inst('Attachment','Target', { CFrame:cf([0,0,0]) }); pad.children.push(attachment);
  pad.children.push(inst('AlignPosition','Move', { Attachment0:ref(attachment.referent), Mode:enumValue(0), Position:vector([x,y-0.5,z]), MaxForce:1000000, MaxVelocity:18, Responsiveness:45, RigidityEnabled:false, ApplyAtCenterOfMass:true, ReactionForceEnabled:false }));
  pad.children.push(inst('AlignOrientation','KeepLevel', { Attachment0:ref(attachment.referent), Mode:enumValue(0), CFrame:cf([0,0,0]), MaxTorque:1000000, MaxAngularVelocity:8, Responsiveness:45, RigidityEnabled:false }));
  const edge=part('Edge', [x,y-0.72,z], [7.8,0.3,7.8], accent, { material:'Neon', anchored:false, massless:true, castShadow:false });
  const arrow=part('Arrow', [x,y+0.08,z], [1.1,0.16,2.1], '#fff1bd', { material:'Neon', anchored:false, massless:true, castShadow:false });
  const m=model(name,[pad,edge,arrow,weld(pad,edge),weld(pad,arrow),stringValue('Axis',axis),inst('NumberValue','Amplitude',{Value:amplitude}),inst('NumberValue','Speed',{Value:speed}),inst('NumberValue','Phase',{Value:phase})],pad); return m;
}

function staticPad(name, position, accent, index) {
  const [x,y,z] = position; const pad=part('Platform', [x,y-0.55,z], [7.4,1.1,7.4], index%2===0?'#7f92ed':'#72b8d8', { collide:true, query:true });
  const edge=part('Edge', [x,y-0.9,z], [7.8,0.26,7.8], accent, { material:'Neon', castShadow:false });
  const marker=part('Marker', [x,y+0.08,z], [1.2,0.16,1.2], '#e5fbff', { material:'Neon', castShadow:false });
  return model(name,[pad,edge,marker],pad);
}

function fan(name, position, accent, direction) {
  const [x,y,z] = position; const rotor=part('Rotor', [x+6,y+3.2,z], [0.6,0.6,0.6], accent, { material:'Neon', castShadow:false });
  const children=[rotor,part('Base',[x+6,y+0.5,z],[2.2,1,2.2],'#294568'),part('Stand',[x+6,y+1.7,z],[0.5,2.4,0.5],'#7f9cb8')];
  for(let j=0;j<4;j++){const a=j*Math.PI/2;const blade=part(`Blade${j}`,[x+6+Math.sin(a)*1.25,y+3.2+Math.cos(a)*1.25,z],[0.65,2.3,0.35],accent,{material:'Neon',anchored:false,massless:true,orientation:rz(-a),castShadow:false});children.push(blade,weld(rotor,blade));}
  const trigger=part('Trigger',[x,y+1.1,z],[7.4,2.2,7.4],accent,{material:'Neon',transparency:0.88,touch:true,query:false,castShadow:false}); particles(trigger,accent,{rate:10,speed:[2,5],lifetime:[0.6,1.1],spread:[15,15],acceleration:[0,3,0]});children.push(trigger);
  children.push(stringValue('FanId',name),inst('Vector3Value','Direction',{Value:vector(direction)}));
  return model(name,children,rotor);
}

function kiosk(position) {
  const [x,y,z]=position; const base=part('Counter',[x,y+1.3,z],[6,2.6,3.2],'#26395f',{collide:true});
  const crystalModel=crystal('Display',[x,y+2.6,z],'#ff8fb4',0.65); const prompt=inst('ProximityPrompt','OpenShop',{ActionText:'Открыть',ObjectText:'Магазин следов',KeyboardKeyCode:enumValue(101),MaxActivationDistance:10,RequiresLineOfSight:false,HoldDuration:0,Enabled:true});
  base.children.push(prompt); label(base,'МАГАЗИН СЛЕДОВ','#ffb9d8',{size:[240,52],offset:[0,6,0]}); return model('ShopKiosk',[base,crystalModel,part('CounterRim',[x,y+2.7,z],[6.4,0.3,3.6],'#ff8fb4',{material:'Neon'})],base);
}

function gift(position) {
  const [x,y,z]=position; const box=part('Gift',[x,y+1.3,z],[2.8,2.6,2.8],'#ffcc72',{collide:true});
  const prompt=inst('ProximityPrompt','ClaimDaily',{ActionText:'Забрать',ObjectText:'Подарок +25',KeyboardKeyCode:enumValue(101),MaxActivationDistance:10,RequiresLineOfSight:false,HoldDuration:0,Enabled:true});box.children.push(prompt);light(box,'#ffe08b',1.3,11);particles(box,'#ffe08b',{rate:5});label(box,'ПОДАРОК +25','#ffe08b',{size:[190,48],offset:[0,5,0]});
  return model('DailyGift',[box,part('Lid',[x,y+2.7,z],[3.1,0.45,3.1],'#ffe08b'),part('Ribbon',[x,y+1.3,z],[0.4,2.6,2.9],'#fff2c6'),part('Bow',[x,y+3,z],[1.6,0.5,0.5],'#fff2c6',{material:'Neon'})],box);
}

function observatory(position) {
  const [x,y,z]=position; const children=[];
  children.push(part('Base',[x,y+1,z],[7,2,7],'#314c77',{collide:true}));
  children.push(part('Wall',[x,y+3,z],[5.6,4,5.6],'#6688bd'));
  children.push(part('Dome',[x,y+5.3,z],[6.6,3.5,6.6],'#9be8ff',{shape:'Ball'}));
  children.push(part('Door',[x,y+2.4,z+2.85],[1.6,2.8,0.18],'#1a2b50'));
  children.push(part('Telescope',[x,y+6.4,z],[1.2,1.2,5.5],'#e5f6ff',{material:'Metal',orientation:matrix(0.2,0.3,0)}));
  children.push(part('Lens',[x,y+6.6,z+2.8],[1.35,1.35,0.3],'#7ce9ff',{shape:'Ball',material:'Neon'}));
  return model('Observatory',children);
}

function cloud(c) { const [x,y,z]=c.position; const s=c.scale; return model('Cloud',[part('Puff1',[x,y,z],[12*s,4*s,8*s],'#b3c9ef',{shape:'Ball',transparency:0.32,castShadow:false}),part('Puff2',[x-5*s,y+1*s,z],[8*s,4.5*s,7*s],'#c8d8fa',{shape:'Ball',transparency:0.28,castShadow:false}),part('Puff3',[x+5*s,y+0.6*s,z+1*s],[8*s,3.7*s,7*s],'#a8bce9',{shape:'Ball',transparency:0.3,castShadow:false})]); }

function computeData() {
  const data={title:source.title,version:source.version,spawn:source.spawn,islands:source.islands.map(i=>({...i})),pads:[],stars:[],fans:[],movers:[],checkpoints:[]};
  for(const islandData of source.islands) data.checkpoints.push({id:islandData.id,name:islandData.name,position:islandData.position,spawn:islandData.id===0?source.spawn.position:add(islandData.position,[0,0,3])});
  let starNumber=1; let moverNumber=1; let fanNumber=1;
  for(const segment of source.segments) {
    const a=source.islands[segment.from], b=source.islands[segment.to]; const dir=normalize([b.position[0]-a.position[0],0,b.position[2]-a.position[2]]);
    const start=add(a.position,mul(dir,a.radius-3)); const end=add(b.position,mul(dir,-(b.radius-3)));
    for(let j=1;j<=segment.steps;j++) {
      const t=j/(segment.steps+1); const position=lerp(start,end,t); const id=`P${segment.from}${segment.to}_${j}`; const moving=segment.moving.includes(j); const windy=segment.fans.includes(j);
      const pad={id,segment:[segment.from,segment.to],step:j,position,accent:b.accent,kind:moving?'moving':windy?'fan':'static'}; data.pads.push(pad);
      data.stars.push({id:`S${String(starNumber).padStart(2,'0')}`,position:add(position,[0,2.7,0]),stage:segment.from});starNumber++;
      if(moving){const axis=(moverNumber%2===1)?'X':'Z';data.movers.push({id:`Mover${String(moverNumber).padStart(2,'0')}`,pad:id,position,axis,amplitude:2.6,speed:0.75+(moverNumber%3)*0.12,phase:moverNumber*1.1,accent:b.accent});moverNumber++;}
      if(windy){data.fans.push({id:`Fan${String(fanNumber).padStart(2,'0')}`,pad:id,position,direction:dir,accent:b.accent});fanNumber++;}
    }
  }
  const offsets=[[-5,0,3],[5,0,-3],[0,0,-7]];
  for(const i of source.islands){for(const off of offsets){const pos=add(i.position,off);pos[1]+=2.7;data.stars.push({id:`S${String(starNumber).padStart(2,'0')}`,position:pos,stage:i.id});starNumber++;}}
  return data;
}

export function createScene() {
  counter=1; visuals=[]; const data=computeData();
  const islands=folder('Islands',source.islands.map(i=>island(i)));
  const pathFolder=folder('Path'); const moverFolder=folder('Movers'); const fanFolder=folder('Fans'); const starFolder=folder('Stars'); const checkpointFolder=folder('Checkpoints'); const decor=folder('Decor'); const hub=folder('Hub'); const clouds=folder('Clouds',source.clouds.map(cloud));
  for(const pad of data.pads){const mover=data.movers.find(m=>m.pad===pad.id);const fanData=data.fans.find(f=>f.pad===pad.id);if(mover){moverFolder.children.push(movingPad(mover.id,pad.position,pad.accent,mover.axis,mover.amplitude,mover.speed,mover.phase));}else{pathFolder.children.push(staticPad(pad.id,pad.position,pad.accent,pad.step));}if(fanData)fanFolder.children.push(fan(fanData.id,pad.position,pad.accent,fanData.direction));}
  for(const [index,s] of data.stars.entries()) starFolder.children.push(star(index+1,s.position,s.stage));
  for(const i of source.islands){if(i.id===0)continue;checkpointFolder.children.push(flag(`Checkpoint${i.id}`,i.position,i.accent,i.id));}
  const startFlag=flag('Checkpoint0',source.islands[0].position,source.islands[0].accent,0); label(startFlag.children[0],'СТАРТ • 0 / 5','#70ffe0',{size:[230,50],offset:[0,6,0]}); checkpointFolder.children.push(startFlag);
  decor.children.push(portal(source.islands[5].position,'#ffbce1'));
  for(const i of source.islands){const [x,y,z]=i.position;const r=i.radius; if(i.theme==='hub'){
    hub.children.push(kiosk([x+11,y,z+4]));hub.children.push(gift([x-11,y,z+4]));
    hub.children.push(tree('HubTree1',[x-12,y,z-9],'#70e8bd',1.05));hub.children.push(tree('HubTree2',[x+12,y,z-10],'#82e8c4',0.8));
    const sign=part('WelcomeBoard',[x-7,y+4.5,z+13],[10,4.8,0.7],'#24395f',{collide:false}); label(sign,'НЕБОПРЫГ\nСАДЫ ВЕТРА • 8+','#eafffa',{size:[320,100],offset:[0,0,0],max:110,textSize:25});hub.children.push(model('Welcome',[sign,part('SignPost1',[x-10,y+2,z+13],[0.4,4,0.4],'#8deedb'),part('SignPost2',[x-4,y+2,z+13],[0.4,4,0.4],'#8deedb'),part('SignTrim',[x-7,y+6.8,z+13],[10.5,0.25,0.8],'#70ffe0',{material:'Neon'})],sign));
  }else if(i.theme==='mint'){
    decor.children.push(tree('MintTree1',[x-10,y,z-6],'#85efb0',1.05),tree('MintTree2',[x+10,y,z-7],'#67d8a6',0.9),mushroom('MintMushroom1',[x-9,y,z+8],'#ff8fb4',1),mushroom('MintMushroom2',[x+9,y,z+8],'#ffd079',0.75));
  }else if(i.theme==='moon'){
    decor.children.push(crystal('MoonCrystal1',[x-10,y,z-6],'#c3a7ff',1.1),crystal('MoonCrystal2',[x+10,y,z-7],'#91b8ff',0.9),crystal('MoonCrystal3',[x-9,y,z+8],'#ffb5eb',0.7));
  }else if(i.theme==='sun'){
    decor.children.push(tree('SunTree',[x-10,y,z-6],'#ffd079',0.95),mushroom('SunMushroom',[x+10,y,z-7],'#ff8fb4',1),crystal('SunCrystal',[x-9,y,z+8],'#ffe18b',0.8));
  }else if(i.theme==='observatory'){
    decor.children.push(observatory([x-8,y,z-7]));decor.children.push(crystal('ObservatoryCrystal',[x+10,y,z-7],'#9be8ff',0.9),tree('ObservatoryTree',[x-9,y,z+8],'#84d4ef',0.75));
  }else if(i.theme==='finish'){
    decor.children.push(crystal('FinishCrystal1',[x-13,y,z-6],'#ffbce1',1),crystal('FinishCrystal2',[x+13,y,z-7],'#bca7ff',1),tree('FinishTree',[x-12,y,z+9],'#ffa5ce',0.8));
  }}
  for(const d of source.distantIslands) decor.children.push(island(d,true));
  const spawn=part('SpawnLocation',source.spawn.position,[6,1,6],'#70ffe0',{className:'SpawnLocation',transparency:1,collide:false,touch:false,query:false});spawn.properties.Enabled=true;spawn.properties.Neutral=true;spawn.properties.Duration=0;spawn.properties.AllowTeamChangeOnTouch=false;spawn.properties.TeamColor=types.taggedVariant('BrickColor',types.brickColorByNumber(194));hub.children.push(spawn);
  const scene=folder('Skyhop',[islands,pathFolder,moverFolder,fanFolder,starFolder,checkpointFolder,decor,hub,clouds]);
  return {scene,data,visuals};
}

export const helpers={id,inst,folder,model,stringValue,boolValue,intValue,part,light,particles,label,cf,look,vector,color,enumValue,udim2,font,content,ref,range,numberSequence,colorSequence,types,E};
