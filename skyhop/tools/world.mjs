import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { types } from 'rbx-dom';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '..');
export const source = JSON.parse(fs.readFileSync(path.join(root, 'world.json'), 'utf8'));

const E = {
  material: { Plastic: 256, SmoothPlastic: 272, Neon: 288, Slate: 800, Grass: 1280, Metal: 1088, Wood: 512, Glass: 1568, Sand: 1296 },
  face: { Top: 1, Back: 2, Front: 5 },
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
const mix = (hex, target, amount) => { const a = rgb(hex), b = rgb(target); return '#' + a.map((n,i)=>Math.round((n+(b[i]-n)*amount)*255).toString(16).padStart(2,'0')).join(''); };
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
  if (transparency < 0.99 && !opts.noPreview) visuals.push({ name, position, size, color: hex, shape: className === 'WedgePart' ? 'Wedge' : className === 'CornerWedgePart' ? 'CornerWedge' : shape, material, transparency, orientation, castShadow });
  return item;
}

function weld(a, b) {
  const ac = a.properties.CFrame.CFrame; const bc = b.properties.CFrame.CFrame;
  const ar = ac.orientation; const br = bc.orientation;
  const transpose = (m) => [[m[0][0],m[1][0],m[2][0]],[m[0][1],m[1][1],m[2][1]],[m[0][2],m[1][2],m[2][2]]];
  const inverse = transpose(ar); const rotation = multiply(inverse, br); const delta = bc.position.map((n,i)=>n-ac.position[i]);
  const position = inverse.map((row)=>row[0]*delta[0]+row[1]*delta[1]+row[2]*delta[2]);
  return inst('Weld', `Weld_${b.name}`, { Part0: ref(a.referent), Part1: ref(b.referent), C0: cf(position, rotation), C1: cf([0,0,0]), Enabled: true });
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
function wedge(name, position, size, hex, opts = {}) { return part(name, position, size, hex, { ...opts, className: 'WedgePart' }); }
function rod(name, a, b, width, hex, opts = {}) {
  const delta = b.map((n,i)=>n-a[i]); const right = normalize(delta); const back = normalize(Math.abs(right[1]) < 0.99 ? cross(right,[0,1,0]) : cross(right,[1,0,0])); const up = cross(back,right);
  const orientation = [[right[0],up[0],back[0]],[right[1],up[1],back[1]],[right[2],up[2],back[2]]];
  return part(name, lerp(a,b,0.5), [Math.hypot(...delta),width,width], hex, { ...opts, shape:'Cylinder', orientation });
}
function ring(name, center, radius, width, hex, opts = {}) {
  const { count = 20, material = 'Neon', y = 0, height = 0.16, ...rest } = opts; const out = [];
  for (let j=0;j<count;j++) { const a=j*Math.PI*2/count, b=(j+1)*Math.PI*2/count; out.push(beamBar(`${name}${j}`, [center[0]+Math.cos(a)*radius,center[1]+y,center[2]+Math.sin(a)*radius], [center[0]+Math.cos(b)*radius,center[1]+y,center[2]+Math.sin(b)*radius], width, hex, material)); }
  return out;
}
function guiFrame(name, size, position, hex = '#ffffff', opts = {}) {
  const { transparency = 0, radius = 0, strokeHex = null, strokeWidth = 1, rotation = 0, children = [] } = opts;
  const frame = inst('Frame', name, { Size: udim2(...size), Position: udim2(...position), BackgroundColor3: color(hex), BackgroundTransparency: transparency, BorderSizePixel: 0, Rotation: rotation }, children);
  if (radius) frame.children.push(inst('UICorner','Corner',{CornerRadius:types.taggedVariant('UDim',types.udim(0,radius))}));
  if (strokeHex) frame.children.push(inst('UIStroke','Stroke',{Color:color(strokeHex),Thickness:strokeWidth,Transparency:0.08}));
  return frame;
}
function surfaceGui(parent, name, face, children, opts = {}) {
  const { size = [256,256], light = 0.15 } = opts;
  parent.children.push(inst('SurfaceGui', name, { Adornee: ref(parent.referent), Face: enumValue(E.face[face] ?? 1), CanvasSize: vector2(...size), SizingMode: enumValue(0), LightInfluence: light, AlwaysOnTop: false, Enabled: true }, children));
}
function padTexture(parent, accent, kind) {
  const dark = '#14253f', base = kind === 'crumble' ? '#ff637e' : kind === 'moving' ? '#8fd5e8' : '#d9c39a';
  const children = [guiFrame('Pattern',[1,0,1,0],[0,0,0,0],dark,{transparency:1})];
  const pattern = children[0];
  pattern.children.push(guiFrame('Border',[1,-12,1,-12],[0,6,0,6],dark,{transparency:1,radius:16,strokeHex:base,strokeWidth:5}));
  for (const [j,px] of [0,1].entries()) for (const [k,py] of [0,1].entries()) pattern.children.push(guiFrame(`Corner${j}${k}`,[0,15,0,15],[0,px?221:20,0,py?221:20],base,{radius:3}));
  if (kind === 'crumble') {
    for (let j=0;j<3;j++) pattern.children.push(guiFrame(`Crack${j}`,[0,10,0,100],[0,75+j*48,0,78],base,{rotation:35,transparency:0.12,radius:3}));
  } else if (kind === 'moving') {
    for (const j of [0,1]) pattern.children.push(guiFrame(`Motion${j}`,[0,10,0,70],[0,84+j*74,0,93],base,{rotation:j?45:-45,transparency:0.08,radius:3}));
  } else {
    pattern.children.push(guiFrame('Guide',[0,13,0,92],[0,121,0,84],base,{transparency:0.1,radius:4}));
    pattern.children.push(guiFrame('GuideHead',[0,52,0,13],[0,102,0,98],base,{transparency:0.1,radius:4}));
  }
  surfaceGui(parent,'TileTexture','Top',children);
}
function arch(name, position, width, height, accent, yaw=0, opts={}) {
  const [x,y,z]=position; const { stone='#6d7e87', trim='#d9c39a', segments=12 }=opts; const children=[];
  const transform=(p)=>{const c=Math.cos(yaw),s=Math.sin(yaw);return [x+p[0]*c+p[2]*s,y+p[1],z-p[0]*s+p[2]*c];};
  for(const sign of [-1,1]){
    children.push(part(`${name}Column${sign}`,transform([sign*width/2,height*0.43,0]),[1.0,height*0.86,1.15],stone,{material:'Slate',orientation:ry(yaw)}));
    children.push(part(`${name}Foot${sign}`,transform([sign*width/2,0.25,0]),[1.75,0.5,1.8],trim,{material:'Metal',orientation:ry(yaw)}));
    children.push(part(`${name}Cap${sign}`,transform([sign*width/2,height*0.82,0]),[1.6,0.45,1.6],trim,{material:'Metal',orientation:ry(yaw)}));
    children.push(part(`${name}Inset${sign}`,transform([sign*width/2,height*0.5,0.62]),[0.22,height*0.55,0.12],accent,{material:'Neon',orientation:ry(yaw),castShadow:false}));
  }
  const radius=width/2; const centerY=height-radius;
  for(let j=0;j<segments;j++){
    const a=j*Math.PI/segments,b=(j+1)*Math.PI/segments;
    const p1=transform([Math.cos(a)*radius,centerY+Math.sin(a)*radius,0]); const p2=transform([Math.cos(b)*radius,centerY+Math.sin(b)*radius,0]);
    children.push(beamBar(`${name}Arch${j}`,p1,p2,1.05,stone,'Slate'));
    if(j%2===0) children.push(rod(`${name}Trim${j}`,transform([Math.cos(a)*(radius-0.55),centerY+Math.sin(a)*(radius-0.55),0.35]),transform([Math.cos(b)*(radius-0.55),centerY+Math.sin(b)*(radius-0.55),0.35]),0.16,accent,{material:'Neon',castShadow:false}));
  }
  children.push(part(`${name}Keystone`,transform([0,height+0.08,0]),[1.2,1.15,1.25],trim,{material:'Metal',orientation:ry(yaw)}));
  return model(name,children,children[0]);
}
function lantern(name, position, accent='#f1c775', scale=1) {
  const [x,y,z]=position; const children=[cylinder('Base',[x,y+0.2*scale,z],0.65*scale,0.4*scale,'#314657',{material:'Slate'}),cylinder('Post',[x,y+1.25*scale,z],0.13*scale,2.1*scale,'#bca477',{material:'Metal'}),part('Housing',[x,y+2.45*scale,z],[0.9*scale,0.9*scale,0.9*scale],'#23364f',{material:'Metal'}),part('Light',[x,y+2.45*scale,z+0.48*scale],[0.55*scale,0.55*scale,0.12*scale],accent,{material:'Neon',castShadow:false}),wedge('Roof',[x,y+3.05*scale,z],[1.25*scale,0.45*scale,1.25*scale],'#607482',{material:'Slate'})];light(children[3],accent,0.6,8);return model(name,children,children[0]);
}
function windmill(position, accent='#f1c775') {
  const [x,y,z]=position; const children=[cylinder('Base',[x,y+0.45,z],2.5,0.9,'#33485a',{material:'Slate'}),cylinder('Tower',[x,y+3.2,z],1.45,5.5,'#b99b70',{material:'Slate'}),cylinder('Roof',[x,y+6.2,z],1.9,0.65,'#3c5264',{material:'Metal'}),part('Door',[x,y+1.3,z+1.4],[0.9,2.2,0.14],'#23364f'),part('Window',[x,y+3.8,z+1.45],[0.65,0.8,0.12],accent,{material:'Neon',castShadow:false})];
  const hub=part('Hub',[x,y+5.4,z+1.75],[0.65,0.65,0.65],'#e8d5a1',{shape:'Ball',material:'Metal'});children.push(hub);
  for(let j=0;j<4;j++){const a=j*Math.PI/2;const p=[x+Math.sin(a)*1.8,y+5.4+Math.cos(a)*1.8,z+1.75];children.push(rod(`Blade${j}`,[x,y+5.4,z+1.75],p,0.22,'#d8c395',{material:'Wood'}),part(`Sail${j}`,[p[0],p[1],p[2]],[0.95,1.6,0.22],accent,{material:'SmoothPlastic',orientation:rz(-a)}));}
  return model('Windmill',children,children[0]);
}
function trialBeacon(trial) {
  const [x,y,z]=trial.beacon; const base=cylinder('Beacon',[x,y+0.35,z],2.0,0.7,'#23364f',{material:'Slate',collide:true,query:true}); const prompt=inst('ProximityPrompt','StartTrial',{ActionText:'Начать',ObjectText:trial.name,KeyboardKeyCode:enumValue(101),MaxActivationDistance:10,RequiresLineOfSight:false,HoldDuration:0,Enabled:true});base.children.push(prompt);label(base,`${trial.name.toUpperCase()} • 3 РУНЫ`,trial.accent,{size:[280,62],offset:[0,6,0],textSize:20});
  const children=[base,cylinder('BeaconRim',[x,y+0.76,z],2.15,0.15,'#d9c39a',{material:'Metal'}),arch('TrialArch',[x,y,z],4.4,4.8,trial.accent,Math.atan2(trial.direction[0],trial.direction[2]),{stone:'#607783',trim:'#d9c39a',segments:10})];
  for(let j=0;j<3;j++){const a=j*Math.PI*2/3;children.push(part(`RuneMark${j}`,[x+Math.cos(a)*1.35,y+0.88,z+Math.sin(a)*1.35],[0.45,0.18,0.45],trial.accent,{material:'Neon',orientation:ry(a),castShadow:false}));}
  return model('Beacon',children,base);
}
function trialRune(trial, rune) {
  const [x,y,z]=rune.position; const core=part('Core',[x,y,z],[0.25,0.25,0.25],trial.accent,{material:'Neon',transparency:1,castShadow:false}); const gem=part('Gem',[x,y,z],[0.95,1.25,0.55],trial.accent,{material:'Neon',orientation:rz(Math.PI/4),anchored:false,massless:true,castShadow:false});light(gem,trial.accent,0.75,8);const children=[core,gem,weld(core,gem)];
  const points=[[0,1.2],[0.8,0],[0,-1.2],[-0.8,0]];for(let j=0;j<4;j++){const a=points[j],b=points[(j+1)%4];const ray=rod(`Outline${j}`,[x+a[0],y+a[1],z],[x+b[0],y+b[1],z],0.18,'#f1c775',{material:'Neon',anchored:false,massless:true,castShadow:false});children.push(ray,weld(core,ray));}
  const trigger=part('Trigger',[x,y,z],[4.0,4.0,4.0],'#ffffff',{transparency:1,touch:true,query:false,castShadow:false});children.push(trigger,stringValue('RuneId',rune.id),intValue('Order',rune.order));label(core,String(rune.order),'#f6e4b4',{size:[75,45],offset:[0,2.3,0],max:85,textSize:24});return model(rune.id,children,core);
}
function trialSeal(trial) {
  const p=trial.pads[2].position;const [x,y,z]=p;const core=part('Core',[x,y+3.2,z],[0.3,0.3,0.3],'#f1c775',{material:'Neon',transparency:1,castShadow:false});const children=[core,part('Gem',[x,y+3.2,z],[1.25,1.8,0.65],'#f1c775',{material:'Neon',orientation:rz(Math.PI/4),castShadow:false}),...ring('SealRing',[x,y,z],1.5,0.15,'#f1c775',{count:18,y:0.2})];light(core,'#f1c775',1.0,10);label(core,'ПЕЧАТЬ ВЕТРА','#f6e4b4',{size:[180,48],offset:[0,3.1,0],max:95,textSize:18});return model('Seal',children,core);
}
function beamBar(name, a, b, width, hex, material = 'Neon') {
  const mid = lerp(a, b, 0.5); const delta = b.map((n, i) => n - a[i]); const back = normalize(delta);
  const right = normalize(Math.abs(back[1]) < 0.99 ? cross([0, 1, 0], back) : cross([1, 0, 0], back));
  const up = cross(back, right); const length = Math.hypot(...delta);
  const orientation = [[right[0], up[0], back[0]], [right[1], up[1], back[1]], [right[2], up[2], back[2]]];
  return part(name, mid, [width, width, length], hex, { material, orientation });
}

function groundCover(i, paths) {
  const [x,y,z]=i.position;const r=i.radius;const items=[];const warm=i.theme==='sun'||i.theme==='finish';const moss=warm?mix(i.top,'#52664a',0.25):mix(i.top,'#386e59',0.30);
  const awayFromPath=(a)=>!paths.some(p=>{const dot=Math.cos(a)*p[0]+Math.sin(a)*p[2];return dot>0.88;});
  for(let j=0;j<14;j++){
    const a=j*Math.PI*2/14+0.20;if(!awayFromPath(a))continue;const rr=r-(2.3+(j%3)*0.55);const px=x+Math.cos(a)*rr,pz=z+Math.sin(a)*rr;const angle=a+0.4;const stone=j%3===0;
    if(stone){items.push(wedge(`GroundRock${j}`,[px,y+0.12,pz],[1.3,0.45,1.0],mix(i.rock,'#b3b4a0',0.42),{material:'Slate',orientation:ry(angle)}));items.push(part(`GroundPebble${j}`,[px+0.70,y+0.07,pz+0.33],[0.42,0.18,0.32],mix(i.rock,'#b3b4a0',0.23),{material:'Slate',orientation:ry(angle)}));}
    else {items.push(part(`Moss${j}`,[px,y+0.075,pz],[1.8+(j%2)*0.35,0.16,1.15],moss,{shape:'Ball',material:'Grass',orientation:ry(angle)}));for(let k=0;k<3;k++){const off=(k-1)*0.35;items.push(wedge(`Tuft${j}_${k}`,[px+Math.cos(a+Math.PI/2)*off,y+0.27+(k%2)*0.08,pz+Math.sin(a+Math.PI/2)*off],[0.12,0.55+(k%2)*0.18,0.46],k===1?mix(i.accent,'#537b66',0.35):moss,{material:'Grass',orientation:ry(angle+k*0.25)}));}if(j%4===1){items.push(rod(`Sprig${j}`,[px,y+0.15,pz],[px+0.17,y+0.65,pz],0.06,'#576e51',{material:'Grass'}));items.push(part(`Bloom${j}`,[px+0.17,y+0.70,pz],[0.26,0.13,0.26],warm?'#f1c775':'#d9c39a',{shape:'Ball',material:'SmoothPlastic',castShadow:false}));}}
  }
  return items;
}
function island(i, decorative = false) {
  const [x, y, z] = i.position; const r = i.radius; const children = [];
  const top = cylinder('Top', [x, y - 0.65, z], r, 1.3, i.top, { material: i.theme === 'sun' ? 'Sand' : 'Slate', collide: !decorative, query: !decorative }); children.push(top);
  children.push(cylinder('Rim', [x, y - 1.5, z], r + 0.15, 0.65, mix(i.rock,'#101d34',0.25), { material:'Slate' }));
  children.push(cylinder('RockLayer', [x, y - 3.3, z], r * 0.88, 3.1, i.rock, { material:'Slate' }));
  children.push(cylinder('LowerLayer', [x, y - 5.1, z], r * 0.66, 1.35, mix(i.rock,'#111d34',0.22), { material:'Slate' }));
  children.push(part('RockCore', [x, y - 6.5, z], [r * 0.82, 3.8, r * 0.82], mix(i.rock,'#111d34',0.12), { shape:'Ball', material:'Slate' }));
  const facets = decorative ? 6 : 10;
  for (let j=0;j<facets;j++) {
    const a=j*Math.PI*2/facets; const rr=r*0.71; const h=3.2+(j%2)*0.4; const shade=j%2===0?mix(i.rock,'#b4d5ee',0.12):mix(i.rock,'#111d34',0.18);
    children.push(wedge(`Facet${j}`, [x+Math.cos(a)*rr,y-3.35,z+Math.sin(a)*rr], [r*0.30,h,r*0.25], shade, { material:'Slate', orientation:ry(a) }));
    if (j%2===0) children.push(wedge(`Hanging${j}`, [x+Math.cos(a)*r*0.57,y-6.15,z+Math.sin(a)*r*0.57], [r*0.17,2.3,r*0.18], mix(i.rock,'#111d34',0.25), { material:'Slate', orientation:matrix(Math.PI,a,0) }));
  }
  if (!decorative) {
    children.push(...ring('RimGuide',[x,y,z],r-0.6,0.12,mix(i.accent,'#304862',0.54),{count:36,material:'Metal',y:-1.14}));
    for (let j=0;j<10;j++) {
      const a=j*Math.PI*2/10; const rr=r-1.15;
      children.push(cylinder(`RimLight${j}`, [x+Math.cos(a)*rr,y-0.08,z+Math.sin(a)*rr],0.28,0.18,j%2===0?i.accent:mix(i.accent,'#e6fbff',0.25),{material:'Neon',castShadow:false}));
      if (j%2===0) children.push(wedge(`EdgeStone${j}`,[x+Math.cos(a)*rr,y-0.02,z+Math.sin(a)*rr],[1.1,0.2,1.4],mix(i.top,'#172a41',0.28),{material:'Slate',orientation:ry(a)}));
    }
    for (let j=0;j<12;j++) {
      const a=j*Math.PI*2/12+0.11; const rr=r*(0.68+(j%3)*0.06); const px=x+Math.cos(a)*rr, pz=z+Math.sin(a)*rr;
      if (i.theme==='hub'||i.theme==='mint'||i.theme==='finish') {
        if(j%2===0){children.push(part(`GrassPatch${j}`,[px,y+0.08,pz],[2.0,0.16,1.5],mix(i.top,'#24483c',0.3),{shape:'Ball',material:'Grass',orientation:ry(a)}));for(let k=0;k<2;k++)children.push(wedge(`Grass${j}_${k}`,[px+(k-0.5)*0.3,y+0.2,pz],[0.18,0.35,0.45],mix(i.accent,'#31594a',0.35),{material:'Grass',orientation:ry(a+k*0.6)}));}
      } else {
        children.push(part(`Paver${j}`,[px,y+0.055,pz],[1.2,0.11,0.8],mix(i.top,'#d8e9ff',0.18),{material:'Slate',orientation:ry(a)}));
      }
    }
    const paths=[];if(i.id<5){const next=source.islands[i.id+1];paths.push(normalize([next.position[0]-x,0,next.position[2]-z]));}else{const prev=source.islands[i.id-1];paths.push(normalize([prev.position[0]-x,0,prev.position[2]-z]));}for(const trial of source.trials.filter(t=>t.island===i.id))paths.push(normalize(trial.direction));
    for(const [k,path] of paths.entries())for(let j=0;j<5;j++){const t=3.2+j*1.55;children.push(part(`PathStone${k}_${j}`,[x+path[0]*t,y+0.07,z+path[2]*t],[1.65,0.14,0.9],mix(i.top,'#e4d6b2',0.22),{material:'Slate',orientation:ry(Math.atan2(path[0],path[2]))}));}
    children.push(...groundCover(i,paths));
  }
  return model(decorative ? `Distant_${i.position.join('_')}` : `Island${i.id}`, children, top);
}

function tree(name, position, accent = '#75e2aa', scale = 1) {
  const [x,y,z]=position;const children=[];const dark=mix(accent,'#173b3a',0.38),mid=mix(accent,'#24574b',0.18),pale=mix(accent,'#e1f2cb',0.28);
  const top=[x+0.55*scale,y+4.2*scale,z];children.push(rod('Trunk',[x,y+0.15*scale,z],top,0.65*scale,'#795f54',{material:'Wood'}));
  for(let j=0;j<4;j++){const a=j*Math.PI/2+0.4;children.push(rod(`Root${j}`,[x,y+0.25*scale,z],[x+Math.cos(a)*1.1*scale,y+0.08*scale,z+Math.sin(a)*1.1*scale],0.32*scale,'#654d45',{material:'Wood'}));}
  for(let j=0;j<3;j++){const a=-0.5+j*0.6;const end=[x+0.6*scale+Math.cos(a)*1.9*scale,y+(4.0+j*0.25)*scale,z+Math.sin(a)*1.5*scale];children.push(rod(`Branch${j}`,top,end,0.25*scale,'#795f54',{material:'Wood'}));children.push(part(`Leaf${j}`,end,[3.2*scale,1.6*scale,2.7*scale],j===0?dark:j===1?accent:mid,{shape:'Ball',material:'Grass',orientation:ry(a)}));}
  children.push(part('Crown',[x+0.35*scale,y+5.15*scale,z],[2.8*scale,1.45*scale,2.5*scale],pale,{shape:'Ball',material:'Grass'}));
  for(let j=0;j<3;j++){const a=j*1.2;children.push(wedge(`LeafTip${j}`,[x+1.4*scale+Math.cos(a)*0.7*scale,y+4.45*scale,z+Math.sin(a)*1.1*scale],[1.1*scale,0.5*scale,1.5*scale],j%2===0?accent:pale,{material:'Grass',orientation:ry(a)}));}
  return model(name,children,children[0]);
}

function mushroom(name, position, accent = '#ff8fb4', scale = 1) {
  const [x,y,z]=position; const children=[]; const dark=mix(accent,'#37234b',0.28), pale=mix(accent,'#fff4df',0.6);
  children.push(rod('Stem',[x,y+0.1*scale,z],[x-0.12*scale,y+1.6*scale,z],0.67*scale,'#f1d8bc',{material:'Wood'}));
  children.push(cylinder('Collar',[x-0.05*scale,y+1.15*scale,z],0.46*scale,0.18*scale,'#dcb6a2'));
  children.push(cylinder('Gill',[x-0.08*scale,y+1.8*scale,z],1.25*scale,0.22*scale,dark,{material:'Wood'}));
  children.push(part('Cap',[x-0.08*scale,y+2.02*scale,z],[3.25*scale,1.35*scale,3.05*scale],accent,{shape:'Ball'}));
  children.push(part('CapTop',[x-0.08*scale,y+2.42*scale,z],[2.35*scale,0.5*scale,2.25*scale],mix(accent,'#ffe8e2',0.22),{shape:'Ball'}));
  for(let j=0;j<7;j++){const a=j*Math.PI*2/7; const rr=(j%2===0?0.75:1.0)*scale; children.push(part(`Spot${j}`,[x-0.08*scale+Math.cos(a)*rr,y+2.47*scale-(j%2)*0.12*scale,z+Math.sin(a)*rr],[0.44*scale,0.13*scale,0.4*scale],pale,{shape:'Ball',orientation:ry(a)}));}
  return model(name,children,children[0]);
}

function crystalShard(name, position, height, width, accent, tilt=0, yaw=0) {
  const [x,y,z]=position; const children=[]; const dark=mix(accent,'#20305f',0.42), pale=mix(accent,'#f4eeff',0.52); const h=height*0.70;
  const center=part(`${name}Core`,[x,y+height*0.38,z],[width*0.62,h,width*0.62],accent,{material:'Glass',transparency:0.18,orientation:matrix(0,yaw,tilt)});
  for(let j=0;j<4;j++){
    const a=j*Math.PI/2+yaw; const rr=width*0.24;
    children.push(wedge(`${name}Facet${j}`,[x+Math.cos(a)*rr,y+height*0.36,z+Math.sin(a)*rr],[width*0.62,h,width*0.65],j%2===0?accent:dark,{material:'Glass',transparency:0.13,orientation:matrix(0,a,tilt)}));
  }
  children.push(wedge(`${name}TipA`,[x,y+height*0.82,z+width*0.12],[width*0.76,height*0.36,width*0.55],pale,{material:'Glass',transparency:0.12,orientation:matrix(0,yaw,tilt)}));
  children.push(wedge(`${name}TipB`,[x,y+height*0.82,z-width*0.12],[width*0.76,height*0.36,width*0.55],accent,{material:'Glass',transparency:0.12,orientation:matrix(0,yaw+Math.PI,tilt)}));
  children.push(rod(`${name}Vein`,[x,y+0.1,z],[x,y+height*0.83,z],width*0.12,mix(accent,'#ffffff',0.45),{material:'Neon',castShadow:false}));
  return [center,...children];
}
function crystal(name, position, accent = '#b8a1ff', scale = 1) {
  const [x,y,z]=position; const core=part('Core',[x,y+0.18*scale,z],[0.3,0.3,0.3],accent,{material:'Neon',transparency:1,castShadow:false}); light(core,accent,0.8,9); particles(core,accent,{rate:3,speed:[0.35,1.1],lifetime:[1,1.8],spread:[20,20]});
  const children=[core,cylinder('Base',[x,y+0.18*scale,z],1.25*scale,0.36*scale,mix(accent,'#26314f',0.65),{material:'Slate'}),...crystalShard('Main',[x,y+0.25*scale,z],4.8*scale,1.1*scale,accent,0.08,0.3),...crystalShard('Left',[x-1.15*scale,y+0.15*scale,z+0.35*scale],2.8*scale,0.75*scale,mix(accent,'#82c7ff',0.22),0.25,0.7),...crystalShard('Right',[x+1.05*scale,y+0.1*scale,z-0.3*scale],2.0*scale,0.65*scale,mix(accent,'#ffb9f4',0.18),-0.28,-0.4)];
  return model(name,children,core);
}

function flag(name, position, accent, index) {
  const [x,y,z]=position; const pad=part('Pad',[x,y+0.1,z],[7.4,0.2,7.4],mix(accent,'#20375c',0.72),{material:'Slate',touch:true,query:true});
  particles(pad,accent,{rate:6,speed:[0.6,1.8],lifetime:[1.2,2.2]}); if(index>0) label(pad,`${String(index).padStart(2,'0')}  /  ${source.islands[index].name.toUpperCase()}`,accent,{size:[280,66],offset:[0,7,0]});
  const children=[pad,cylinder('PadTop',[x,y+0.25,z],3.05,0.15,mix(accent,'#20375c',0.52),{material:'Metal'}),...ring('CheckpointRing',[x,y,z],3.15,0.15,accent,{count:28,y:0.34}),cylinder('Pole',[x+2.4,y+3.2,z],0.13,6.4,'#e8f1ff',{material:'Metal'}),cylinder('PoleBase',[x+2.4,y+0.35,z],0.75,0.7,'#233652',{material:'Metal'}),part('Flag',[x+3.75,y+5.5,z],[2.45,1.35,0.18],accent,{material:'SmoothPlastic'}),wedge('Pennant',[x+5.25,y+5.5,z],[0.85,1.35,0.18],mix(accent,'#fff2f8',0.25),{material:'SmoothPlastic',orientation:rz(Math.PI/2)}),part('FlagMark',[x+3.6,y+5.5,z+0.11],[0.3,0.7,0.05],'#fff0d3',{material:'Neon',orientation:rz(-0.38)})];
  const screen=part('CheckpointScreen',[x,y+0.36,z],[3.2,0.08,3.2],'#172b48',{material:'SmoothPlastic'}); children.push(screen);
  const screenFrame=guiFrame('CheckpointPattern',[1,0,1,0],[0,0,0,0],'#172b48',{transparency:1,radius:120}); screenFrame.children.push(guiFrame('InnerRing',[1,-28,1,-28],[0,14,0,14],'#172b48',{transparency:1,radius:120,strokeHex:accent,strokeWidth:6})); screenFrame.children.push(guiFrame('Center',[0,46,0,46],[0,105,0,105],accent,{radius:10,rotation:45})); surfaceGui(screen,'CheckpointTexture','Top',[screenFrame]);
  return model(name,children,pad);
}

function portal(position, accent) {
  const [x,y,z]=position; const children=[]; const radius=7; const segments=28;
  for(let j=0;j<segments;j++){
    const a=j*Math.PI*2/segments,b=(j+1)*Math.PI*2/segments;
    children.push(rod(`Ring${j}`,[x+Math.cos(a)*radius,y+8+Math.sin(a)*radius,z],[x+Math.cos(b)*radius,y+8+Math.sin(b)*radius,z],0.58,j%3===0?'#d9c39a':'#607783',{material:j%3===0?'Metal':'Slate'}));
    if(j%2===0) children.push(rod(`Outer${j}`,[x+Math.cos(a)*(radius-0.65),y+8+Math.sin(a)*(radius-0.65),z],[x+Math.cos(b)*(radius-0.65),y+8+Math.sin(b)*(radius-0.65),z],0.18,accent,{material:'Neon',castShadow:false}));
  }
  children.push(part('PortalHaze',[x,y+8,z],[0.22,11.6,11.6],accent,{shape:'Cylinder',material:'Glass',transparency:0.83,orientation:ry(Math.PI/2),castShadow:false}));
  children.push(part('PortalCore',[x,y+8,z],[0.12,8.8,8.8],mix(accent,'#ffffff',0.32),{shape:'Cylinder',material:'Glass',transparency:0.92,orientation:ry(Math.PI/2),castShadow:false}));
  children.push(cylinder('PortalFloor',[x,y+0.25,z],5.8,0.5,'#263a62',{material:'Metal',collide:true})); children.push(...ring('PortalFloorRing',[x,y,z],5.1,0.18,accent,{count:28,y:0.52}));
  for(const sign of [-1,1]){children.push(cylinder(`Pillar${sign}`,[x+sign*6.6,y+1.2,z],0.72,2.4,'#607783',{material:'Slate'}),cylinder(`PillarCap${sign}`,[x+sign*6.6,y+2.5,z],0.9,0.3,'#d9c39a',{material:'Metal'}));}
  const gateChildren=[];for(let j=0;j<3;j++){gateChildren.push(part(`GateBar${j}`,[x+(j-1)*2.2,y+7.4,z],[0.28,8.0,0.28],'#f1c775',{material:'Neon',castShadow:false}),part(`GateSocket${j}`,[x+(j-1)*2.2,y+1.0,z],[0.8,0.8,0.8],'#d9c39a',{material:'Metal',orientation:rz(Math.PI/4)}));}children.push(model('Gate',gateChildren));
  const emitter=part('PortalEmitter',[x,y+8,z],[0.3,0.3,0.3],accent,{material:'Neon',transparency:1,castShadow:false}); particles(emitter,accent,{rate:12,speed:[1,3.5],lifetime:[1,2.5],spread:[180,180],acceleration:[0,1,0]}); light(emitter,accent,1.4,17); children.push(emitter); label(emitter,'ФИНИШ • 3 ПЕЧАТИ ВЕТРА','#f6e4b4',{size:[320,62],offset:[0,9,0]}); return model('Portal',children,emitter);
}

function star(idNumber, position, stage) {
  const [x,y,z]=position; const core=part('Core',[x,y,z],[0.3,0.3,0.3],'#ffe487',{material:'Neon',transparency:1,castShadow:false}); const orb=part('Orb',[x,y,z],[0.65,0.65,0.65],'#ffe58d',{shape:'Ball',material:'Neon',anchored:false,massless:true,castShadow:false}); light(orb,'#ffe58d',0.8,7); const children=[core,orb,weld(core,orb)];
  const points=[]; for(let j=0;j<10;j++){const a=j*Math.PI/5;const rr=j%2===0?1.12:0.48;points.push([x+Math.sin(a)*rr,y+Math.cos(a)*rr,z]);}
  for(let j=0;j<10;j++){const ray=rod(`Ray${j}`,points[j],points[(j+1)%10],0.19,j%2===0?'#ffd36b':'#fff0a3',{material:'Neon',anchored:false,massless:true,castShadow:false});children.push(ray,weld(core,ray));}
  children.push(part('Trigger',[x,y,z],[4.2,4.2,4.2],'#ffffff',{transparency:1,touch:true,query:false,castShadow:false})); const m=model(`Star${String(idNumber).padStart(2,'0')}`,children,core);m.children.push(intValue('Stage',stage),stringValue('StarId',`S${String(idNumber).padStart(2,'0')}`));return m;
}

function padParts(name, position, accent, size, kind, index, moving=false) {
  const [x,y,z]=position; const anchored=!moving; const hazard=kind==='crumble'; const movingColor=kind==='moving';
  const pad=part('Platform',[x,y-0.38,z],[size,0.76,size],hazard?'#3b304e':movingColor?'#34485d':'#2a3b4b',{anchored,collide:true,touch:hazard,query:true,material:'Slate'});
  const surface=part('Surface',[x,y+0.04,z],[size-0.22,0.10,size-0.22],hazard?'#683f62':movingColor?'#527184':index%2===0?'#8e9a91':'#7f918b',{anchored,material:'Slate',massless:moving});
  const edge=part('Edge',[x,y-0.68,z],[size+0.08,0.15,size+0.08],hazard?'#ff6b86':movingColor?'#8fd5e8':'#b89b6b',{anchored,material:hazard||movingColor?'Neon':'Metal',massless:moving,castShadow:false});
  const children=[pad,surface,edge]; if(moving) children.push(weld(pad,surface),weld(pad,edge));
  for(const sx of [-1,1]) for(const sz of [-1,1]) {const bolt=part(`Bolt${sx}${sz}`,[x+sx*(size/2-0.36),y+0.12,z+sz*(size/2-0.36)],[0.22,0.09,0.22],hazard?'#ffd6a0':'#d8efff',{anchored,material:'Metal',massless:moving,castShadow:false});children.push(bolt);if(moving)children.push(weld(pad,bolt));}
  const marker=part('Marker',[x,y+0.13,z],[0.38,0.10,0.38],hazard?'#ffd6a0':movingColor?'#fff1bd':'#d9c39a',{anchored,material:hazard||movingColor?'Neon':'Metal',massless:moving,castShadow:false}); children.push(marker); if(moving) children.push(weld(pad,marker));
  padTexture(surface,accent,kind); return {pad,surface,edge,marker,children};
}
function movingPad(name, position, accent, axis, amplitude, speed, phase, size) {
  const [x,y,z]=position; const parts=padParts(name,position,accent,size,'moving',1,true); const pad=parts.pad;
  const attachment=inst('Attachment','Target',{CFrame:cf([0,0,0])}); pad.children.push(attachment);
  pad.children.push(inst('AlignPosition','Move',{Attachment0:ref(attachment.referent),Mode:enumValue(0),Position:vector([x,y-0.38,z]),MaxForce:1000000,MaxVelocity:18,Responsiveness:45,RigidityEnabled:false,ApplyAtCenterOfMass:true,ReactionForceEnabled:false}));
  pad.children.push(inst('AlignOrientation','KeepLevel',{Attachment0:ref(attachment.referent),Mode:enumValue(0),CFrame:cf([0,0,0]),MaxTorque:1000000,MaxAngularVelocity:8,Responsiveness:45,RigidityEnabled:false}));
  return model(name,[...parts.children,inst('Vector3Value','Axis',{Value:vector(axis)}),inst('NumberValue','Amplitude',{Value:amplitude}),inst('NumberValue','Speed',{Value:speed}),inst('NumberValue','Phase',{Value:phase})],pad);
}
function staticPad(name, position, accent, index, size, kind='static') {
  const parts=padParts(name,position,accent,size,kind,index,false); return model(name,parts.children,parts.pad);
}

function fan(name, position, accent, direction, size) {
  const [x,y,z]=position; const side=normalize([-direction[2],0,direction[0]]); const px=x+side[0]*(size/2+1.4),pz=z+side[2]*(size/2+1.4); const rotor=part('Rotor',[px,y+3.0,pz],[0.45,0.45,0.45],accent,{material:'Neon',castShadow:false});
  const children=[rotor,cylinder('Base',[px,y+0.35,pz],0.9,0.7,'#233a5f',{material:'Metal'}),cylinder('Stand',[px,y+1.65,pz],0.23,2.6,'#779ab5',{material:'Metal'})];
  for(let j=0;j<4;j++){const a=j*Math.PI/2;const blade=part(`Blade${j}`,[px+Math.sin(a)*1.1,y+3+Math.cos(a)*1.1,pz],[0.7,1.9,0.24],j%2===0?accent:'#9eeaff',{material:'Neon',anchored:false,massless:true,orientation:rz(-a),castShadow:false});children.push(blade,weld(rotor,blade));}
  children.push(part('Hub',[px,y+3,pz],[0.6,0.6,0.6],'#effcff',{shape:'Ball',material:'Neon',anchored:false,massless:true,castShadow:false}));children.push(weld(rotor,children[children.length-1]));
  const trigger=part('Trigger',[x,y+1.05,z],[size,2.1,size],accent,{material:'Neon',transparency:0.9,touch:true,query:false,castShadow:false}); particles(trigger,accent,{rate:8,speed:[2,4],lifetime:[0.6,1.0],spread:[15,15],acceleration:[0,3,0]});children.push(trigger,stringValue('FanId',name),inst('Vector3Value','Direction',{Value:vector(direction)})); return model(name,children,rotor);
}

function spinner(data) {
  const [x,y,z]=data.position; const accent=data.accent; const root=part('Rotor',[x,y+1.15,z],[0.25,0.25,0.25],accent,{material:'Neon',transparency:1,castShadow:false}); const rotorChildren=[root];
  for(const sign of [-1,1]){const end=[x+sign*data.radius,y+1.15,z];rotorChildren.push(rod(`Arm${sign}`,[x,y+1.15,z],end,0.48,accent,{material:'Neon',castShadow:false}),part(`Head${sign}`,[end[0],end[1],end[2]],[0.95,0.95,0.95],mix(accent,'#fff4e5',0.3),{shape:'Ball',material:'Neon',castShadow:false}));}
  const rotor=model('RotorModel',rotorChildren,root); const base=cylinder('Base',[x,y+0.3,z],1.2,0.6,'#233a5f',{material:'Metal'}); const hub=cylinder('Hub',[x,y+0.9,z],0.55,0.65,accent,{material:'Neon',castShadow:false});
  const children=[base,hub,...ring('SpinnerRing',[x,y,z],data.radius+0.35,0.13,mix(accent,'#263953',0.5),{count:36,material:'Metal',y:0.08}),rotor,stringValue('SpinnerId',data.id),inst('NumberValue','Radius',{Value:data.radius}),inst('NumberValue','Speed',{Value:data.speed})];
  return model(data.id,children,base);
}

function kiosk(position) {
  const [x,y,z]=position; const base=part('Counter',[x,y+1.15,z],[6,2.3,3.2],'#26395f',{collide:true,query:true,material:'Slate'}); const prompt=inst('ProximityPrompt','OpenShop',{ActionText:'Открыть',ObjectText:'Магазин следов',KeyboardKeyCode:enumValue(101),MaxActivationDistance:10,RequiresLineOfSight:false,HoldDuration:0,Enabled:true}); base.children.push(prompt); label(base,'МАГАЗИН СЛЕДОВ','#ffb9d8',{size:[240,52],offset:[0,6,0]});
  const screen=part('Screen',[x,y+1.25,z+1.63],[4.75,1.05,0.10],'#14253f',{material:'SmoothPlastic'}); const panel=guiFrame('ScreenPattern',[1,0,1,0],[0,0,0,0],'#14253f',{radius:14,strokeHex:'#d9c39a',strokeWidth:4}); panel.children.push(guiFrame('ScreenStripe',[0.13,0,0.65,0],[0.13,0,0.18,0],'#75e8cb',{radius:8})); panel.children.push(guiFrame('ScreenStripe2',[0.13,0,0.65,0],[0.42,0,0.18,0],'#8fd5e8',{radius:8})); panel.children.push(guiFrame('ScreenStripe3',[0.13,0,0.65,0],[0.71,0,0.18,0],'#f1c775',{radius:8})); surfaceGui(screen,'DisplayTexture','Back',[panel],{size:[256,80]});
  const children=[base,screen,part('CounterRim',[x,y+2.42,z],[6.4,0.28,3.6],'#d9c39a',{material:'Metal'}),cylinder('CounterFoot',[x,y+0.15,z],2.7,0.3,'#172b49',{material:'Slate'}),crystal('Display',[x,y+2.6,z],'#75e8cb',0.5)];
  children.push(part('Canopy',[x,y+4.45,z-0.65],[6.4,0.42,3.8],'#426e62',{material:'Wood'}),part('CanopyTrim',[x,y+4.7,z-0.65],[6.6,0.18,4.0],'#d9c39a',{material:'Metal'}));
  for(const sign of [-1,1]){children.push(cylinder(`Post${sign}`,[x+sign*2.55,y+3.0,z-1.1],0.14,3.0,'#bca477',{material:'Metal'}),wedge(`CanopySupport${sign}`,[x+sign*2.1,y+4.0,z-1.0],[1.3,0.65,0.7],'#527b70',{material:'Wood',orientation:ry(sign<0?Math.PI/2:-Math.PI/2)}));}
  return model('ShopKiosk',children,base);
}

function gift(position) {
  const [x,y,z]=position; const box=part('Gift',[x,y+1.05,z],[2.9,2.1,2.5],'#765545',{collide:true,query:true,material:'Wood'}); const prompt=inst('ProximityPrompt','ClaimDaily',{ActionText:'Забрать',ObjectText:'Подарок +25',KeyboardKeyCode:enumValue(101),MaxActivationDistance:10,RequiresLineOfSight:false,HoldDuration:0,Enabled:true});box.children.push(prompt);light(box,'#f1c775',0.8,9);particles(box,'#f1c775',{rate:3});label(box,'ПОДАРОК +25','#f6e4b4',{size:[190,48],offset:[0,4.5,0]});
  const children=[box,part('Lid',[x,y+2.22,z],[3.1,0.65,2.7],'#8b624b',{material:'Wood'}),part('LidTrim',[x,y+2.6,z],[3.25,0.18,2.85],'#d9c39a',{material:'Metal'}),part('Clasp',[x,y+1.75,z+1.3],[0.55,0.75,0.18],'#f1c775',{material:'Metal'}),part('ClaspCore',[x,y+1.75,z+1.42],[0.22,0.3,0.08],'#fff1bc',{material:'Neon',castShadow:false})];
  for(const sign of [-1,1]){children.push(part(`Band${sign}`,[x+sign*1.05,y+1.1,z],[0.28,2.15,2.62],'#bca477',{material:'Metal'}),part(`LidBand${sign}`,[x+sign*1.05,y+2.24,z],[0.28,0.65,2.82],'#d9c39a',{material:'Metal'}));}
  return model('DailyGift',children,box);
}

function observatory(position) {
  const [x,y,z]=position; const children=[]; const base=cylinder('Base',[x,y+0.45,z],3.8,0.9,'#253d64',{collide:true,material:'Slate'});children.push(base,cylinder('Wall',[x,y+2.35,z],2.95,3.1,'#6489ae',{material:'Slate'}),cylinder('DomeRim',[x,y+4.0,z],3.25,0.35,'#9be8ff',{material:'Metal'}),part('Dome',[x,y+4.9,z],[6.2,3.0,6.2],'#83c8e8',{shape:'Ball',material:'Glass',transparency:0.18}));
  for(let j=0;j<8;j++){const a=j*Math.PI/4;children.push(cylinder(`Column${j}`,[x+Math.cos(a)*2.65,y+2.5,z+Math.sin(a)*2.65],0.13,3.0,j%2===0?'#b9e4f6':'#7699bd',{material:'Metal'}));}
  children.push(part('Door',[x,y+1.65,z+2.92],[1.35,2.7,0.12],'#14253f'),part('DoorGlow',[x,y+1.75,z+3.0],[0.7,1.8,0.06],'#9be8ff',{material:'Neon',transparency:0.3,castShadow:false}));
  children.push(rod('Telescope',[x-0.6,y+6.2,z-1.5],[x+0.9,y+6.8,z+2.0],0.85,'#e5f6ff',{material:'Metal'}),rod('Lens',[x+0.75,y+6.75,z+1.8],[x+1.15,y+6.9,z+2.35],1.0,'#7ce9ff',{material:'Glass',transparency:0.15}),part('LensLight',[x+1.2,y+6.9,z+2.4],[0.4,0.4,0.12],'#d9fbff',{shape:'Ball',material:'Neon',castShadow:false})); return model('Observatory',children,base);
}

function cloud(c) { const [x,y,z]=c.position; const s=c.scale; return model('Cloud',[part('Puff1',[x,y,z],[12*s,3.2*s,7*s],'#9eb9e4',{shape:'Ball',transparency:0.28,castShadow:false}),part('Puff2',[x-4.8*s,y+0.8*s,z-0.3*s],[7*s,3.8*s,6*s],'#c8d8fa',{shape:'Ball',transparency:0.24,castShadow:false}),part('Puff3',[x+4.7*s,y+0.5*s,z+0.5*s],[7*s,3.2*s,6*s],'#aec8ed',{shape:'Ball',transparency:0.27,castShadow:false}),part('Puff4',[x+0.3*s,y+1.4*s,z-0.4*s],[5.8*s,3.2*s,5.2*s],'#d8e7ff',{shape:'Ball',transparency:0.23,castShadow:false}),part('Puff5',[x-1.8*s,y-0.45*s,z+1.3*s],[8*s,2.3*s,5*s],'#8faee0',{shape:'Ball',transparency:0.32,castShadow:false})]); }

function computeData() {
  const data={title:source.title,version:source.version,difficulty:'Сложный',spawn:source.spawn,islands:source.islands.map(i=>({...i})),pads:[],stars:[],fans:[],movers:[],crumbles:[],spinners:[],trials:[],checkpoints:[]};
  for(const islandData of source.islands) data.checkpoints.push({id:islandData.id,name:islandData.name,position:islandData.position,spawn:islandData.id===0?source.spawn.position:add(islandData.position,[0,0,3])});
  let starNumber=1; let moverNumber=1; let fanNumber=1; let crumbleNumber=1;
  for(const [segmentIndex,segment] of source.segments.entries()) {
    const a=source.islands[segment.from], b=source.islands[segment.to]; const dir=normalize([b.position[0]-a.position[0],0,b.position[2]-a.position[2]]); const side=[-dir[2],0,dir[0]];
    const start=add(a.position,mul(dir,a.radius-2)); const end=add(b.position,mul(dir,-(b.radius-2)));
    for(let j=1;j<=segment.steps;j++) {
      const t=j/(segment.steps+1); const position=add(lerp(start,end,t),mul(side,(j%2===1?1:-1)*segment.zigzag)); const id=`P${segment.from}${segment.to}_${j}`; const moving=segment.moving.includes(j); const windy=segment.fans.includes(j); const crumble=segment.crumble.includes(j);
      const pad={id,segment:[segment.from,segment.to],step:j,position,accent:b.accent,size:segment.padSize,kind:moving?'moving':crumble?'crumble':windy?'fan':'static',side}; data.pads.push(pad);
      data.stars.push({id:`S${String(starNumber).padStart(2,'0')}`,position:add(position,[0,2.7,0]),stage:segment.from,bonus:false,pad:id});starNumber++;
      if(moving){const amplitude=2.7+(segmentIndex>=3?0.3:0);data.movers.push({id:`Mover${String(moverNumber).padStart(2,'0')}`,pad:id,position,axis:side,amplitude,speed:0.78+(moverNumber%3)*0.10,phase:moverNumber*1.1,accent:b.accent,size:segment.padSize});moverNumber++;}
      if(windy){data.fans.push({id:`Fan${String(fanNumber).padStart(2,'0')}`,pad:id,position,direction:dir,accent:b.accent,size:segment.padSize});fanNumber++;}
      if(crumble){data.crumbles.push({id:`Crumble${String(crumbleNumber).padStart(2,'0')}`,pad:id,position,accent:b.accent,size:segment.padSize});crumbleNumber++;}
    }
    for(const bonus of source.bonusStars.filter(s=>s.segment===segmentIndex)) {const pad=data.pads.find(p=>p.segment[0]===segment.from&&p.segment[1]===segment.to&&p.step===bonus.step);if(!pad)continue;const pos=add(pad.position,mul(side,bonus.offset));pos[1]+=3.2;data.stars.push({id:`S${String(starNumber).padStart(2,'0')}`,position:pos,stage:bonus.stage,bonus:true});starNumber++;}
  }
  const offsets=[[-5,0,3],[5,0,-3],[0,0,-7]];
  for(const i of source.islands){for(const off of offsets){const pos=add(i.position,off);pos[1]+=2.7;data.stars.push({id:`S${String(starNumber).padStart(2,'0')}`,position:pos,stage:i.id,bonus:false});starNumber++;}}
  for(const spinner of source.spinners){const i=source.islands[spinner.island];data.spinners.push({id:spinner.id,island:spinner.island,position:add(i.position,spinner.offset),center:i.position,radius:spinner.radius,speed:spinner.speed,accent:i.accent});}
  for(const trial of source.trials){const island=source.islands[trial.island];const dir=normalize(trial.direction);const side=[-dir[2],0,dir[0]];const beacon=add(island.position,mul(dir,island.radius-4));const pads=[];const runes=[];for(let j=1;j<=3;j++){const position=add(island.position,mul(dir,island.radius+3+(j-1)*7));position[1]+=j*1.5;const offset=(j===2?-1.4:j===3?1.0:0);position[0]+=side[0]*offset;position[2]+=side[2]*offset;const id=`${trial.id}_P${j}`;const moving=trial.id==='moon'&&j===2;const crumble=trial.id==='observatory'&&j===2;const kind=moving?'moving':crumble?'crumble':'trial';pads.push({id,position,size:5.0-j*0.2,kind});runes.push({id:`${trial.id}_R${j}`,position:add(position,[0,2.3,0]),order:j,pad:id});if(moving)data.movers.push({id:'TrialMoverMoon',pad:id,trial:trial.id,position,axis:side,amplitude:1.45,speed:1.15,phase:0.8,accent:trial.accent,size:5.0-j*0.2});if(crumble)data.crumbles.push({id:'TrialCrumbleObservatory',pad:id,trial:trial.id,position,accent:trial.accent,size:5.0-j*0.2});}data.trials.push({id:trial.id,name:trial.name,island:trial.island,direction:dir,beacon,time:trial.time,reward:trial.reward,accent:trial.accent,hint:trial.hint,pads,runes});}
  return data;
}

export function createScene() {
  counter=1; visuals=[]; const data=computeData();
  const islands=folder('Islands',source.islands.map(i=>island(i)));
  const pathFolder=folder('Path'); const moverFolder=folder('Movers'); const fanFolder=folder('Fans'); const hazardFolder=folder('Hazards',data.spinners.map(spinner)); const trialFolder=folder('Trials'); const starFolder=folder('Stars'); const checkpointFolder=folder('Checkpoints'); const decor=folder('Decor'); const hub=folder('Hub'); const clouds=folder('Clouds',source.clouds.map(cloud));
  for(const pad of data.pads){const mover=data.movers.find(m=>m.pad===pad.id);const fanData=data.fans.find(f=>f.pad===pad.id);if(mover){moverFolder.children.push(movingPad(mover.id,pad.position,pad.accent,mover.axis,mover.amplitude,mover.speed,mover.phase,pad.size));}else{pathFolder.children.push(staticPad(pad.id,pad.position,pad.accent,pad.step,pad.size,pad.kind));}if(fanData)fanFolder.children.push(fan(fanData.id,pad.position,pad.accent,fanData.direction,pad.size));}
  for(const trial of data.trials){const pads=folder('Pads',trial.pads.map((p,j)=>{const mover=data.movers.find(m=>m.trial===trial.id&&m.pad===p.id);return mover?movingPad(p.id,p.position,trial.accent,mover.axis,mover.amplitude,mover.speed,mover.phase,p.size):staticPad(p.id,p.position,trial.accent,j+1,p.size,p.kind);}));const runes=folder('Runes',trial.runes.map(r=>trialRune(trial,r)));trialFolder.children.push(model(trial.id,[trialBeacon(trial),pads,runes,trialSeal(trial),stringValue('TrialId',trial.id),intValue('Island',trial.island)]));}
  for(const [index,s] of data.stars.entries()) starFolder.children.push(star(index+1,s.position,s.stage));
  for(const i of source.islands){if(i.id===0)continue;checkpointFolder.children.push(flag(`Checkpoint${i.id}`,i.position,i.accent,i.id));}
  const startFlag=flag('Checkpoint0',source.islands[0].position,source.islands[0].accent,0); label(startFlag.children[0],'СТАРТ • 0 / 5','#70ffe0',{size:[230,50],offset:[0,6,0]}); checkpointFolder.children.push(startFlag);
  decor.children.push(portal(source.islands[5].position,'#ffbce1'));
  for(const i of source.islands){const [x,y,z]=i.position;const r=i.radius; if(i.theme==='hub'){
    hub.children.push(kiosk([x+11,y,z+4]));hub.children.push(gift([x-11,y,z+4]));
    hub.children.push(tree('HubTree1',[x-12,y,z-9],'#75b999',1.05));hub.children.push(tree('HubTree2',[x+12,y,z-10],'#6aa88d',0.8));hub.children.push(arch('Gateway',[x-10,y,z-13],8.5,8.5,'#75e8cb',Math.atan2(-0.61,-0.79),{stone:'#607783',trim:'#d9c39a',segments:14}),lantern('HubLantern1',[x-6,y,z+8],'#f1c775',0.85),lantern('HubLantern2',[x+6,y,z+8],'#f1c775',0.85));
    const sign=part('WelcomeBoard',[x-7,y+4.5,z+13],[10,4.8,0.7],'#24395f',{collide:false,material:'Slate'});
    const signPanel=guiFrame('WelcomePanel',[1,0,1,0],[0,0,0,0],'#172b3d',{radius:12,strokeHex:'#75e8cb',strokeWidth:3});
    signPanel.children.push(inst('TextLabel','Title',{Size:udim2(1,-18,0,45),Position:udim2(0,9,0,30),BackgroundTransparency:1,BorderSizePixel:0,Text:'НЕБОПРЫГ',TextColor3:color('#f4f9ff'),TextSize:32,FontFace:font(true),TextXAlignment:enumValue(E.textX.Center),TextYAlignment:enumValue(E.textY.Center)}),inst('TextLabel','Subtitle',{Size:udim2(1,-18,0,25),Position:udim2(0,9,0,86),BackgroundTransparency:1,BorderSizePixel:0,Text:'САДЫ ВЕТРА • 8+',TextColor3:color('#75e8cb'),TextSize:18,FontFace:font(true),TextXAlignment:enumValue(E.textX.Center),TextYAlignment:enumValue(E.textY.Center)}));surfaceGui(sign,'WelcomeTexture','Back',[signPanel],{size:[320,150]});
    hub.children.push(model('Welcome',[sign,cylinder('SignPost1',[x-10,y+2,z+13],0.18,4,'#8deedb',{material:'Metal'}),cylinder('SignPost2',[x-4,y+2,z+13],0.18,4,'#8deedb',{material:'Metal'}),part('SignTrim',[x-7,y+6.8,z+13],[10.5,0.22,0.8],'#70ffe0',{material:'Neon'})],sign));

  }else if(i.theme==='mint'){
    decor.children.push(tree('MintTree1',[x-9,y,z-6],'#7fb99a',1.05),tree('MintTree2',[x+10,y,z-7],'#629d82',0.9),lantern('MintLantern',[x-9,y,z+8],'#f1c775',1),arch('MintRuin',[x+8,y,z+5],6.5,6.0,'#8adbb3',0.3,{stone:'#607783',trim:'#d9c39a'}));
  }else if(i.theme==='moon'){
    decor.children.push(crystal('MoonCrystal',[x-9,y,z-6],'#b9a6e8',1.1),arch('MoonRuin',[x+8,y,z+6],7,7.2,'#b9a6e8',0.2,{stone:'#5e607d',trim:'#d9c39a'}),lantern('MoonLantern',[x-9,y,z+8],'#b9a6e8',0.9));
  }else if(i.theme==='sun'){
    decor.children.push(windmill([x-8,y,z-6]),tree('SunTree',[x+10,y,z-7],'#bda16a',0.8),lantern('SunLantern',[x-9,y,z+8],'#f1c775',1));
  }else if(i.theme==='observatory'){
    decor.children.push(observatory([x-8,y,z-7]),crystal('ObservatoryCrystal',[x+10,y,z-7],'#8fd5e8',0.75),lantern('ObservatoryLantern',[x-9,y,z+8],'#8fd5e8',0.9));
  }else if(i.theme==='finish'){
    decor.children.push(crystal('FinishCrystal1',[x-13,y,z-6],'#e5a8c4',0.9),crystal('FinishCrystal2',[x+13,y,z-7],'#b9a6e8',0.8),tree('FinishTree',[x-12,y,z+9],'#a77d99',0.8),lantern('FinishLantern',[x+11,y,z+8],'#f1c775',1));
  }}
  for(const d of source.distantIslands) decor.children.push(island(d,true));
  const spawn=part('SpawnLocation',source.spawn.position,[6,1,6],'#70ffe0',{className:'SpawnLocation',transparency:1,collide:false,touch:false,query:false});spawn.properties.Enabled=true;spawn.properties.Neutral=true;spawn.properties.Duration=0;spawn.properties.AllowTeamChangeOnTouch=false;spawn.properties.TeamColor=types.taggedVariant('BrickColor',types.brickColorByNumber(194));hub.children.push(spawn);
  const scene=folder('Skyhop',[islands,pathFolder,moverFolder,fanFolder,hazardFolder,trialFolder,starFolder,checkpointFolder,decor,hub,clouds]);
  return {scene,data,visuals};
}

export const helpers={id,inst,folder,model,stringValue,boolValue,intValue,part,light,particles,label,cf,look,vector,color,enumValue,udim2,font,content,ref,range,numberSequence,colorSequence,types,E};
