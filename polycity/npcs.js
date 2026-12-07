// Small cast anchored in the existing city; coordinates are outside furniture
// and do not change the existing shop transaction or mission trigger points.
export const CITY_NPCS = Object.freeze([
  {id:'cafe-host',name:'Работница кафе',x:19,y:-18,yaw:180,role:'cafe',coat:'#85604c'},
  {id:'books-host',name:'Книготорговец',x:19,y:14,yaw:180,role:'books',coat:'#59675c'},
  {id:'store-host',name:'Продавец',x:-45,y:46,yaw:180,role:'store',coat:'#6d6958'},
  {id:'post-host',name:'Почтальон',x:-13,y:14,yaw:180,role:'post',coat:'#647484'},
  {id:'workshop-host',name:'Механик',x:-13,y:-50,yaw:180,role:'mechanic',coat:'#716a5c'},
  {id:'warehouse-worker',name:'Работник склада',x:8.4,y:37,yaw:90,role:'warehouse',coat:'#8a745b'},
  {id:'radio-host',name:'Редактор радио',x:8.4,y:91,yaw:90,role:'radio',coat:'#656b82'},
].map(Object.freeze));
export const FLOOR_NPC = Object.freeze({id:'floor-resident',name:'Житель',x:0,y:3.5,yaw:180,role:'resident',coat:'#697d76'});
export function npcLine(role, context={}) {
  switch(role){
    case 'cafe': return 'Работница кафе: выбери еду на прилавке и оплати её на кассе.';
    case 'books': return 'Книготорговец: книги и канцтовары стоят слева от входа.';
    case 'store': return 'Продавец: сувениры на полке, оплата у кассы.';
    case 'post': return 'Почтальон: по утрам доставка идёт через центральный бульвар.';
    case 'mechanic': return 'Механик: при повреждении доедь до автосервиса на бульваре.';
    case 'warehouse': return context.phase===1 ? 'Работник склада: остановись у склада и забери запись для радио.' : 'Работник склада: грузы отправляются с бульвара.';
    case 'radio': if(context.freeRoam)return 'Редактор: городское радио работает круглосуточно.'; return context.phase===2 ? 'Редактор: запись ждут в эфире. Остановись у радио и передай её.' : context.stage>=1 ? 'Редактор: выпуск о ночном пароме уже прозвучал в эфире.' : 'Редактор: мы ждём запись из доков.';
    case 'resident': return 'Житель: привет! Здесь жилой этаж; выход там же, где вход.';
    default: return '';
  }
}
export function nearestNpc(npcs,player,radius=2.1,visible=()=>true) {
  return npcs.filter(n=>Math.hypot(n.x-player.x,n.y-player.y)<=radius && visible(n))
    .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0] || null;
}
