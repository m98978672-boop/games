export const SHOPS = Object.freeze([
  {id:'cafe',board:'ПРОДУКТЫ',name:'Кафе «Грань» · продукты',x:16,y:-16,items:[['bun','Булочка',22,'#c69761'],['water','Вода',14,'#6fa7ad'],['meal','Обед',48,'#9d674c']]},
  {id:'books',board:'КНИГИ',name:'Лавка «Спектр» · книги и канцтовары',x:16,y:16,items:[['book','Книга',36,'#997067'],['notebook','Блокнот',19,'#597f6d'],['pencil','Карандаши',12,'#d5b265']]},
  {id:'souvenir',board:'СУВЕНИРЫ',name:'Городская лавка · сувениры',x:-48,y:48,items:[['model','Макет башни',59,'#b29d6a'],['mug','Кружка',29,'#6d9a8c'],['postcard','Открытка',9,'#ba8f79']]},
]);
// Ground-floor storefronts face the southern sidewalk, not the parcel center.
export const shopEntrance=shop=>({x:shop.x,y:shop.y-10.6});
export const WAGE=120;
export const goods=Object.fromEntries(SHOPS.flatMap(s=>s.items.map(([id,name,base,color])=>[id,{id,name,base,color,shop:s.id}])));
export const shelf=(shop,i)=>({x:shop.x-4.6+(i-1)*.85,y:shop.y-5.55});
export const till=shop=>({x:shop.x+4.25,y:shop.y-5.55});
export function createEconomy(saved){
  const integer=(v,f,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:f;
  return {cash:integer(saved?.cash,85,1e9),stock:Object.fromEntries(Object.keys(goods).map(id=>[id,integer(saved?.stock?.[id],6,6)])),
    owned:Object.fromEntries(Object.keys(goods).map(id=>[id,integer(saved?.owned?.[id],0,10000)])),basket:{}, shop:null, wages:integer(saved?.wages,0,1e6)};
}
export const price=(e,id)=>Math.max(1,Math.round(goods[id].base*(1+(6-e.stock[id])*.065)));
export const basketCost=e=>Object.entries(e.basket).reduce((n,[id,count])=>n+ePrice(e,id,count),0);
const ePrice=(e,id,count)=>price(e,id)*count;
export function takeItem(e,shop,id){
  if(goods[id]?.shop!==shop) return 'invalid';
  if(e.shop && e.shop!==shop) return 'other';
  const count=e.basket[id]||0;
  if(count>=e.stock[id]) return 'empty';
  if(Object.values(e.basket).reduce((n,x)=>n+x,0)>=5) return 'full';
  e.shop=shop;e.basket[id]=count+1;return 'taken';
}
export function returnBasket(e){e.basket={};e.shop=null;}
export function checkout(e,shop){
  if(e.shop!==shop) return false;
  const total=basketCost(e);
  if(!total || e.cash<total) return false;
  e.cash-=total;
  for(const [id,n] of Object.entries(e.basket)){e.stock[id]-=n;e.owned[id]+=n;}
  returnBasket(e);return true;
}
export function replenish(e){for(const id of Object.keys(goods)) e.stock[id]=Math.min(6,e.stock[id]+1);}
export function payDelivery(e){if(e.wages) return false;e.wages=1;e.cash+=WAGE;return true;}
// Цена зависит от степени повреждения; эвакуация включает доставку в сервис.
export function repairPrice(condition, towing=false) {
  const c=Number.isFinite(condition)?Math.max(0,Math.min(100,condition)):100;
  return Math.ceil((100-c)/10)*2+(towing?10:0);
}
export function restoreCondition(value) {
  return Number.isFinite(value)&&value>=0&&value<=100 ? value : 100;
}
