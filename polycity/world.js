import { workshopFacadeRecipe, workshopFacadeLowRecipe, workshopInteriorRecipe } from './workshop-facade.js';
import { createPoliceCar } from './police-car.js?v=pursuit1';
import { buildCityKit, buildCityBuilding, treeRecipe } from './cc0-city.js?v=citykit3';
import { indoorPatrol } from './indoor-life.js';
import { createImpactEffects, impactParticle } from './impact-effects.js';
import { shopCustomerRoute } from './shop-customers.js';
import { CITY_NPCS, FLOOR_NPC } from './npcs.js';
import { STASHES } from './side-activities.js';
import { SHOPS, shelf, till, shopEntrance } from './economy.js';
import { walkingStyle } from './walking-style.js?v=life2';
import { createStreetCombat, provoke, stepStreetCombat } from './street-combat.js';
import { STREET_MODELS, buildStreetModel } from './street-models.js';
import { buildCabin } from './ratcore-assets.js';
import { createResident, hitResident, startleResident, stepResident, residentAnimation } from './street-life.js';
import { VAN_START, DELIVERY, GARAGE, createDelivery } from './delivery.js';
import { floorSurface } from './floor-surface.js';
import { RING } from './sparring.js';
import { floorCount, FLOOR_WALLS, buildingInterior } from './floors.js';
import { pixelStrokes } from './lettering.js';
import { clipBoxJoints } from './joints.js';
import { FERRY_STOPS, FERRY_X, ferryState } from './ferry.js';
import { makeCar, carPose, signal, pedestrianProgress } from './traffic.js?v=theft1';
import { kenneyCarRecipe } from './kenney-cars.js';
import { createFleet } from './vehicles.js?v=theft1';
export const SIZE = 320;
export const CELL = 32;
export const HALF = SIZE / 2;
export const SPAWN = { x: 5.55, y: -10.8, yaw: -0.29 };
export const PLACES = [
  { x: -16, y: 16, name: 'Почтовое отделение', legacyName: 'Галерея форм', kind: 'ПОЧТА', color: '#88766a' },
  { x: 16, y: 16, name: 'Лавка «Спектр»', legacyName: 'Бюро «Спектр»', kind: 'КНИГИ', color: '#677a70' },
  { x: 16, y: -16, name: 'Кафе «Грань»', kind: 'КАФЕ', color: '#9a7454' },
  { x: -16, y: -48, name: 'Мастерская района', legacyName: 'Павильон света', kind: 'МАСТЕРСКАЯ', color: '#746a5e' },
  { x: -48, y: 48, name: 'Городская лавка', legacyName: 'Музей полигона', kind: 'ЛАВКА', color: '#7a7765' },
];
const STREET = '#555a5a', WALK = '#999890', PARK = '#70816c', PALE = '#b9b6aa';
// A cooler central business district and warmer brickwork in the south give
// the city distinct neighborhoods without moving buildings or changing saves.
const DISTRICT_BUILDINGS = {
  north:['#aaa59a','#a69d90','#9b9e92','#a99482','#8c9b98','#a49a90'],
  center:['#838785','#92918c','#788381','#806f64','#6d7d83','#898681'],
  south:['#8f796d','#9e8777','#807c72','#865e50','#697c7d','#897870'],
};
export const buildingDistrict = j => j>=2?'north':j<=-2?'south':'center';
export function checked(result) {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.data;
}

export function createCity(T, rng, {photoHead=null,photoBollard=null}={}) {
  const residents = [], streetLabels = [], pedestrianMeshes = new Map();
  const cars = [], chunks = [], actors = [], map = [], interiors = [], entries = [], floorCache = new Map(), cells = new Map();
  const box = (w, h, d, color) => ({ shape: 'box', w, h, d, color });
  const round = (shape, radius, h, color, segments = 8) => ({ shape, radius, h, color, segments });
  const add = (ops, args, x, y, h) => ops.push({ tool: 'build.primitive', args, offset: [x, h, -y] });
  function sign(ops, text, x, y, h, pixel, color, backing = '#33494b', side = -1) {
    const depth = .13;
    const w = (text.length * 6 + 2) * pixel;
    add(ops, box(w, 7 * pixel, depth, backing), x, y, h);
    for (const stroke of pixelStrokes(text, pixel)) {
      // Glyphs replace material inside the board; their front is flush.
      add(ops, box(stroke.w, pixel, .035, color), x - side * stroke.x, y + side * (depth / 2 - .0175), h + pixel + stroke.h);
    }
  }
  function model(id, ops, x, y, h = 1, yaw = 0, tag, stitch = false, share = false) {
    // Identically dressed crowds share sealed RatCore meshes and GPU buffers,
    // while every entity keeps its own pose and interactions.
    const key=share?JSON.stringify(ops):null;
    let mesh=key && pedestrianMeshes.get(key);
    if(!mesh){
      mesh=checked(T.build.fromRecipe({ modelId: id, ops: clipBoxJoints(ops), preserveColors: true, stitch }));
      if(key)pedestrianMeshes.set(key,mesh);
    }
    checked(T.build.placeEntity({ id, mesh, x, y, h, yaw, tag }));
    return id;
  }
  function actor(id, ops, x, y, h, pose, stitch = false) {
    model(id, ops, x, y, h, 0, id.startsWith('car-') ? 'vehicle-material' : id.startsWith('van-') ? 'vehicle-lamps' : undefined, stitch, /^(walk-|cross:)/.test(id));
    actors.push({ id, pose });
  }
  function tree(ops, walls, x, y, scale = 1, broadleaf = false) {
    walls.push({ x, y, w: .48 * scale, d: .48 * scale });
    // Exact Kenney geometry (scaled to the old footprint) replaces the
    // primitive trunk/crown. It is included in the chunk mesh, not a draw call
    // per tree, and keeps the same navigation collision as before.
    for(const step of treeRecipe(scale,broadleaf))ops.push({...step,offset:[x,.25,-y]});
  }
  function park(ops, walls, x, y, civic) {
    add(ops, box(22, .12, 22, PARK), 0, 0, .13);
    add(ops, box(20, .02, 2.2, '#d4ccb6'), 0, 0, .25);
    // Split the north/south path around the central crossing; no shared top area.
    for (const side of [-1, 1]) add(ops, box(2.2, .02, 8.9, '#d4ccb6'), 0, side * 5.55, .25);
    for (const ox of [-8, 8]) for (const oy of [-8, 8]) tree(ops, walls, ox, oy, .85 + rng() * .45, (ox + oy === 0) || x < -130);
    // Two additional Kenney trees deepen the existing parks without blocking
    // their cross-shaped paths or changing the RNG sequence and city layout.
    for (const ox of [-4.5, 4.5]) tree(ops, walls, ox, -8, .72, ox > 0);
    for (const x of [-5, 5]) {
      walls.push({ x, y: 2, w: 2.5, d: .65 });
      for (const dx of [-.84, .84]) add(ops, box(.17, .4, .48, '#586570'), x + dx, 2, .25);
      add(ops, box(2.5, .12, .62, '#b68668'), x, 2, .65);
      add(ops, box(2.5, .39, .14, '#936b56'), x, 2.24, .73);
    }
    if (civic) {
      add(ops, round('cylinder', 3.3, .5, '#e5dcc5', 12), 0, 0, .3);
      add(ops, round('cylinder', 2.9, .03, '#6ccaca', 12), 0, 0, .81);
      add(ops, round('cylinder', .42, 1.2, '#d1e6d9'), 0, 0, .8);
      for (let i = 0; i < 7; i++) {
        const angle = i * Math.PI * 2 / 7, jet = [];
        add(jet, round('sphere', .17, .3, '#bdf9ef', 7), 0, 0, 0);
        actor(`jet-${x}-${y}-${i}`, jet, x, y, 2, t => {
          const f = (t * .9 + i / 7) % 1;
          return { x: x + Math.sin(angle) * f * 2.45, y: y + Math.cos(angle) * f * 2.45, h: 1.86 + 4.7 * f * (1 - f) };
        });
      }
    }
  }
  function tower(detail, shell, walls, footprints, x, y, w, d, h, color, index, wx, wy, imported=null) {
    const block = (a, b, c, col, px, py, ph) => {
      add(detail, box(a, b, c, col), px, py, ph);
      add(shell, box(a, b, c, col), px, py, ph);
    };
    const mouth = Math.min(2.45, w * .38), recess = .95;
    // Split the shell at the entrance. The dark back is a recess, not a door.
    if(!imported) block(w, h - 2.92, d, color, x, y, 3.05);
    block(w, 2.92, d - recess, color, x, y + recess / 2, .13);
    for (const side of [-1, 1]) block((w - mouth) / 2, 2.92, recess, color, x + side * (w + mouth) / 4, y - (d - recess) / 2, .13);
    block(mouth, 2.60, .045, '#344849', x, y - d / 2 + recess - .024, .25);
    for (const side of [-1, 1]) block(.14, 2.83, .17, '#a5bcb0', x + side * mouth / 2, y - d / 2 - .085, .25);
    block(mouth + .28, .17, .21, '#e6d2a1', x, y - d / 2 - .105, 3.08);
    const id = entries.length + 1, style = buildingInterior(id);
    sign(detail, `ВХОД ${id}`, x, y - d / 2 - .066, 3.26, .064, '#eee4cb');
    block(.14, 2.45, .11, style.accent, x - mouth / 2 - .19, y - d / 2 - .055, .29);
    entries.push({ id, x: wx + x, y: wy + y - d / 2 - .9, floors: floorCount(h), name: `${style.name} ${id}` });
    const variant = ((index % 3) + 3) % 3;
    if(imported){
      // Rounding to the nearest metre bounds the visual height difference to
      // 0.5 m while allowing identical variants to share their GPU meshes.
      const kitHeight=Math.max(1,Math.round(h-2.92));
      const meshKey=[imported.type,w,d,kitHeight].join(':');
      let mesh=buildingMeshes.get(meshKey);
      if(!mesh){mesh=buildCityBuilding(T.build,checked,imported.type,w,d,kitHeight);buildingMeshes.set(meshKey,mesh);}
      checked(T.build.placeEntity({id:imported.id,mesh,x:wx+x,y:wy+y,h:4.05}));
      imported.props.push(imported.id);
    }else{
    block(w + .29, .30, d + .29, '#c9c9bb', x, y, h + .13);
    if (variant === 0) {
      block(w * .58, Math.min(3.3, 1 + h * .10), d * .52, color, x, y, h + .43);
      block(w * .63, .22, d * .58, '#b9c0b7', x, y, h + .43 + Math.min(3.3, 1 + h * .10));
    } else if (variant === 1) {
      const roof = { ...box(w * .94, 1.75, d * .93, '#909d97'), shape: 'roof' };
      for (const ops of [detail, shell]) add(ops, roof, x, y, h + .43);
    } else {
      for (const n of [-1, 1]) block(w * .24, .63, d * .38, '#a4aba2', x + n * w * .19, y, h + .43);
    }
    }
    walls.push({ x, y: y + recess / 2, w, d: d - recess });
    for (const side of [-1, 1]) walls.push({ x: x + side * (w + mouth) / 4, y: y - (d - recess) / 2, w: (w - mouth) / 2, d: recess });
    footprints.push({ x, y, w, d });
    if (!imported && variant === 0) {
      const top = h + .65 + Math.min(3.3, 1 + h * .10);
      for (const side of [-1,1]) add(detail, box(.11,.25,.89,'#4a4940'), x+side*.24,y,top);
      add(detail, round('cylinder', .52, .87, '#746457', 10), x,y,top+.25);
      add(detail, round('cylinder', .57, .13, '#544e44', 10), x,y,top+1.12);
    }
    if (variant === 2) {
      const trim = index % 2 ? '#667565' : '#9b634d';
      for (const side of [-1,1]) {
        const sx=x+side*(mouth/2+(w-mouth)/4), width=(w-mouth)/2-.24;
        add(detail, box(width,.23,.66,trim),sx,y-d/2-.33,2.75);
        add(detail, box(width,.12,.07,'#c8b28d'),sx,y-d/2-.625,2.63);
      }
    }
    for (let floor = 0, z = 1.4; z < h - .6 && (!imported || floor===0); floor++, z += 2.35) {
      for (const sign of [-1, 1]) {
        const glass = floor % 5 === 2 ? '#adbbb2' : '#708a91';
        if (floor % 2 === 0) {
          add(shell, box(w * .73, .70, .12, '#849b9d'), x, y + sign * (d / 2 + .06), z);
          add(shell, box(.12, .70, d * .68, '#839a9d'), x + sign * (w / 2 + .06), y, z);
        }
        for (const column of [-1, 0, 1]) {
          const fx=x+column*w*.26, face=y+sign*(d/2+.055);
          add(detail, box(w*.22,.83,.11,glass),fx,face,z);
          // The mullion replaces the glass at the same facade plane.
          add(detail, box(.055,.83,.025,'#4f5651'),fx,face+sign*.0425,z);
          if (z<10) add(detail,box(w*.225,.076,.15,'#b5aa93'),fx,face,z-.076);
        }
        add(detail, box(.11, .83, d * .72, '#829a9d'), x + sign * (w / 2 + .055), y, z);
        if (z < 10) add(detail, box(w * .78, .09, .24, PALE), x, y + sign * (d / 2 + .12), z - .12);
      }
    }
  }
  function landmark(near, far, walls, footprints, place) {
    const { x, y, color } = place;
    const isWorkshop=place.kind==='МАСТЕРСКАЯ';
    const title = { 'КНИГИ': 'КНИГИ', 'КАФЕ': 'КАФЕ', 'ПОЧТА': 'ПОЧТА', 'МАСТЕРСКАЯ': 'КУВАЛДА', 'ЛАВКА': 'ЛАВКА' }[place.kind];
    sign(near, title, 0, -9.915, 3.63, .136, '#f6ebd0');
    // The light stripes replace part of the cloth instead of sitting on it.
    if(!isWorkshop){
      add(near, box(.78, 2.92, .094, color), -6.3, -7.93, 2.78);
      add(near, box(.65, .2, .027, '#eee2c8'), -6.3, -7.9635, 3.22);
      add(near, box(.65, .2, .027, '#eee2c8'), -6.3, -7.9635, 3.58);
    }
    const wall = (w, h, d, c, ox, oy, z, solid = false) => {
      for (const ops of [near, far]) add(ops, box(w, h, d, c), ox, oy, z);
      if (solid) walls.push({ x: ox, y: oy, w, d });
    };
    const deco = (w, h, d, c, ox, oy, z, solid = false) => {
      add(near, box(w, h, d, c), ox, oy, z);
      if (solid) walls.push({ x: ox, y: oy, w, d });
    };
    wall(19, .12, 19, '#e3dbbe', 0, 0, .13);
    const wallColor=isWorkshop?'#a99e8b':PALE;
    wall(.46, 5.7, 15, wallColor, -8, 0, .25, true);
    wall(.46, 5.7, 15, wallColor, 8, 0, .25, true);
    wall(16, 5.7, .46, wallColor, 0, 7.5, .25, true);
    // Side elevations: framed shop windows break up the blank concrete walls.
    // They sit just outside the wall (the interior wall remains solid).
    for (const side of [-1,1]) for (const wy of [-4.8,0,4.8]) {
      const face=side*8.23;
      deco(.06,1.55,2.5,'#708a91',face+side*.03,wy,2.05);
      for (const end of [-1,1]) deco(.10,1.64,.075,'#525e5d',face+side*.08,wy+end*1.25,2.00);
      for (const height of [2.0,3.60]) deco(.10,.075,2.57,'#525e5d',face+side*.08,wy,height);
      deco(.10,1.55,.06,'#525e5d',face+side*.08,wy,2.05);
    }
    for (const s of [-1, 1]) {
      wall(6, 5.7, .46, wallColor, s * 5, -7.5, .25, true);
      if(!isWorkshop)deco(4.5, 2, .12, '#628895', s * 5, -7.76, 2.05);
      deco(.23, 5.4, .62, color, s * 2, -7.78, .25, true);
      deco(2.8, .64, 1.6, place.kind === 'КАФЕ' ? '#b78b68' : '#6d8587', s * 4.6, 2.7, .25, true);
      deco(1.7, .09, 1.3, color, s * 4.6, 2.7, .89);
      deco(4.8, .09, 1.1, '#b1c4b9', s * 4.5, -2, 5.52);
    }
    if(isWorkshop){near.push(...workshopFacadeRecipe(),...workshopInteriorRecipe());far.push(...workshopFacadeLowRecipe());}
    wall(4, 2.4, .46, color, 0, -7.5, 3.55);
    wall(17, .43, 16.2, color, 0, 0, 5.95);
    wall(11, .62, 10, '#738f92', 0, .4, 6.38);
    wall(7, .33, 7, PALE, 0, .4, 7);
    deco(3.5, .027, 14.7, '#b6c7bc', 0, -.1, .223);
    deco(2.8, 1.1, 1.4, '#718491', 0, 5.95, .25, true);
    for (const side of [-1, 1]) {
      deco(.26, 3.2, .55, color, side * 2.3, -9.3, .25, true);
      deco(.72, .2, .62, color, side * 2.3, -9.3, 3.43);
    }
    deco(5.2, .22, 1.7, color, 0, -9, 3.46);
    // Furnish each public building differently, keeping the central aisle open.
    if (place.kind === 'КАФЕ') {
      // Service counter, register, display ledge and individual pastries.
      deco(3.30,.91,.95,'#765b45',-5.05,5.25,.37,true);
      deco(3.40,.10,1.03,'#baa483',-5.05,5.25,1.28);
      deco(.37,.16,.30,'#454e4b',-6.14,5.20,1.38);
      deco(.28,.19,.06,'#667f78',-6.14,5.28,1.54);
      deco(1.83,.045,.61,'#aeb3a2',-4.52,5.2,1.38);
      for(let n=0;n<5;n++) add(near,round('sphere',.113,.17,n%2?'#d7ac75':'#a96f46',8),-5.22+n*.32,5.18,1.425);

      for (const side of [-1, 1]) {
        for (const py of [-3.4, .4]) {
          const px = side * 4.65;
          deco(.3, .78, .3, '#634c41', px, py, .37, true);
          deco(1.55, .1, 1.25, '#ba855d', px, py, 1.15, true);
          for (const dy of [-1.1, 1.1]) deco(.52, .45, .49, '#839b84', px, py + dy, .37, true);
          add(near, round('cylinder', .105, .17, '#efe4cb', 6), px + .43, py, 1.26);
        }
      }
    } else if (place.kind === 'КНИГИ') {
      for (const side of [-1, 1]) {
        const px = side * 7.15;
        deco(.62, 2.25, 5.7, '#52666b', px, .1, .37, true);
        for (const level of [.7, 1.27, 1.85]) {
          deco(.76, .09, 5.75, '#baa485', px, .1, level);
          for (let k = 0; k < 13; k++) deco(.29, .24 + k % 3 * .065, .27, DISTRICT_BUILDINGS.north[k % 6], px - side * .3, -2.4 + k * .4, level + .1);
        }
      }
    } else {
      // Counters and storage replace the former floating exhibits and plinths.
      for (const side of [-1, 1]) {
        deco(2.35, .9, .78, '#76695b', side*5.0, -3.25, .37, true);
        deco(2.42, .08, .84, '#a59981', side*5.0, -3.25, 1.27);
        for(let k=0;k<3;k++) deco(.48,.34,.35,place.kind==='МАСТЕРСКАЯ'?'#545d5b':'#97866c',side*5.0+(k-1)*.59,-3.25,1.35);
      }
    }
    const entry = { ...place, floors: 1, walkIn: true, y: y - 8.5 };
    entries.push(entry);
    for (const side of [-1, 1]) for (const z of [-5.2, .4, 5]) {
      deco(.43, .63, .43, isWorkshop?'#8d5443':'#868a6e', side * 6.8, z, .26, true);
      if(isWorkshop){
        // Reuse the same solid footprint as the old plant pot.
        add(near,box(.28,.08,.11,'#c4aa87'),side*6.8,z,.89);
      }else{
        add(near, round('cylinder', .065, .40, '#766d50', 7), side * 6.8, z, .89);
        // Rounded overlapping leaf clusters rather than a single pointed cone.
        for (const [dx,dy,h,r,col] of [[0,0,1.25,.30,'#688a69'],[-.20,0,1.13,.24,'#789b75'],[.19,.03,1.18,.24,'#5f8568'],[0,.16,1.16,.23,'#7da47a']])
          add(near,round('sphere',r,r*1.55,col,8),side*6.8+dx,z+dy,h);
      }
    }
    interiors.push(place); footprints.push({ x: 0, y: 0, w: 16.4, d: 15.5, color });
  }
  const retailDisplays=[];
  function retail(near,walls,shop) {
    // Storefront uses the public south frontage; signs sit above head height.
    const door=shopEntrance(shop), front=door.y-shop.y;
    sign(near,shop.board,4.8,-7.88,3.27,.055,'#f3e7c9','#445a54');
    add(near,box(3.42,.16,1.31,'#6e7765'),4.8,-8.21,3.03);
    for(const x of [-1.26,1.26]) {
      add(near,box(.15,.77,.16,'#666455'),x,front+.61,.25);
      walls.push({x,y:front+.61,w:.15,d:.16});
    }
    const counter=(x,y,w)=>{
      add(near,box(w,.81,.72,'#755d47'),x,y,.25);
      add(near,box(w+.08,.08,.78,'#b49e7a'),x,y,1.06);
      walls.push({x,y,w:w+.08,d:.78});
    };
    const s=shelf(shop,1), k=till(shop);
    counter(s.x-shop.x,s.y-shop.y,2.62);counter(k.x-shop.x,k.y-shop.y,.92);
    // Extra visible stock on the back wall; keep the aisle and tills clear.
    for(const height of [.90,1.48,2.06]){
      add(near,box(10,.08,.42,'#765f4c'),0,7.06,height);
      for(let n=0;n<16;n++){
        const color=shop.items[n%shop.items.length][3],px=-4.65+n*.62;
        if(shop.id==='cafe')add(near,round('cylinder',.095,.24+(n%3)*.05,color,8),px,7.04,height+.08);
        else add(near,box(.21,.28+(n%3)*.07,.19,color),px,7.04,height+.08);
      }
    }
    add(near,box(.37,.14,.27,'#48534d'),k.x-shop.x,k.y-shop.y,1.14);
    sign(near,'КАССА',k.x-shop.x,k.y-shop.y+.35,1.42,.033,'#efe3b7','#536249',1);
    for (const [i,[id,name,,color]] of shop.items.entries()) {
      const p=shelf(shop,i), entities=[];
      for(let n=0;n<6;n++) {
        const ops=[], z=0;
        if(id==='bun') add(ops,round('sphere',.13,.17,color,10),z,0,0);
        else if(id==='water'||id==='mug') {
          add(ops,round('cylinder',.09,id==='water'?.27:.16,color,10),z,0,0);
          if(id==='water') add(ops,round('cylinder',.028,.06,'#d7e5d6',8),z,0,.27);
          else add(ops,box(.035,.055,.058,'#83a89a'),z+.068,0,.055);
        } else if(id==='model') {
          add(ops,box(.13,.025,.14,'#6a6956'),z,0,0);
          add(ops,box(.073,.12,.069,color),z,0,.025);
          add(ops,{...box(.09,.045,.089,'#867854'),shape:'roof'},z,0,.145);
        } else {
          const tall=['book','notebook','pencil','postcard'].includes(id);
          add(ops,box(.16,tall?.23:.12,.10,color),z,0,0);
          add(ops,box(.105,.018,.084,'#ded4b8'),z,0,tall?.15:.062);
        }
        entities.push(model(`retail:${id}:${n}`,ops,p.x+(n%3-1)*.18,p.y+(n<3?.13:-.07),2.14));
      }
      retailDisplays.push({id,entities,x:p.x,y:p.y,name});
    }
  }
  const streetMeshes = STREET_MODELS.map((recipe,i)=>i===8 && photoBollard ? photoBollard : buildStreetModel(T.build,recipe,checked));
  const cityKit=buildCityKit(T.build,checked);
  // Reuse meshes at nearby heights to keep a larger imported district affordable.
  const buildingMeshes=new Map();
  const skyline=[];
  // Distant, non-interactive neighbourhood beyond the river: no changes to
  // the player's roads, ferry, collisions, interiors or saved progress.
  for(let k=0;k<16;k++){
    const id=`cc0-skyline:${k}`,x=-215,y=-132+k*17.5,type=k%3,scale=type===2?7.5:5.4;
    checked(T.build.placeEntity({id,mesh:cityKit.skyline[type],x,y,h:1.12,scale}));
    skyline.push({id,x,y,radius:14});
  }
  for (let j = -5; j < 5; j++) for (let i = -5; i < 5; i++) {
    const x = i * CELL + CELL / 2, y = j * CELL + CELL / 2, key = `${i},${j}`;
    const base = [], near = [], far = [], walls = [], footprints = [], nearProps = [], kitProps = [], buildingProps = [];
    add(base, box(23, .13, 23, WALK), 0, 0, .12);
    if(i===0&&j===-1) {
      // Set into the sidewalk mesh at the same surface height; clipping
      // replaces pavement instead of drawing another coplanar face.
      const apronX=5.14-x, apronY=GARAGE.y-y;
      add(base,box(1.18,.025,4.8,'#818271'),apronX,apronY,.225);
      for(const end of [-1,1]) add(base,box(1.05,.013,.11,'#c5ad76'),apronX,apronY+end*2.29,.237);
    }

    const place = PLACES.find(p => p.x === x && p.y === y);
    const isPark = !place && ((i === -1 && j === -1) || i === -5 || (i * 3 + j * 5) % 13 === 0);
    if (isPark && Math.abs(i) < 2 && Math.abs(j) < 2) walls.push({ x: 0, y: 0, w: 6.6, d: 6.6, radius: 3.3 });
    if (place) {
      landmark(near, far, walls, footprints, place);
      const shop=SHOPS.find(s=>s.x===x&&s.y===y);
      if(shop) retail(near,walls,shop);
    }
    else if (isPark) {
      park(base, walls, x, y, Math.abs(i) < 2 && Math.abs(j) < 2);
      // Existing benches, paths and trees form the park. Remove the former
      // rotating assortment of boxes, kiosks and poles with no clear purpose.

    }
    else {
      const palette=DISTRICT_BUILDINGS[buildingDistrict(j)];
      const height = 7 + 15 * rng() + Math.max(0, 4 - Math.hypot(i, j)) * 4.9;
      // A first selection of city blocks uses the original Kenney building
      // silhouette above the old accessible ground floor. IDs, floor counts,
      // walls and entrances remain unchanged for existing saves and routes.
      const useKit=Math.abs(i)<=4 && Math.abs(j)<=4 && ((i*3+j*5)%3+3)%3!==0;
      const kit=useKit?{id:`cc0-building:${key}`,props:buildingProps,type:((i-j)%4+4)%4}:null;
      tower(near, far, walls, footprints, -4.9, 2.4, 10.3, 13, height, palette[Math.floor(rng() * palette.length)], i - j, x, y,kit);
      tower(near, far, walls, footprints, 5.8, -2.6, 7.9, 12.7, 4.5 + 12 * rng(), palette[Math.floor(rng() * palette.length)], j + i, x, y);
      tree(near, walls, -7.5, -8.4, .64, true);
      if ((i * 3 + j * 5) % 3 === 0) tree(near, walls, 7.8, 7.7, .72, true);
    }
    for (const [slot,[lx, ly]] of [[10.5, -9], [-10.5, 9]].entries()) {
      // Replace the old box-shaped lamp, keeping its collision at the pole.
      walls.push({ x: lx, y: ly, w: .16, d: .16 });
      const id=`cc0-lamp:${key}:${slot}`;
      checked(T.build.placeEntity({id,mesh:cityKit.lamp,x:x+lx,y:y+ly,h:1.25,scale:.30,yaw:slot?Math.PI:0}));
      kitProps.push(id);
    }
    if ((i === -1 || i === 0) && (j === 2 || j === -3)) {
      // Shelters have a rear panel and open space from the pavement.
      add(near, box(.14, 2.3, 3.25, '#788f9a'), 9.55, -5.6, .25);
      add(near, box(1.48, .14, 3.45, '#607f8a'), 10.16, -5.6, 2.55);
      add(near, box(.49, .46, 2.4, '#aa8766'), 9.85, -5.6, .25);
      walls.push({ x: 9.75, y: -5.6, w: .55, d: 3.25 });
      walls.push({ x: 9.85, y: -7.55, w: .14, d: .14 });
      add(near, box(.14, 2.45, .14, '#50696d'), 9.85, -7.55, .25);
      add(near, box(.26, .45, .31, '#82bcc5'), 9.85, -7.55, 2.7);
    }
    // Utility furniture on a subset of sidewalks, outside through paths.
    if ((i + j) % 3 === 0) {
      const id=`cc0-bin:${key}`;
      checked(T.build.placeEntity({id,mesh:cityKit.bin,x:x+9.7,y:y+7.9,h:1.25,scale:.5}));
      kitProps.push(id);
      // Preserve the old, slightly larger collision footprint and all routes.
      walls.push({ x: 9.7, y: 7.9, w: .69, d: .57 });
    }
    if ((i === -1 || i === 0) && j === -1) {
      sign(near, i < 0 ? 'ПАРК' : 'ПОЛИС 32', 1.6, -10.2, 1.42, .092, '#e9ebd3');
      add(near, box(.14, 1.17, .13, '#6c7770'), 1.6, -10.2, .25);
      walls.push({ x: 1.6, y: -10.2, w: .14, d: .13 });
    }
    if (!isPark && !place) {
      // Replace only the upper part of the pavement with darker material.
      // Its surface stays at .25, so there is no second layer above it.
      for (const f of footprints) {
        const left = f.x - f.w / 2, right = f.x + f.w / 2;
        const x0 = Math.max(-11.45, left - .8), x1 = Math.min(11.45, right + .12);
        const edge = f.y - f.d / 2;
        for (const [offset, shade] of [[0, '#959990'], [.27, '#9da096'], [.54, '#a6a99e']]) {
          add(base, box(x1 - x0, .014, .27, shade), (x0 + x1) / 2, edge - offset - .135, .236);
        }
      }
    }
    if (!isPark && (place || ((i*3+j)%4+4)%4===0)) {
      // A few identifiable street fixtures, rather than every model being
      // scattered in every block: shop seating/mailboxes, bins and bollards.
      const index=place ? (place.kind==='КАФЕ'?5:place.kind==='КНИГИ'||place.kind==='ПОЧТА'?3:6) : [6,3,8][((i+j)%3+3)%3];
      const candidates=place ? [[-8.7,-9.7],[8.7,-9.7]] : [[-4.8,-9.1],[4.8,9.3],[-3,-10.2]];
      const types=place?[index,8]:[index];
      for (const [slot,type] of types.entries()) {
        const recipe=STREET_MODELS[type];
        const w=recipe.bounds.x[1]-recipe.bounds.x[0], d=recipe.bounds.z[1]-recipe.bounds.z[0];
        const point=candidates.find(([px,py])=>!walls.some(o=>Math.abs(px-o.x)<(w+o.w)/2+.24 && Math.abs(py-o.y)<(d+o.d)/2+.24));
        if(!point) continue;
        const [px,py]=point, id=`street-photo:${key}:${slot}`;
        checked(T.build.placeEntity({id,mesh:streetMeshes[type],x:x+px,y:y+py,h:1.25-streetMeshes[type].bounds.minY}));
        walls.push({x:px,y:py,w,d});
        nearProps.push(id);
        streetLabels.push({x:x+px,y:y+py,name:recipe.name});
      }
    }
    // Small props are kept off the central mission area and existing entrances;
    // their collision footprints go into the same navigation map as the city.
    if (!isPark && !place && (Math.abs(i)>1 || Math.abs(j)>1) && ((i*7+j*3)%4+4)%4===0) {
      const variants=[{name:'barrier',w:.70,d:1.17},{name:'box',w:.65,d:.38},{name:'plant',w:.36,d:.42},{name:'bin',w:.48,d:.55},{name:'cone',w:.55,d:.55}];
      const spec=variants[((i*3+j*7)%variants.length+variants.length)%variants.length];
      const point=[[-9.7,-9.8],[9.7,9.8],[-9.7,9.8],[9.7,-9.8]].find(([px,py])=>
        !walls.some(o=>Math.abs(px-o.x)<(spec.w+o.w)/2+.5 && Math.abs(py-o.y)<(spec.d+o.d)/2+.5));
      if(point){
        const [px,py]=point,id=`cc0-prop:${key}`;
        checked(T.build.placeEntity({id,mesh:cityKit[spec.name],x:x+px,y:y+py,h:1.25,scale:spec.w}));
        walls.push({x:px,y:py,w:spec.w,d:spec.d});kitProps.push(id);
        // Warning signs use the source geometry; collision is only the pole.
        // Keep a clear buffer to existing props, buildings and crossings.
        if(spec.name==='cone'||spec.name==='barrier'){
          const signPoint=[[-9.7,-8.5],[9.7,8.5],[-9.7,8.5],[9.7,-8.5]].find(([sx,sy])=>
            !walls.some(o=>Math.abs(sx-o.x)<(.2+o.w)/2+.65 && Math.abs(sy-o.y)<(.2+o.d)/2+.65));
          if(signPoint){
            const [sx,sy]=signPoint, signId=`cc0-warning:${key}`;
            checked(T.build.placeEntity({id:signId,mesh:cityKit.warning,x:x+sx,y:y+sy,h:1.25,scale:.42,yaw:sx>0?Math.PI:0}));
            walls.push({x:sx,y:sy,w:.2,d:.2});kitProps.push(signId);
          }
        }
      }
    }
    const names = { base: model(`base:${key}`, base, x, y, 1, 0, 'pixel-paving'), near: near.length ? model(`near:${key}`, near, x, y, 1, 0, 'building-material') : null, far: far.length ? model(`far:${key}`, far, x, y, 1, 0, 'building-material') : null };
    chunks.push({ x, y, ...names, nearProps, kitProps, buildingProps });
    cells.set(key, walls.map(w => ({ ...w, x: w.x + x, y: w.y + y })));
    map.push({ x, y, isPark, footprints });
  }
  // Small fixed pool; an impact only changes poses, never allocates new meshes.
  const effects=createImpactEffects();
  const spark=[];add(spark,box(.10,.15,.10,'#ffd279'),0,0,0);
  const sparkMesh=checked(T.build.fromRecipe({modelId:'impact-spark-mesh',ops:spark,preserveColors:true}));
  for(let i=0;i<6;i++){
    const id=`effect:spark:${i}`;
    checked(T.build.placeEntity({id,mesh:sparkMesh,x:0,y:0,h:1.3}));
    actors.push({id,pose:t=>impactParticle(effects,i,t)});
  }
  const river = [];
  add(river, box(46, .08, 320, '#649da9'), -22, 0, 0);
  add(river, box(3, .32, 320, '#d4c6ae'), 0, 0, 0);
  for (let k = 0; k < 6; k++) {
    const cloud = [];
    add(cloud, box(19 + rng() * 15, .65, 6, '#ecede0'), 0, 0, 0);
    add(cloud, box(11, .65, 4, '#ebefe6'), -8, 4, .35);
    const x = -145 + k * 54, y = -105 + rng() * 220, h = 55 + rng() * 14;
    actor(`cloud-${k}`, cloud, x, y, h, t => ({ x: ((x + 170 + t * .75) % 340) - 170, y, h }));
  }
  const van = createDelivery(), vanMesh = [];
  add(vanMesh, box(1.75,.62,3.45,'#a68b5d'),0,0,.30);
  add(vanMesh, box(1.67,.77,2.06,'#bbb095'),0,-.60,.92);
  add(vanMesh, box(1.57,.49,.94,'#41565a'),0,.92,.92);
  add(vanMesh, box(1.65,.19,1.02,'#a68b5d'),0,.92,1.41);
  for (const side of [-1,1]) for (const end of [-1,1])
    add(vanMesh,box(.24,.51,.61,'#343739'),side*.77,end*1.06,0);
  for (const side of [-1,1]) {
    add(vanMesh,box(.28,.18,.07,'#e8d8ae'),side*.51,1.76,.65);
    add(vanMesh,box(.19,.17,.07,'#a74939'),side*.59,-1.76,.65);
  }
  sign(vanMesh,'РАДИО',0,-1.666,1.24,.047,'#ded4b3');
  const vanPose=()=>({x:van.x,y:van.y,yawDeg:-van.yaw*180/Math.PI});
  actor('car-delivery',vanMesh,VAN_START.x,VAN_START.y,1.14,vanPose);
  for (const front of [true,false]) {
    const bulbs=[];
    for (const side of [-1,1]) add(bulbs,box(front?.23:.15,.12,.025,front?'#fff3b9':'#ff6d48'),side*(front?.51:.59),front?1.805:-1.805,.68);
    actor(`van-${front?'head':'stop'}-lights`,bulbs,VAN_START.x,VAN_START.y,1.14,()=>
      (front?van.lights:van.braking||van.lights)?vanPose():null);
  }
  const fleet=createFleet();
  for(const vehicle of fleet){
    const kind={compact:'sedan',sedan:'sedan',taxi:'taxi',sport:'sedanSports',suv:'suv'}[vehicle.id];
    const paint={compact:'#6e929c',sedan:'#815d5d',taxi:'#d9aa3f',sport:'#b6503e',suv:'#65775e'}[vehicle.id];
    // Модели из OBJ владельца не замкнуты по построению: швы между частями
    // лечатся сваркой в один меш (stitch). Примитивы так не требуют.
    actor(`car-owned:${vehicle.id}`,kenneyCarRecipe(kind,paint),vehicle.x,vehicle.y,1.14,()=>({x:vehicle.x,y:vehicle.y,yawDeg:-vehicle.yaw*180/Math.PI}),true);
  }
  // Полицейский кузов из OBJ самого кита не замкнут даже после сварки (швы пересекаются
  // светобалкой) — вместо него та же чистая седанка Kenney, выкрашенная в белый:
  // геометрия замкнута (stitch), машинная часть узнаваемо полицейская за счёт
  // белого цвета и мигалок сверху.
  const policeCar=createPoliceCar(), policeBody=kenneyCarRecipe('sedan','#dfe3e6');
  const policePose=()=>policeCar.active?{x:policeCar.x,y:policeCar.y,yawDeg:-policeCar.yaw*180/Math.PI}:null;
  actor('police-car:body',policeBody,0,0,1.14,policePose,true);
  for(const side of [-1,1]){
    const light=[];add(light,box(.27,.14,.30,side<0?'#f75c4f':'#65aaff'),side*.18,0,1.70);
    actor(`police-car:light:${side}`,light,0,0,1.14,t=>Math.floor(t*3)%2===(side<0?0:1)?policePose():null);
  }
  const cabins = [0,1,2].map(profile=>buildCabin(T.build,profile,checked));
  for (let i = 0; i < 56; i++) {
    const car = [], vehicle = makeCar(i);
    cars.push(vehicle);
    const col = ['#b28b4f', '#995f51', '#637e7d', '#b7b8b2', '#555e67', '#6e514c'][i % 6];
    add(car, {...box(1.7,.65,3.35,col),shape:'bevelBox',bevel:.14},0,0,.25);
    add(car,box(.62,.13,.04,'#484942'),0,1.68,.53);
    const cabin = i % 3;
    const b = cabin === 1 ? .65 : .55;
    const top = cabin === 2 ? 1.49 : 1.30;
    const glass=`car-cabin-${i}`;
    checked(T.build.placeEntity({id:glass,mesh:cabins[cabin],x:0,y:0,h:1.14,tag:'vehicle-material'}));
    actors.push({id:glass,pose:()=>carPose(vehicle)});
    add(car, box(1.18, .075, b*2, col), 0, 0, top);
    for(const end of [-1,1]) add(car, box(1.63,.13,.075,'#484942'),0,end*1.703,.36);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) add(car, box(.26, .47, .61, '#383e4a'), side * .77, end * 1.01, 0);
      add(car, box(.23, .14, .04, '#f8edce'), side * .52, 1.68, .61);
      add(car, box(.23, .14, .04, '#ea735f'), side * .52, -1.68, .61);
    }
    actor(`car-${i}`, car, 0, 0, 1.14, () => carPose(vehicle));
  }
  function pedestrian(id, x, y, motion, stride, palette, register=true, idleGesture=null) {
    const photoPerson=Boolean(photoHead && (id==='walk-0' || id==='customer:cafe:browse0'));
    const [coat, originalSkin, hair] = palette;
    const skin=photoPerson?'#bd8a66':originalSkin;
    // Deterministic wardrobe variation, not random per frame.
    const variant=Array.from(id).reduce((n,c)=>n+c.charCodeAt(0),0);
    const trousers=['#393e45','#51504c','#34444b','#645548','#343b36'][variant%5];
    const shoe=['#292b2c','#43372f','#4a4843'][variant%3];
    const torso = [], head = [], arm = [], thigh = [], shin = [];
    const profile=(ops,rows,py,ph,color)=>ops.push({tool:'build.lathe',args:{profile:rows,segments:12,color},offset:[0,ph,-py]});
    profile(torso,[[.157,0],[.18,.10],[.162,.22],[.19,.39],[.215,.50],[.17,.56],[.078,.59]],0,.54,coat);
    profile(torso,[[.095,0],[.078,.03],[.070,.075]],.018,1.13,skin);
    if(!photoPerson) {
      // The face is its own lightweight part so the head can look around.
      // The hair starts exactly where the skin profile ends; no raised cubes.
      profile(head,[[.070,0],[.103,.045],[.125,.106],[.124,.193],[.12155,.199]],.025,0,skin);
      profile(head,[[.12155,0],[.121,.016],[.108,.044],[.087,.068],[.052,.084],[0,.089]],.025,.199,hair);
      for (const side of [-1, 1]) {
        add(head,round('sphere',.014,.028,skin,8),side*.124,.024,.086);
        add(head,round('sphere',.008,.016,'#3b3533',8),side*.053,.140,.142);
        add(head,{...box(.034,.005,.006,hair),shape:'bevelBox',bevel:.002},side*.053,.141,.189);
      }
      add(head,round('sphere',.013,.026,skin,8),0,.149,.097);
      add(head,{...box(.038,.006,.006,'#774f47'),shape:'bevelBox',bevel:.002},0,.141,.055);
    }
    for(const side of [-1,1]) {
      add(torso,round('sphere',.055,.11,coat,10),side*.174,0,.99);
      add(torso,round('sphere',.078,.156,trousers,10),side*.109,0,.505);
    }
    // The former raised collar, lapels and satchel intersected the body.
    // Leave the jacket surface clear until accessories have proper fit.
    if(id==='police'){
      add(torso,box(.26,.055,.22,'#1f344e'),0,.01,1.49);
      add(torso,box(.22,.018,.10,'#1f344e'),0,.132,1.49);
      add(torso,box(.07,.09,.02,'#d4b871'),-.09,.163,.91);
    }
    profile(arm,[[.051,0],[.065,.045],[.071,.15],[.055,.24]],0,-.22,coat);
    profile(arm,[[.050,0],[.053,.07],[.058,.15],[.065,.212]],0,-.432,coat);
    add(arm, round('sphere',.055,.10,skin,10), 0, 0, -.53);
    // A one-part RatCore recipe does not apply step.offset: put the pivot
    // offset in the lathe's own y so the thigh actually hangs below the hip.
    profile(thigh,[[.075,0],[.083,.09],[.081,.19],[.088,.25]],0,0,trousers);
    thigh[0].args.y=-.25;
    profile(shin,[[.062,0],[.071,.08],[.079,.20],[.081,.25]],0,-.25,trousers);
    add(shin, {...box(.16,.085,.25,shoe),shape:'bevelBox',bevel:.027}, 0, .035, -.30);
    // Small laces lie just above the upper; no coplanar duplicate faces.
    for(const py of [.025,.075]) add(shin,box(.07,.006,.012,'#aaa9a0'),0,py,-.213);
    const base = 1.25;
    const state = createResident();
    const combat=id.startsWith('walk-')?createStreetCombat():null;
    const animation = t => {
      const a=residentAnimation(state,t,combat && combat.mode!=='calm' ? (combat.moving?Math.sin(t*8):0) : stride(t-state.delay));
      const tie=idleGesture && t>=state.hitAt+state.recovery && t>=state.yieldUntil && t>=state.startledUntil && (!combat || combat.mode==='calm') ? idleGesture(t-state.delay) : 0;
      if(tie) return {...a,gait:0,lean:-35*tie,drop:.29*tie,left:-10*tie,right:-10*tie,thighExtra:100*tie,shinExtra:-125*tie};
      if(id==='sparring-partner' && t>=sparPose.hitAt && t-sparPose.hitAt<.65){
        const f=Math.exp(-(t-sparPose.hitAt)*3)*Math.sin(Math.min(1,(t-sparPose.hitAt)/.08)*Math.PI/2);
        return {...a,gait:0,lean:-25*f,left:-65*f,right:-45*f};
      }
      if(id==='police' && officer.aiming) return {...a,gait:0,lean:6,left:-76,right:-82};
      if(combat?.mode==='pursue' && t>=state.hitAt+state.recovery){
        const wind=combat.strikeAt?Math.max(0,1-(combat.strikeAt-t)/.55):0;
        return {...a,lean:5+wind*9,left:-45,right:-35-wind*80};
      }
      return {...a,lean:a.lean+Math.abs(a.gait)*1.5};
    };
    const body = t => {
      let {gait,lean,drop=0}=animation(t);
      if(id==='sparring-partner' && t>=sparPose.fallAt && t<sparPose.fallAt+2.8) {
        const age=t-sparPose.fallAt, f=Math.min(1,age/.55,(2.8-age)/.48);
        gait=0;lean=-78*f;drop=.04*f;
      }
      const p=combat && combat.mode!=='calm'?{x:combat.x,y:combat.y,yawDeg:combat.yawDeg}:motion(t-state.delay);
      return { ...p, h: base + Math.abs(gait) * .021 - drop, pitchDeg:lean };
    };
    const resident={id,pose:body,isHostile:()=>combat?.mode==='pursue',startle:t=>{if(!combat || combat.mode==='calm')startleResident(state,t);},hit:t=>{
      if(combat)provoke(combat,body(t),t);
      return hitResident(state,t);
    },step:(t,dt,occupied,context)=>{
      if(combat?.mode!=='calm' && combat){
        state.delay+=dt;
        if(t<state.hitAt+state.recovery)return '';
        return stepStreetCombat(combat,context?.player||combat,t,dt,context?.blocked||(()=>false),context?.visible||(()=>true),Boolean(context?.available));
      }
      stepResident(state,motion,t,dt,occupied);return '';
    }};
    if (register && id!=='sparring-partner') residents.push(resident);
    actor(`${id}:body`, torso, x, y, base, body);
    const headId=`${id}:head`, pivot=photoPerson?1.155:1.205;
    const headPose=t=>{
      const p=body(t), yaw=p.yawDeg*Math.PI/180,lean=p.pitchDeg*Math.PI/180;
      const gait=Math.abs(animation(t).gait);
      const glance=4*Math.sin(t*.8+variant)+5*(1-Math.min(1,gait*2))*Math.sin(t*.43+variant*.1);
      return {...p,x:p.x+Math.sin(yaw)*Math.sin(lean)*pivot,
        y:p.y-Math.cos(yaw)*Math.sin(lean)*pivot,h:p.h+Math.cos(lean)*pivot,
        yawDeg:p.yawDeg+glance,pitchDeg:p.pitchDeg+1.5*Math.sin(t*1.1+variant)};
    };
    if(photoPerson){
      checked(T.build.placeEntity({id:headId,mesh:photoHead,x,y,h:base+pivot}));
      actors.push({id:headId,pose:headPose});
    } else actor(headId,head,x,y,base+pivot,headPose);
    for (const side of [-1, 1]) for (const [name, ops, lateral, pivot, angle] of [
      ['arm', arm, .205, 1.046, 23], ['leg', thigh, .109, .565, -19],
    ]) {
      actor(`${id}:${name}:${side}`, ops, x, y, base + pivot, t => {
        const p = body(t), yaw = p.yawDeg * Math.PI / 180;
        const anim=animation(t), lean=p.pitchDeg*Math.PI/180;
        return { ...p, x: p.x + Math.cos(yaw) * side * lateral + Math.sin(yaw)*Math.sin(lean)*pivot,
          y: p.y + Math.sin(yaw) * side * lateral - Math.cos(yaw)*Math.sin(lean)*pivot, h: p.h + Math.cos(lean)*pivot,
          pitchDeg: anim.gait * side * angle + (name==='arm'?(side<0?anim.left:anim.right):(anim.thighExtra||0)) + p.pitchDeg };
      });
      if(name==='leg') actor(`${id}:shin:${side}`,shin,x,y,base+pivot-.25,t=>{
        const p=body(t),yaw=p.yawDeg*Math.PI/180,anim=animation(t),lean=p.pitchDeg*Math.PI/180;
        const thighPitch=anim.gait*side*angle+p.pitchDeg+(anim.thighExtra||0),rad=thighPitch*Math.PI/180;
        const kneeBend=Math.max(0,anim.gait*side)*22;
        return {...p,x:p.x+Math.cos(yaw)*side*lateral+Math.sin(yaw)*(Math.sin(lean)*pivot-Math.sin(rad)*.25),
          y:p.y+Math.sin(yaw)*side*lateral-Math.cos(yaw)*Math.sin(lean)*pivot+Math.cos(yaw)*Math.sin(rad)*.25,
          h:p.h+Math.cos(lean)*pivot-Math.cos(rad)*.25,pitchDeg:thighPitch+kneeBend+(anim.shinExtra||0)};
      });
    }
    return resident;
  }
  // Отдельный игровой персонаж: те же оси суставов, что у прохожих.
  // Видимость управляется камерой; объект не участвует в логике жителей.
  const avatar={visible:false,x:0,y:0,yaw:0,stride:0,walking:false};
  const avatarBody=[];
  add(avatarBody,box(.42,.60,.27,'#526f7d'),0,0,.55);
  add(avatarBody,box(.14,.10,.14,'#c99572'),0,0,1.15);
  add(avatarBody,round('sphere',.155,.31,'#c99572',12),0,0,1.24);
  add(avatarBody,box(.29,.08,.27,'#403832'),0,-.015,1.47);
  const avatarPose=()=>avatar.visible?{x:avatar.x,y:avatar.y,yawDeg:-avatar.yaw*180/Math.PI}:null;
  actor('avatar:body',avatarBody,0,0,1.25,avatarPose);
  for(const side of [-1,1])for(const limb of ['arm','leg']){
    const ops=[],arm=limb==='arm',lateral=arm?.25:.11,pivot=arm?1.02:.56;
    add(ops,box(arm?.13:.16,arm?.45:.48,arm?.15:.19,arm?'#526f7d':'#3d4d55'),0,0,-(arm?.43:.47));
    add(ops,box(arm?.13:.17,.08,arm?.15:.25,arm?'#c99572':'#302f2c'),0,arm?0:.035,-(arm?.48:.52));
    actor(`avatar:${limb}:${side}`,ops,0,0,1.25+pivot,()=>{
      if(!avatar.visible)return null;
      return {x:avatar.x+Math.cos(avatar.yaw)*side*lateral,y:avatar.y-Math.sin(avatar.yaw)*side*lateral,
        yawDeg:-avatar.yaw*180/Math.PI,pitchDeg:avatar.walking?Math.sin(avatar.stride)*side*(arm?24:-20):0};
    });
  }
  const coats = ['#454d55','#504d48','#555349','#3d4c50','#604d47','#4b514d','#575958','#403f40'];
  const skins = ['#d8a37f', '#bd8a66', '#a46e54', '#e0b294'];
  const hairs = ['#4d3d36', '#473b38', '#73574a', '#8a7153'];
  const occupiedWalkSegments = new Set();
  for (let i = 0; i < 21; i++) {
    const x = (i < 9 ? 0 : (i % 7) - 3) * CELL + (i % 2 ? 4.96 : -4.96);
    const mid = (i < 9 ? Math.floor(i / 2) - 2 : Math.floor((i - 9) / 7) + 3) * CELL + 16;
    occupiedWalkSegments.add(`${x}:${mid}`);
    const a={x,y:mid-8.5}, b={x,y:mid+8.5};
    const candidate=[a,{x:x+Math.sign(x%32)*(.35+(i%3)*.12),y:mid-3},{x,y:mid+3},b];
    const clear=candidate.slice(1).every((q,k)=>{
      const p=candidate[k];
      return Array.from({length:33},(_,j)=>j/32).every(f=>!blocked({cells},p.x+(q.x-p.x)*f,p.y+(q.y-p.y)*f,.42));
    });
    const walk=walkingStyle(clear?candidate:[a,b],i);
    pedestrian(`walk-${i}`, x, mid, walk.pose, walk.gait, [coats[i % coats.length], skins[i % 4], hairs[(i + 1) % 4]],true,walk.tie);
  }
  // Sidewalks across the entire city rather than just the starting boulevard.
  // Each segment is unique and tested against the actual static collision map.
  let crowdIndex=21;
  for(let col=-4;col<=4;col++) for(const side of [-1,1]) for(let row=-5;row<=3;row++){
    const x=col*CELL+side*4.96,mid=row*CELL+16;
    if(occupiedWalkSegments.has(`${x}:${mid}`))continue;
    const a={x,y:mid-8.5},b={x,y:mid+8.5};
    if(!Array.from({length:69},(_,j)=>!blocked({cells},x,a.y+(b.y-a.y)*j/68,.42)).every(Boolean))continue;
    const i=crowdIndex++,walk=walkingStyle([a,b],i);
    pedestrian(`walk-${i}`,x,mid,walk.pose,walk.gait,[coats[i%coats.length],skins[i%4],hairs[(i+1)%4]],true,walk.tie);
  }
  // A single reusable officer is positioned by the wanted-system state.
  const officer={active:false,x:0,y:0,yawDeg:0,moving:false};
  const policeResident=pedestrian('police',0,0,()=>({x:officer.x,y:officer.y,yawDeg:officer.yawDeg}),
    t=>officer.moving?Math.sin(t*9):0,['#344d68','#bd8a66','#383a35'],false);
  // Работник порта виден возле Южного причала — туда же ведёт сюжетная цель.
  pedestrian('dockworker', -155.8, -80,
    t => ({ x: -155.8 + .025 * Math.sin(t * 1.3), y: -80, yawDeg: 90 }),
    t => .08 * Math.sin(t * 1.3), ['#6a7881','#bd8a66','#473b38']);
  // Customers enter, browse and leave the three shops along checked paths.
  SHOPS.forEach((shop,i)=>{
    const route=shopCustomerRoute(shop,i*8);
    pedestrian(`customer:${shop.id}`,shop.x,shop.y-13,
      t=>{const {gait,...p}=route(t);return p;},t=>route(t).gait,
      [['#806d5d','#c59678','#4b3b35'],['#627982','#d8a37f','#534942'],['#77755d','#a46e54','#473b38']][i]);
    // Additional shoppers walk short, collision-checked aisles instead of
    // remaining frozen at the same coordinates for the entire session.
    for(const [n,dx] of [[0,-3],[1,0]]){
      const browse=indoorPatrol(shop.x+dx,shop.y-2.5,shop.y-.8,n*5+i*1.3);
      pedestrian(`customer:${shop.id}:browse${n}`,shop.x+dx,shop.y-2.5,
        t=>{const {gait,...p}=browse(t);return p;},t=>browse(t).gait,
        [coats[(i+n+2)%coats.length],skins[(i+n+1)%4],hairs[(i+n)%4]]);
    }
  });
  // Shop staff and mission contacts live in the world and can be approached.
  for(const npc of CITY_NPCS) pedestrian(`npc:${npc.id}`,npc.x,npc.y,
    t=>({x:npc.x+.015*Math.sin(t*1.1),y:npc.y,yawDeg:npc.yaw}),
    t=>.025*Math.sin(t*1.1),[npc.coat,'#bf8f70','#4a3934']);
  // One reusable passenger appears at the active taxi pickup only.
  const taxiPassenger={active:false,x:-5.6,y:37};
  pedestrian('taxi-passenger',taxiPassenger.x,taxiPassenger.y,
    t=>({x:taxiPassenger.x+.015*Math.sin(t*1.2),y:taxiPassenger.y,yawDeg:-90}),
    t=>.025*Math.sin(t*1.2),['#85715d','#ca9874','#554339'],false);
  // Reused in local floor coordinates, rendered only inside the selected floor.
  const floorPatrol=indoorPatrol(FLOOR_NPC.x,2.65,4.35);
  const floorResident=pedestrian(`floor-npc:${FLOOR_NPC.id}`,FLOOR_NPC.x,FLOOR_NPC.y,
    t=>{const {gait,...p}=floorPatrol(t);return p;},
    t=>floorPatrol(t).gait,[FLOOR_NPC.coat,'#cda083','#463b36'],false);
  const sparPose = { swing: 0, hitAt: -Infinity, fallAt: -Infinity };
  pedestrian('sparring-partner', RING.x, RING.opponentY,
    () => ({ x: RING.x, y: RING.opponentY, yawDeg: 180 }), () => sparPose.swing,
    ['#ac695e','#c59678','#4b3b35']);
  // Visible signals and pedestrians at the busiest crossings.
  const signalStructures=[];
  for (const [x, y] of [[0, 0], [0, 32], [-32, 0], [32, 0]]) {
    const sign = [];
    for (const [dx, dy] of [[-6.45, -5.5], [6.45, 5.5]]) {
      const px = x + dx, py = y + dy;
      cells.get(`${Math.floor(px / CELL)},${Math.floor(py / CELL)}`).push({ x: px, y: py, w: .18, d: .18 });
      add(sign, box(.18, 3.57, .18, '#3c5055'), dx, dy, .25);
      add(sign, box(.52, .86, .52, '#263337'), dx, dy, 3.82);
    }
    signalStructures.push(model(`signals:${x}:${y}`, sign, x, y, 1, 0, undefined, true));
    for (const [dx, dy, axis] of [[-6.45, -5.5, 'north'], [6.45, 5.5, 'east']]) {
      for (const [on, color, offset] of [[false, '#f38370', .59], [true, '#a7e886', .24]]) {
        const lamp = [];
        // Thin lenses on opposing faces; they meet the housing without
        // wrapping through it, and only face the traffic they control.
        for (const side of [-1, 1]) {
          if (axis === 'north') add(lamp, box(.32, .19, .045, color), 0, side * .2825, 0);
          else add(lamp, box(.045, .19, .32, color), side * .2825, 0, 0);
        }
        actor(`signal:${x}:${y}:${axis}:${on}`, lamp, x + dx, y + dy, 4.82 + offset,
          t => ((signal(t) === axis) === on ? { x: x + dx, y: y + dy } : null));
      }
    }
    pedestrian(`cross:${x}:${y}`, x, y - 5.4,
      t => ({ x: x - 5.15 + 10.3 * pedestrianProgress(t), y: y - 5.4, yawDeg: Math.floor(t / 30) % 2 ? 90 : -90 }),
      t => signal(t) === 'walk' ? Math.sin(t * 10) : 0,
      ['#59655f', skins[Math.abs(x / CELL) % 4], '#534942']);
  }
  const ground = [];
  add(ground, box(SIZE, .12, SIZE, STREET), 0, 0, 0);
  const extras = [...signalStructures, model('ground', ground, 0, 0, 1, 0, 'grid-road'), model('river', river, -159, 0)];
  for (const [i,p] of DELIVERY.entries()) {
    const ops=[], x=6.17, y=p.y+1.5;
    const body=i?'#697666':'#907958';
    add(ops,box(1.08,1.93,1.65,body),0,0,.15);
    add(ops,box(1.16,.13,1.76,'#535650'),0,0,2.08);
    sign(ops,i?'РАДИО':'СКЛАД',0,-.76,1.55,.032,'#f4dd9e');
    if (i) {
      add(ops,box(.58,.48,.08,'#708a91'),0,-.802,1.02);
      add(ops,round('cylinder',.045,.96,'#4f5147',6),.24,.27,2.21);
      add(ops,box(.66,.045,.045,'#4f5147'),.24,.27,3.17);
    } else {
      add(ops,box(.76,.74,.09,'#655547'),0,-.794,.28);
      for(let slat=0;slat<5;slat++) add(ops,box(.74,.032,.04,'#b7a37d'),0,-.837,.36+slat*.13);
    }
    model(`delivery:${i}`,ops,x,y,1,0,'building-material');
    cells.get(`${Math.floor(x/CELL)},${Math.floor(y/CELL)}`).push({x,y,w:1.16,d:1.76});
    extras.push(`delivery:${i}`);
  }
  const boat = [], foam = [], docks = [], ramp = [];
  add(boat, box(3.65, .45, 10, '#476374'), 0, 0, 0);
  add(boat, box(3.54, .16, 9.76, '#d9c6a5'), 0, 0, .45);
  add(boat, box(3.74, .17, 10.08, '#dce3d7'), 0, 0, .24);
  add(boat, box(2.48, 1.53, 2.29, '#dce7dc'), 0, 2.65, .61);
  add(boat, box(2.29, .67, .09, '#58888f'), 0, 3.80, 1.18);
  add(boat, box(2.68, .18, 2.53, '#bb6854'), 0, 2.65, 2.14);
  add(boat, box(.13, 1.12, .13, '#675d59'), 0, 2.65, 2.32);
  add(boat, box(.67, .32, .08, '#edb785'), -.33, 2.65, 3.1);
  for (const side of [-1, 1]) {
    for (const y of [-4.55, -1.4, 1.4, 4.55]) add(boat, box(.11, .77, .11, '#456470'), side * 1.68, y, .61);
    for (const y of [-3, 3]) add(boat, box(.08, .09, 3.1, '#809b9b'), side * 1.68, y, 1.32);
    add(boat, box(.12, .62, 3, '#74857b'), side * 1.18, -2.9, .61);
    add(foam, box(.25, .022, 5, '#c0d8d1'), side * .85, -8.7, 0);
  }
  add(ramp, box(4, .12, 1.52, '#bcc5ae'), 0, 0, 0);
  add(ramp, box(3.86, .09, .11, '#daa46c'), 0, -.72, .12);
  add(ramp, box(3.86, .09, .11, '#daa46c'), 0, .72, .12);
  // Railings are built in segments so pier approaches stay completely open.
  for (const [lo, hi] of [[-156, -85], [-75, -5], [5, 75], [85, 156]]) {
    const x = -158.65, localX = x + 157;
    add(docks, box(.12, .1, hi - lo, '#617779'), localX, (hi + lo) / 2, 1.25);
    add(docks, box(.09, .07, hi - lo, '#829496'), localX, (hi + lo) / 2, .8);
    for (let y = lo + 1; y < hi; y += 4.5) add(docks, box(.14, 1.02, .14, '#566b6f'), localX, y, .32);
    for (let j = -5; j < 5; j++) {
      const start = Math.max(lo, j * CELL), end = Math.min(hi, (j + 1) * CELL);
      if (end > start) cells.get(`-5,${j}`).push({ x, y: (end + start) / 2, w: .14, d: end - start });
    }
  }
  const addCollider=(x,y,w,d)=>cells.get(`${Math.floor(x/CELL)},${Math.floor(y/CELL)}`).push({x,y,w,d});
  const serviceMesh=[];
  add(serviceMesh,box(1.12,1.65,1.75,'#576b63'),0,0,.25);
  add(serviceMesh,box(1.20,.14,1.82,'#826346'),0,0,1.9);
  add(serviceMesh,box(.76,.74,.08,'#414e48'),0,-.874,.63);
  sign(serviceMesh,'СЕРВИС',0,-.865,1.51,.028,'#eadcb0');
  const serviceX=6.74;
  extras.push(model('garage',serviceMesh,serviceX,GARAGE.y,1,-90,'building-material'));
  addCollider(serviceX,GARAGE.y,1.75,1.12);
  for (const stop of FERRY_STOPS) {
    addCollider(-152.52,stop.y-1.91,.16,.13);
    addCollider(-153.45,stop.y-3.15,.15,.15);
    sign(docks, 'ПРИЧАЛ', 4.48, stop.y - 1.91, 1.94, .08, '#e8eed5');
    add(docks, box(.16, 1.70, .13, '#596c6d'), 4.48, stop.y - 1.91, .24);
    // Paving and pier fittings make the boarding point readable from the park.
    add(docks, box(4.2, .045, 2.35, '#d0c9aa'), 4.42, stop.y, .325);
    for (const y of [-3.2, 3.2]) {
      add(docks, box(1.9, .11, .53, '#a67d60'), 5.2, stop.y + y, .72);
      for (const x of [4.64, 5.78]) add(docks, box(.16, .44, .37, '#51666a'), x, stop.y + y, .28);
      cells.get(`-5,${Math.floor((stop.y + y) / CELL)}`).push({ x: -151.8, y: stop.y + y, w: 1.9, d: .53 });
    }
    add(docks, box(5.9, .24, 8.6, '#b9a182'), -1.65, stop.y, .22);
    add(docks, box(5.9, .04, .16, '#f6cf85'), -1.65, stop.y - 4.2, .46);
    for (const side of [-1, 1]) {
      add(docks, box(.24, 1.21, .24, '#53676d'), -4.4, stop.y + side * 3.83, .46);
      add(docks, box(.31, .17, .31, '#eabc79'), -4.4, stop.y + side * 3.83, 1.67);
    }
    add(docks, box(.15, 2.75, .15, '#537882'), 3.55, stop.y - 3.15, .19);
    add(docks, box(.36, .66, .91, '#5da7a2'), 3.55, stop.y - 3.15, 2.45);
    add(docks, box(.1, .14, .92, '#eee4b9'), 3.76, stop.y - 3.15, 2.6);
  }
  extras.push(model('ferry-docks', docks, -157, 0));
  const ferrySchedule={restored:false,offset:0};
  actor('ferry', boat, FERRY_X, -80, 1.08, t => {
    const p = ferryState(t,ferrySchedule);
    return { x: p.x, y: p.y, yawDeg: p.yawDeg, h: 1.065 + .044 * p.wake * Math.sin(t * 3) };
  });
  actor('ferry-foam', foam, FERRY_X, -80, 1.105, t => {
    const p = ferryState(t,ferrySchedule);
    return p.wake > .18 ? { x: p.x, y: p.y, yawDeg: p.yawDeg, scale: .75 + p.wake * .25 } : null;
  });
  actor('ferry-ramp', ramp, FERRY_X + 3.25, -80, 1.47, t => {
    const p = ferryState(t,ferrySchedule);
    return p.ramp > .02 ? { x: FERRY_X + 3.25, y: p.y, scale: .18 + p.ramp * .82 } : null;
  });
  for (let i = 0; i < 12; i++) {
    const wake = [];
    add(wake, box(3.8, .02, .22, '#b3d6cc'), 0, 0, 0);
    const y = -140 + i * 24;
    actor(`wake-${i}`, wake, -172 - i % 4 * 5, y, 1.125 + i * .0007, t => ({ x: -172 - i % 4 * 5 + Math.sin(t * .65 + i) * 2, y, h: 1.125 + i * .0007 }));
  }
  checked(T.anim.defineClip({ id: 'beacon-hover', durationSec: 3, keyframes: [0, .25, .5, .75, 1].map((v, i) => ({ t: 3 * v, value: [0, .25, 1, .25, 0][i] })) }));
  // Lazily build one interior per house and reuse it on that house’s floors.
  function getFloor(entry) {
    if (floorCache.has(entry.id)) return floorCache.get(entry.id);
    const style = buildingInterior(entry.id), ops = [];

    add(ops, box(14.4, .15, 14.4, '#c8cec2'), 0, 0, 3.15);
    for (const [x,y,w,d] of FLOOR_WALLS) add(ops, box(w, 3.01, d, style.wall), x, y, .14);
    for (const p of style.furniture) {
      const { kind, x, y, w, d } = p;
      const part = (a,b,c,color,dx,dy,h) => add(ops, box(a,b,c,color), x+dx,y+dy,h);
      if (kind === 'bed') {
        part(w,.26,d,'#77695a',0,0,.14); part(w*.94,.22,d*.95,style.accent,0,0,.40);
        for (const side of [-1,1]) part(w*.40,.085,.34,'#dedbd0',side*w*.23,d*.29,.62);
        part(w,.49,.1,'#928375',0,d/2-.05,.40);
      } else if (kind === 'shelf') {
        for (const side of [-1,1]) part(.09,1.75,d,'#766c59',side*(w/2-.045),0,.14);
        for (let k=0;k<3;k++) {
          part(w,.06,d,'#96846b',0,0,.24+k*.53);
          for (let q=0;q<5;q++) part(w*.125,.20+(q%3)*.047,d*.64,DISTRICT_BUILDINGS.north[(q+k+entry.id)%6],(q-2)*w*.15,0,.30+k*.53);
        }
      } else if (kind === 'lounge') {
        part(w,.42,d,style.accent,0,0,.14); part(w,.43,.19,style.accent,0,d/2-.095,.56);
        for (const side of [-1,1]) part(.18,.14,d*.79,'#948779',side*(w/2-.09),0,.56);
      } else {
        for (const side of [-1,1]) part(.11,.74,d*.77,'#596465',side*(w/2-.08),0,.14);
        part(w,.085,d,kind === 'bench' ? '#a4876c' : '#bab3a0',0,0,.88);
        if (kind === 'desk') { part(.34,.045,.22,'#414f55',-.26,-.07,.965); part(.40,.27,.065,'#617b80',-.26,.07,1.01); }
        else for (const side of [-1,1]) part(.13,.13,.14,style.accent,side*.25,d*.16,.965);
      }
    }
    for (const y of [-4.3,0,4.3]) add(ops, box(1.62,.10,.34,'#e8deb7'),0,y,3.05);
    sign(ops, 'ВЫХОД', 0, -6.925, 2.66, .065, '#f2efd3', '#33494b', 1);
    sign(ops, `ПОЛИС ${entry.id}`, 0, 6.925, 2.18, .082, '#f2efd3', style.accent);
    const surface = `floor-surface:${entry.id}`;
    const mesh = checked(T.build.indexed(floorSurface(style)));
    checked(T.build.placeEntity({ id: surface, mesh, x: 0, y: 0, h: 1, tag: 'floor-material' }));
    const floor = { id: model(`floor:${entry.id}`,ops,0,0,1,0,'floor-material'), surface, style };
    floorCache.set(entry.id,floor);
    return floor;
  }
  const stashes=STASHES.map(p=>{
    const ops=[];
    add(ops,box(.42,.26,.29,'#edce81'),0,0,0);
    add(ops,box(.09,.035,.29,'#827047'),0,0,.26);
    return {...p,entity:model(`stash:${p.id}`,ops,p.x,p.y,1.25)};
  });
  // Extra pedestrians on the inner sidewalks near central activity, only on
  // clear routes and in a separate lane from the existing walking flow.
  for(let col=-1;col<=1;col++) for(const side of [-1,1]) for(let row=-2;row<=1;row++){
    const x=col*CELL+side*6.4,mid=row*CELL+16;
    const clear=Array.from({length:57},(_,k)=>!blocked({cells},x,mid-7+k*.25,.42)).every(Boolean);
    if(!clear)continue;
    const i=crowdIndex++,walk=walkingStyle([{x,y:mid-7},{x,y:mid+7}],i);
    pedestrian(`walk-${i}`,x,mid,walk.pose,walk.gait,[coats[i%coats.length],skins[i%4],hairs[(i+1)%4]],true,walk.tie);
  }
  return { effects, chunks, skyline, actors, map, interiors, entries, getFloor, floorCache, cells, extras, cars, sparPose, van, fleet, avatar, ferrySchedule, taxiPassenger, officer, policeCar, policeResident, floorResident, people: residents, streetLabels, retailDisplays, stashes };
}

export function blocked(city, x, y, radius = .33) {
  if (Math.abs(x) > HALF - 1 || Math.abs(y) > HALF - 1) return true;
  for (let j = Math.floor((y - radius) / CELL); j <= Math.floor((y + radius) / CELL); j++) {
    for (let i = Math.floor((x - radius) / CELL); i <= Math.floor((x + radius) / CELL); i++) {
      for (const w of city.cells.get(`${i},${j}`) || []) {
        if (w.radius) {
          if (Math.hypot(x-w.x,y-w.y)<w.radius+radius) return true;
          continue;
        }
        if (Math.abs(x - w.x) < w.w / 2 + radius && Math.abs(y - w.y) < w.d / 2 + radius) return true;
      }
    }
  }
  return false;
}
export const inside = (place, x, y) => Math.abs(x - place.x) < 7.7 && Math.abs(y - place.y) < 7.1;
