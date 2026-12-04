// Stable, zero-padded IDs: family × 8 profiles/palettes × 8 configurations.
export const modelFamilies = ['Скамья','Фонарь','Навес','Стеллаж','Тумба','Киоск','Велостойка','Подиум','Вазон','Стойка указателя','Мостик','Ограда','Стол','Шкаф','Будка','Водонапорная башня','Газетный киоск','Паркомат','Гидрант','Боллард','Почтовый ящик','Велокоррал','Павильон уличного кафе','Уличная колонка','Мусорный контейнер','Ретро-телефон','Погрузочная тележка','Пожарная лестница'];
export const materialFamilies = ['Кирпич','Паркет','Терраццо','Сланец','Керамика','Бетон','Гранит','Ткань','Медь','Плитка','Гравий','Штукатурка','Кровля','Мозаика','Рифлёная сталь','Пробка'];
export const sides = ['Перед','Зад','Лево','Право','Верх','Низ'];
export const VARIANTS = 4;
export const BASE_MATERIAL_COUNT = materialFamilies.length * 64;
export const BASE_MODEL_COUNT = modelFamilies.length * 64;
export const SERIES = 10;
export const COUNT = BASE_MATERIAL_COUNT * SERIES;
export const MODEL_COUNT = BASE_MODEL_COUNT * SERIES;
function decode(id, limit=COUNT) {
  if (!Number.isInteger(id) || id < 0 || id >= limit) throw new RangeError('ID ресурса вне каталога');
  const base=id%(limit===COUNT?BASE_MATERIAL_COUNT:BASE_MODEL_COUNT);
  return [base >> 6, (base >> 3) & 7, base & 7];
}
export function assetName(id, materials = false) {
  const [family, profile, grade] = decode(id,materials?COUNT:MODEL_COUNT);
  const series=Math.floor(id/(materials?BASE_MATERIAL_COUNT:BASE_MODEL_COUNT));
  return `${(materials ? materialFamilies : modelFamilies)[family]} · ${profile+1}.${grade+1} · серия ${series+1}`;
}
export function modelRecipe(id) {
  const [family,p,g] = decode(id,MODEL_COUNT), w=1.15+p*.18+g*.011, h=1.05+p*.11, d=.82+(7-p)*.09;
  const ops=[], body=['#526e73','#53534c','#65544d','#54634f'][p%4],
    trim=['#b8916c','#ac9e80','#8b9b94','#9f7163'][g%4], detail='#dddbad';
  const add=(shape,args,x,y,z,color)=>ops.push({tool:'build.primitive',args:{shape,...args,color},offset:[x,y,z]});
  const b=(a,c,e,x,y,z,col=body)=>add('box',{w:a,h:c,d:e},x,y,z,col);
  const cylinder=(r,height,x,y,z,col=body)=>add('cylinder',{radius:r,h:height,segments:12},x,y,z,col);
  const lathe=(profile,x,y,z,color=body)=>ops.push({tool:'build.lathe',args:{profile,segments:20+2*p,color},offset:[x,y,z]});
  const posts=(n,height,z=0,start=0) => { for(let i=0;i<n;i++) b(.08,height,.08,(i/(n-1)-.5)*(w-.12),start,z); };
  const shelves=(n,start=.18,end=h)=>{for(let i=0;i<n;i++) b(w,.08,d,0,start+(end-start)*i/(n-1),0,trim);};
  const legs=(height)=>{posts(2,height,-d*.42);posts(2,height,d*.42);};
  switch(family){
    case 0: legs(.43);b(w,.09,d,0,.43,0,trim);posts(2,.48,-d*.42,.52);for(let k=0;k<3;k++) b(w,.072,.10,0,.64+k*.095,-d*.42,trim);break;
    case 1: cylinder(.23,.15,0,0,0); cylinder(.06,h,0,.15,0); b(w*.52,.12,.15,0,h+.15,0); for(const x of [-w*.2,w*.2]) b(.2,.12,.22,x,h+.03,0,detail);break;
    case 2: legs(h); b(w+.25,.09,d+.2,0,h,0,trim); for(const z of [-d*.42,d*.42])b(w,.11,.09,0,h-.11,z);break;
    case 3: posts(2,h,-d*.42);posts(2,h,d*.42);shelves(2+(g%4),.16,h-.08);break;
    case 4: b(w*.65,h,d*.7,0,0,0); b(w*.68,.07,d*.74,0,h,0,trim);break;
    case 5: b(w,h*.5,d,0,0,0);legs(h);b(w+.14,.09,d+.18,0,h,0,trim);b(w*.9,.08,d+.1,0,h*.5,0,detail);break;
    case 6: {
      // Inverted U-shaped hoops, each long enough to secure a bicycle frame.
      // The old fence-like posts and single rail did not describe a bike rack.
      for(const z of [-d*.30,d*.30]) b(w,.07,.09,0,0,z);
      const count=3+g%4;
      for(let k=0;k<count;k++){
        const x=(k/(count-1)-.5)*w*.86;
        for(const z of [-d*.27,d*.27]) b(.07,.58,.07,x,.07,z);
        b(.07,.07,d*.61,x,.65,0,trim);
      }
      break;
    }
    case 7: b(w,.16,d,0,0,0);b(w*.8,.14,d*.76,0,.16,0,trim);b(w*.58,.15,d*.5,0,.3,0);break;
    case 8: lathe([[d*.27,0],[d*.31,.035],[d*.37,.34],[d*.39,.39],[d*.40,.42],[d*.39,.45],[d*.31,.45],[d*.30,.38]],0,0,0,trim);cylinder(.07,h*.48,0,.45,0);add('sphere',{radius:w*.28,h:w*.56,segments:10},0,.45+h*.48,0,'#648c69');break;
    case 9: cylinder(.21,.12,0,0,0);cylinder(.07,h,0,.12,0);b(w*.82,.31,.09,0,h+.12,0,detail);break;
    case 10: b(w,.12,d,0,.25,0,trim);legs(.25); for(const z of [-d*.46,d*.46]){posts(2+g%4,.42,z,.37);b(w,.07,.07,0,.79,z);}break;
    case 11: posts(2+g%4,h,0);b(w,.07,.09,0,h,0);b(w,.07,.09,0,h*.3,0,trim);break;
    case 12: legs(h*.57);b(w,.12,d,0,h*.57,0,trim);break;
    case 13: b(w,h,d,0,0,0);for(const x of [-w*.24,w*.24])b(w*.46,h*.92,.065,x,.04,d/2+.033,trim);break;
    case 14: b(w,h,d,0,0,0);b(w+.15,.08,d+.15,0,h,0,trim);b(w*.55,h*.45,.06,0,h*.43,d/2+.03,'#47595c');b(.055,h*.45,.025,0,h*.43,d/2+.072,trim);b(w*.62,.08,.14,0,h*.38,d/2+.04,trim);break;
    case 15: legs(h*.68);b(w,.08,d,0,h*.68,0);cylinder(w*.34,h*.48,0,h*.68+.08,0,trim);cylinder(w*.36,.06,0,h*1.16+.08,0,detail);break;
    case 16:
      b(w,h,d,0,0,0); b(w+.22,.10,d+.25,0,h,0,trim);
      b(w*.82,h*.33,.07,0,h*.49,d/2+.025,'#465957');
      for(const x of [-w*.23,0,w*.23]) b(.043,h*.33,.09,x,h*.49,d/2+.026,trim);
      b(w*.9,.10,.32,0,h*.40,d/2+.07,trim);break;
    case 17:
      cylinder(.18,.09,0,0,0); cylinder(.055,h*.77,0,.09,0);
      b(w*.22,.33,d*.26,0,h*.77,0,trim); b(w*.15,.125,.028,0,h*.77+.145,d*.13,'#414c49');break;
    case 18:
      const cap=.11+h*.58;
      lathe([[.23,0],[.24,.035],[.24,.075],[.21,.10],[.16,.125],[.15,cap-.11],[.158,cap-.048],[.19,cap-.02],[.192,cap+.018],[.171,cap+.057],[.139,cap+.083],[.087,cap+.102],[.062,cap+.11]],0,0,0,'#9c5944');
      for(const x of [-.19,.19]) b(.13,.16,.19,x,.11+h*.32,0,'#b97654');break;
    case 19:
      const r=d*.135, top=.10+h*.77;
      lathe([[r*1.43,0],[r*1.44,.025],[r*1.42,.065],[r*1.17,.096],[r,.13],[r,.10+h*.52],[r,top-.09],[r*.96,top-.044],[r*.81,top-.015],[r*.60,top]],0,0,0);
      cylinder(d*.137,.13,0,.10+h*.60,0,detail);break;
    case 20:
      posts(2,h*.42); b(w*.68,h*.47,d*.51,0,h*.42,0,'#526e76');
      b(w*.56,.095,.035,0,h*.73,d*.258,'#343d3a');break;
    case 21:
      for(let k=0;k<3;k++) {
        const x=(k-1)*w*.32;
        for(const z of [-d*.31,d*.31]) b(.064,h*.62,.064,x,0,z);
        b(.064,.068,d*.68,x,h*.62,0,trim);
      }
      b(w,.075,.10,0,0,-d*.31);break;
    case 22:
      legs(h); b(w+.21,.10,d+.21,0,h,0,'#81765c');
      for(const x of [-1,1]) b(.10,.14,d+.21,x*w*.46,h-.14,0,trim);
      cylinder(d*.16,.072,0,0,0); cylinder(.055,h*.49-.072,0,.072,0);
      b(w*.64,.095,d*.48,0,h*.49,0,trim);break;
    case 23:
      cylinder(d*.24,.13,0,0,0); cylinder(d*.12,h*.65,0,.13,0);
      b(w*.34,.14,d*.32,0,h*.65+.13,d*.04,trim);
      b(w*.09,.09,d*.26,0,h*.65+.14,d*.28,detail);break;
    case 24:
      add('bevelBox',{w:w*.88,h:h*.59,d:d*.76,bevel:.08},0,.13,0,'#566652');
      b(w*.91,.08,d*.80,0,h*.59+.13,0,'#363c38');
      for (const x of [-w*.32,w*.32]) for(const z of [-d*.27,d*.27]) cylinder(.071,.13,x,0,z,'#343735');
      for (const x of [-w*.24,0,w*.24]) b(.065,h*.45,.04,x,.19,d*.38,trim);
      b(w*.58,.045,.09,0,h*.59+.16,d*.41,'#363c38');break;
    case 25:
      cylinder(.22,.09,0,0,0);cylinder(.065,h*.61,0,.09,0);
      add('bevelBox',{w:w*.36,h:h*.32,d:d*.31,bevel:.055},0,h*.61+.09,0,'#5c6961');
      b(.09,h*.21,.075,-w*.12,h*.65+.09,d*.178,'#343638');
      for(let r=0;r<4;r++)for(let c=0;c<3;c++)b(.028,.023,.019,w*.055+(c-1)*.039,h*.68+r*.033,d*.162,detail);
      b(.12,.055,.022,w*.055,h*.85,d*.157,'#394c48');break;
    case 26:
      add('bevelBox',{w:w*.78,h:.075,d:d*.70,bevel:.045},0,.16,0,trim);
      for (const x of [-w*.28,w*.28]) for (const z of [-d*.26,d*.26]) cylinder(.09,.16,x,0,z,'#343735');
      for(const x of [-w*.30,w*.30]) b(.064,h*.55,.064,x,.235,-d*.30,body);
      b(w*.66,.065,.075,0,.235+h*.55,-d*.30,'#90968a');break;
    case 27:
      for (const x of [-w*.25,w*.25]) add('bevelBox',{w:.083,h:h*1.37,d:.11,bevel:.014},x,0,0,body);
      for(let k=1;k<=6;k++) b(w*.50,.046,.09,0,h*k*.185,0,trim);
      for(const x of [-w*.25,w*.25]) for(const y of [.16,h*1.13]) b(.13,.055,d*.24,x,y,-d*.12,body);break;
  }
  // Functional details in place of the same decorative studs on every item.
  const q=.028+g*.006, dark='#414844', steel='#899089';
  const front=(width,height,depth,x,y,z,color=steel)=>b(width,height,depth,x,y,z+depth/2,color);
  switch(family){
    case 0: for(const x of [-w*.43,w*.43]) {b(q,.18,d*.69,x,.62,0,dark);b(q,.11,.08,x,.51,d*.28,dark);}break;
    case 1: cylinder(.078,.22+q,0,.15,0,steel);front(.067,.15,q,0,.32,.048,dark);break;
    case 2: for(const x of [-w*.46,w*.46]) for(const z of [-d*.42,d*.42]) b(.15,.035+q,.15,x,0,z,steel);break;
    case 3: for(const x of [-w*.44,w*.44]) front(.065,.13,q,x,.16,d/2,dark);break;
    case 4: front(w*.43,h*.60,.035,0,h*.19,d*.35,trim);front(q,.17,.022,w*.145,h*.44,d*.35+.035,dark);break;
    case 5: front(w*.57,.20,.04,0,h-.21,d*.38,trim);b(w*.58,.06,d*.57,0,h-.275,0,steel);break;
    case 6: b(w*.91,q,.10,0,.07,-d*.22,steel);break;
    case 7: front(w*.39,.08,q,0,.19,d*.38,detail);break;
    case 8: cylinder(d*.30,.018+q*.15,0,.371,0,'#574737');break;
    case 9: front(w*.54,.12,q,0,h+.21,.045,trim);break;
    case 10: for(const x of [-w*.44,w*.44])b(q,.045,d,x,.37,0,dark);break;
    case 11: for(let k=0;k<2+(g%4);k++) b(q,h*.65,.05,(k/(1+(g%4))-.5)*w*.87,h*.30,0,trim);break;
    case 12: for(const z of [-d*.39,d*.39]) b(w*.86,.09+q,.05,0,h*.57-.09-q,z,dark);break;
    case 13: for(const x of [-w*.045,w*.045]) front(q,.135,.04,x,h*.47,d/2+.065,dark);break;
    case 14: front(q,.14,.026,w*.34,h*.31,d/2,dark);break;
    case 15: for(const x of [-w*.39,-w*.29]) b(q,h*.73,.045,x,0,d*.42,steel);
      for(let k=1;k<=4;k++) b(w*.10,.033,.05,-w*.34,h*k*.14,d*.42,steel);break;
    case 16: front(w*.70,.11,q,0,h*.87,d/2,trim);break;
    case 17: front(w*.10,q,.02,0,h*.77+.06,d*.13,dark);break;
    case 18: for(const x of [-.25,.25]) b(q,.096,.12,x,.11+h*.348,0,dark);break;
    case 19: cylinder(d*.138,q,0,.10+h*.44,0,detail);break;
    case 20: front(w*.46,.09,q,0,h*.55,d*.255,steel);break;
    case 21: for(const x of [-w*.32,0,w*.32]) b(.13,q,.13,x,0,d*.31,steel);break;
    case 22: for(const z of [-d*.42,d*.42]) b(w+.21,q,.087,0,h-.06,z,trim);break;
    case 23: front(.11,q,.08,0,h*.65+.16,d*.39,steel);break;
  }
  // Select the visible structural parts for each family. Panel contacts,
  // inlays and tiny fasteners keep their original square mating faces.
  const primary = [
    o=>o.offset[1]===.43 || o.offset[1]>=.64, // seat/back slats
    o=>o.offset[1]>=h+.03,                    // lamp head
    o=>o.offset[1]===h,                        // shelter canopy
    o=>o.args.w===w && o.args.d===d,          // shelves
    o=>o.args.h===h || o.offset[1]===h,         // service cabinet
    o=>o.args.w>=w*.9,                        // kiosk counter and canopy
    o=>o.args.w>=w*.9,                        // bike rack rails
    o=>o.args.w>=w*.58,                       // plinth steps
    ()=>false,                               // lathed planter
    o=>o.args.w>=w*.82,                       // sign board
    o=>o.args.w===w,                          // bridge deck and handrails
    o=>o.args.w>=w*.87,                       // fence rails
    o=>o.offset[1]===h*.57,                   // table edge
    o=>o.args.w===w,                          // cupboard carcass
    o=>o.offset[1]===h,                       // booth roof
    o=>o.args.w===w,                          // tank service platform
    o=>o.offset[1]===h || o.args.d===.32,     // newsstand roof and ledge
    o=>o.args.h===.33,                        // parking terminal head
    ()=>false,                               // lathed hydrant
    ()=>false,                               // lathed bollard
    o=>o.args.h===h*.47,                      // mailbox envelope
    o=>o.args.h===.068,                       // corral upper rails
    o=>o.offset[1]===h || o.args.h===.095,     // café canopy and table edge
    o=>o.args.h===.14,                        // fountain spout housing
  ][family] ?? (()=>false);
  for (const op of ops) {
    const a=op.args;
    if (a.shape==='box' && primary(op)) {
      a.shape='bevelBox';
      a.bevel=Math.min(a.w,a.d)*(.075+p*.007);
    }
  }
  // The taper of these turned parts is modeled rather than painted on.
  for (const op of ops) {
    const a=op.args;
    if (a.shape!=='cylinder' || ![1,9,15,17,23].includes(family) || a.h<.105) continue;
    const r=a.radius,t=a.h,e=Math.min(t*.19,r*.23);
    op.tool='build.lathe';
    op.args={profile:[[r*.85,0],[r*.95,e*.35],[r,e],[r,t-e],[r*.95,t-e*.35],[r*.85,t]],
      segments:20+2*p,color:a.color};
  }
  // Дополнительные серии — масштабные вариации тех же базовых рецептов,
  // а не новые авторские модели. Исходные 1792 ID сохраняют прежний вид.
  const scale=1+Math.floor(id/BASE_MODEL_COUNT)*.047;
  if(scale!==1) for(const op of ops){
    op.offset=op.offset.map(n=>n*scale);
    for(const key of ['w','h','d','radius','bevel'])if(typeof op.args[key]==='number')op.args[key]*=scale;
    if(op.args.profile)op.args.profile=op.args.profile.map(([r,h])=>[r*scale,h*scale]);
  }
  return ops;
}
export function materialRecipe(id, variant, side, size=64) {
  const [family,palette,grade]=decode(id);
  if (!Number.isInteger(variant)||variant<0||variant>=VARIANTS||!Number.isInteger(side)||side<0||side>=sides.length||!Number.isInteger(size)||size<8||size>256) throw new RangeError('Параметры текстуры вне каталога');
  return {kind:'urban', width:size,height:size,urban:{family,palette,grade,variant,side},
    seed:id*24+variant*6+side,withNormals:false,withDamaged:false};
}
