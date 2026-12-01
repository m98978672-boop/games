// Stable, zero-padded IDs: family × 8 profiles/palettes × 8 configurations.
export const modelFamilies = ['Скамья','Фонарь','Навес','Стеллаж','Тумба','Киоск','Велостойка','Подиум','Вазон','Стойка указателя','Мостик','Ограда','Стол','Шкаф','Будка','Водонапорная башня'];
export const materialFamilies = ['Кирпич','Паркет','Терраццо','Сланец','Керамика','Бетон','Гранит','Ткань','Медь','Плитка','Гравий','Штукатурка','Кровля','Мозаика','Рифлёная сталь','Пробка'];
export const sides = ['Перед','Зад','Лево','Право','Верх','Низ'];
export const VARIANTS = 4;
export const COUNT = 16 * 8 * 8;
const palette = [[179,111,85],[148,155,147],[111,146,151],[191,163,115],[149,119,153],[111,147,113],[98,109,129],[200,188,164]];
function decode(id) {
  if (!Number.isInteger(id) || id < 0 || id >= COUNT) throw new RangeError('ID ресурса вне каталога');
  return [id >> 6, (id >> 3) & 7, id & 7];
}
export function assetName(id, materials = false) {
  const [family, profile, grade] = decode(id);
  return `${(materials ? materialFamilies : modelFamilies)[family]} · ${profile+1}.${grade+1}`;
}
export function modelRecipe(id) {
  const [family,p,g] = decode(id), w=1.15+p*.18, h=1.05+p*.11, d=.82+(7-p)*.09;
  const ops=[], body='#526e73', trim='#c49b72', detail='#dddbad';
  const add=(shape,args,x,y,z,color)=>ops.push({tool:'build.primitive',args:{shape,...args,color},offset:[x,y,z]});
  const b=(a,c,e,x,y,z,col=body)=>add('box',{w:a,h:c,d:e},x,y,z,col);
  const cylinder=(r,height,x,y,z,col=body)=>add('cylinder',{radius:r,h:height,segments:12},x,y,z,col);
  const posts=(n,height,z=0,start=0) => { for(let i=0;i<n;i++) b(.08,height,.08,(i/(n-1)-.5)*(w-.12),start,z); };
  const shelves=(n,start=.18,end=h)=>{for(let i=0;i<n;i++) b(w,.08,d,0,start+(end-start)*i/(n-1),0,trim);};
  const legs=(height)=>{posts(2,height,-d*.42);posts(2,height,d*.42);};
  switch(family){
    case 0: legs(.43);b(w,.09,d,0,.43,0,trim);posts(2,.48,-d*.42,.52);b(w,.27,.08,0,.72,-d*.42,trim);break;
    case 1: cylinder(.23,.15,0,0,0); cylinder(.06,h,0,.15,0); b(w*.52,.12,.15,0,h+.15,0); for(const x of [-w*.2,w*.2]) b(.2,.12,.22,x,h+.03,0,detail);break;
    case 2: legs(h); b(w+.25,.09,d+.2,0,h,0,trim);break;
    case 3: posts(2,h,-d*.42);posts(2,h,d*.42);shelves(2+(g%4),.16,h-.08);break;
    case 4: b(w*.65,h,d*.7,0,0,0); b(w*.68,.07,d*.74,0,h,0,trim);break;
    case 5: b(w,h*.5,d,0,0,0);legs(h);b(w+.14,.09,d+.18,0,h,0,trim);b(w*.9,.08,d+.1,0,h*.5,0,detail);break;
    case 6: b(w,.07,d*.62,0,0,0);posts(3+g%4,.52,-d*.22,.07); b(w,.08,.08,0,.59,-d*.22,trim);break;
    case 7: b(w,.16,d,0,0,0);b(w*.8,.14,d*.76,0,.16,0,trim);b(w*.58,.15,d*.5,0,.3,0);break;
    case 8: cylinder(d*.38,.45,0,0,0,trim);cylinder(.07,h*.48,0,.45,0);add('sphere',{radius:w*.28,h:w*.56,segments:10},0,.45+h*.48,0,'#648c69');break;
    case 9: cylinder(.21,.12,0,0,0);cylinder(.07,h,0,.12,0);b(w*.82,.31,.09,0,h+.12,0,detail);break;
    case 10: b(w,.12,d,0,.25,0,trim);legs(.25); for(const z of [-d*.46,d*.46]){posts(2+g%4,.42,z,.37);b(w,.07,.07,0,.79,z);}break;
    case 11: posts(2+g%4,h,0);b(w,.07,.09,0,h,0);b(w,.07,.09,0,h*.3,0,trim);break;
    case 12: legs(h*.57);b(w,.12,d,0,h*.57,0,trim);break;
    case 13: b(w,h,d,0,0,0);for(const x of [-w*.24,w*.24])b(w*.46,h*.92,.065,x,.04,d/2+.033,trim);break;
    case 14: b(w,h,d,0,0,0);b(w+.15,.08,d+.15,0,h,0,trim);b(w*.5,h*.45,.06,0,h*.43,d/2+.03,detail);break;
    case 15: legs(h*.68);b(w,.08,d,0,h*.68,0);cylinder(w*.34,h*.48,0,h*.68+.08,0,trim);cylinder(w*.36,.06,0,h*1.16+.08,0,detail);break;
  }
  // Eight different attachment layouts, visible as front hardware or roof/edge fittings.
  const cols=1+(g&3), rows=1+(g>>2);
  const roof=ops.reduce((a,c)=>c.offset[1]+c.args.h>a.offset[1]+a.args.h?c:a);
  const [rx,ry,rz]=roof.offset, r=roof.args.radius;
  // A sphere has no flat top; place fittings on the planter rim instead.
  const top=family===8?.45:ry+roof.args.h;
  const spanX=family===8?d*.34:(roof.args.w??r)*.78;
  const spanZ=family===8?d*.34:(roof.args.d??r)*.78;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++) {
    const a=spanX/cols, e=spanZ/rows;
    b(a*.63,.04+g*.006,e*.63,rx+(i-(cols-1)/2)*a,top,rz+(j-(rows-1)/2)*e,detail);
  }
  return ops;
}
function hash(x,y,seed) {
  let n=Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^Math.imul(seed+1,1274126177);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
}
const mod=(x,n)=>((x%n)+n)%n;
function pattern(kind,x,y,n,seed) {
  const a=hash(x,y,seed)-.5, row=Math.floor(y/n), col=Math.floor(x/n);
  switch(kind) {
    case 0: return mod(y,n)<1 || mod(x+(row%2)*n,n*2)<1 ? -29 : 13*hash(Math.floor((x+(row%2)*n)/(n*2)),row,seed)+a*8;
    case 1: return mod(y,n)<1 || mod(x+row*n,n*4)<1 ? -27 : 12*Math.sin(x*.3+Math.sin(y*.8)*2)+17*(hash(0,row,seed)-.5);
    case 2: return a>.31 ? 44 : a<-.33 ? -32 : a*7;
    case 3: return 20*Math.sin(y*.42+2*Math.sin(x*.13))+a*10;
    case 4: return mod(y,n)<1 || mod(x,n)<1 ? -24 : 14*(1-mod(y,n)/n)+a*3;
    case 5: return a*18 + 13*(hash(col,row,seed)-.5);
    case 6: return a*56 + Math.sin((x+y)*.19)*11;
    case 7: return ((x%2===y%2)?12:-12) + a*8;
    case 8: return Math.sin(x*.11+y*.15)*22+a*8;
    case 9: return ((col+row)%2?18:-14)+a*5;
    case 10:return 42*(hash(x>>1,y>>1,seed)-.5)+a*28;
    case 11:return 16*(hash(x>>2,y>>2,seed)-.5)+a*10;
    case 12:return mod(y,n)<2?-31:mod(x+(row%2)*n/2,n)<1?-18:13*(1-mod(y,n)/n)+a*13;
    case 13:return mod(y,n)<1||mod(x,n)<1?-34:48*(hash(col,row,seed)-.5);
    case 14:return mod(x+y,n)<2?24:-6+a*7;
    case 15:return a*27+(hash(x>>2,y>>1,seed)>.82?-26:8);
  }
}
export function texturePixels(id, variant, side, size=64) {
  const [kind,p,g]=decode(id);
  if (!Number.isInteger(variant)||variant<0||variant>=VARIANTS||!Number.isInteger(side)||side<0||side>=sides.length||!Number.isInteger(size)||size<8||size>256) throw new RangeError('Параметры текстуры вне каталога');
  const data=new Uint8ClampedArray(size*size*4), seed=id*24+variant*6+side;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=Math.floor(i*64/size),v=Math.floor(j*64/size);
    const x=(side%2?v:u)+variant*7, y=(side%2?u:v)+side*3;
    const value=pattern(kind,x,y,4+g,seed)*(0.82+variant*.12)+variant*4+(g-3)*2+(hash(u>>3,v>>3,seed)-.5)*7;
    const edge=Math.min(u,v,63-u,63-v);
    const tone=side===4?10:side===5?-16:side*3-4;
    for(let c=0;c<3;c++) data[(j*size+i)*4+c]=palette[p][c]+value+tone+(edge<2?(side===4?10:-7):0);
    data[(j*size+i)*4+3]=255;
  }
  return data;
}
