const models=[
 {id:'sedan',name:'Городской седан',type:'Транспорт · гражданский',kind:'car',colors:['#d6b943','#8c692a','#f0d95b']},
 {id:'taxi',name:'Такси',type:'Транспорт · служебный',kind:'car',colors:['#d9d6c4','#827c6b','#f2c84e']},
 {id:'hatch',name:'Компактный хэтчбек',type:'Транспорт · малый класс',kind:'hatch',colors:['#6ba9a0','#355f5a','#85cfc0']},
 {id:'ped',name:'Пешеход',type:'Персонаж · гражданский',kind:'ped',colors:['#d18456','#526f91','#dfa67b']},
 {id:'cop',name:'Полицейский',type:'Персонаж · служба',kind:'cop',colors:['#6886b5','#344d76','#8ba4d1']},
 {id:'tree',name:'Городское дерево',type:'Окружение · растительность',kind:'tree',colors:['#659252','#335a3c','#8ab663']},
 {id:'lamp',name:'Уличный фонарь',type:'Окружение · освещение',kind:'lamp',colors:['#83908a','#4e5c57','#f4cb65']},
 {id:'crate',name:'Ящик с грузом',type:'Предмет · окружение',kind:'crate',colors:['#b67446','#70452f','#d2975c']}
];
const saved=JSON.parse(localStorage.getItem('modelReview-v1')||'{}');let selected=0,rotation=0,chosenRating=null;
const canvas=document.getElementById('modelCanvas'),ctx=canvas.getContext('2d');
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
function poly(c,pts,color,stroke){c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);c.closePath();c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke()}}
function ellipse(c,x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill()}
function line(c,pts,color,width=2){c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke()}
function drawCar(c,m,small=false){const [body,shade,light]=m.colors,s=small?.60:1;c.save();c.scale(s,s);
 // soft ground shadow
 ellipse(c,0,76,129,33,'rgba(0,0,0,.35)');
 // wheels, rear then front
 for(const [x,y] of [[-83,28],[74,25],[-63,67],[90,61]]){ellipse(c,x,y,17,10,'#171a18');ellipse(c,x,y,8,5,'#7b817a');ellipse(c,x,y,3,2,'#c3c9bd')}
 // body lower side
 poly(c,[[-119,7],[-47,25],[105,-7],[112,19],[64,48],[-82,73],[-119,53]],shade,'#30332c');
 poly(c,[[-119,7],[-47,25],[105,-7],[69,-31],[-83,-49]],body,'#272d26');
 // hood and trunk highlights
 poly(c,[[-119,7],[-47,25],[5,3],[-65,-20]],light);
 poly(c,[[5,3],[105,-7],[69,-31],[-4,-22]],body);
 // windscreen cabin
 poly(c,[[-66,-20],[-43,-59],[25,-69],[69,-31],[5,3]],'#303d3a','#252c29');
 poly(c,[[-53,-24],[-37,-52],[-8,-57],[-7,-7]],'#91b7aa');
 poly(c,[[-1,-8],[4,-59],[21,-62],[56,-32]],'#769d91');
 line(c,[[-7,-7],[5,3],[4,-59]],'#26312e',3);
 // side windows and trim
 poly(c,[[5,3],[69,-31],[65,-5],[20,20]],'#607f78');line(c,[[18,15],[60,-8]],'#bdcab3',2);
 // lamps / grill
 ellipse(c,-111,12,6,4,'#fff0a1');ellipse(c,-111,22,5,3,'#e95f43');
 line(c,[[89,5],[102,1]],'#fff0a1',4);line(c,[[92,18],[103,13]],'#e94d3e',4);
 line(c,[[-78,36],[-67,41]],'#d0b94d',2);line(c,[[49,5],[52,8]],'#e1e3d7',2);
 // door seam
 line(c,[[5,3],[-3,43]],'#493b24',1);line(c,[[20,16],[28,17]],'#d8c357',2);
 c.restore()}
function drawPed(c,m,small=false){const [skin,shirt,cap]=m.colors,s=small?.76:1;c.save();c.scale(s,s);ellipse(c,0,70,35,12,'rgba(0,0,0,.35)');
 // legs
 poly(c,[[-15,29],[0,31],[-6,64],[-19,67],[-24,61]],'#353a36');poly(c,[[2,29],[16,27],[21,60],[10,68],[2,61]],'#252a28');
 poly(c,[[-23,61],[-7,60],[-3,69],[-23,73],[-31,68]],'#d3c5a1');poly(c,[[8,62],[21,59],[31,67],[16,74],[6,69]],'#c2b590');
 // torso
 poly(c,[[-25,-12],[18,-17],[27,27],[14,42],[-24,34],[-34,9]],shirt,'#33342d');
 poly(c,[[-25,-12],[-4,-5],[-7,37],[-24,34],[-34,9]],m.kind==='cop'?'#4c6896':'#526f91');
 // arms
 line(c,[[-29,-2],[-42,19],[-38,34]],skin,8);line(c,[[20,-6],[33,11],[28,24]],skin,8);
 // neck head
 poly(c,[[-11,-28],[10,-27],[12,-11],[-7,-8]],skin);ellipse(c,0,-46,19,23,skin);
 // ear, nose, eyes
 ellipse(c,-19,-45,5,7,'#d8996d');poly(c,[[15,-49],[24,-44],[14,-40]],skin);ellipse(c,5,-48,2,2,'#24231f');
 // hair / cap
 if(m.kind==='cop'){poly(c,[[-19,-50],[-16,-65],[0,-70],[17,-61],[19,-49],[8,-54],[-4,-55]],'#353934');poly(c,[[-21,-58],[0,-66],[21,-58],[18,-51],[-19,-51]],cap);poly(c,[[-3,-65],[2,-72],[8,-65]],'#e3c85e')}
 else poly(c,[[-18,-48],[-15,-64],[-4,-70],[11,-66],[19,-55],[14,-53],[5,-59],[-9,-53]],'#594638');
 // clothes detail
 line(c,[[-7,-5],[-5,31]],'#e2cfad',2);ellipse(c,-4,7,2,2,'#dfcfaa');
 c.restore()}
function drawTree(c,m,small=false){const [leaf,dark,bright]=m.colors,s=small?.7:1;c.save();c.scale(s,s);ellipse(c,0,80,53,16,'rgba(0,0,0,.35)');
 poly(c,[[-15,36],[10,29],[13,77],[-5,84],[-18,72]],'#79543a');poly(c,[[-2,43],[11,34],[19,78],[4,83]],'#a06e43');
 // canopy clustered geometric lobes
 const lobes=[[-34,-2,33],[0,-19,40],[35,-2,31],[-19,-37,29],[20,-48,30],[-3,9,38],[43,-32,24]];
 lobes.forEach(([x,y,r],i)=>{ellipse(c,x,y,r,r*.75,i%2?dark:leaf);poly(c,[[x-r*.7,y-6],[x-5,y-r*.85],[x+r*.7,y-r*.35],[x+r*.45,y+r*.35],[x-r*.4,y+r*.48]],i%2?leaf:bright);});
 ellipse(c,-22,-50,7,5,'#a4c873');ellipse(c,25,-20,8,6,'#a4c873');c.restore()}
function drawLamp(c,m,small=false){const [metal,shade,glow]=m.colors,s=small?.78:1;c.save();c.scale(s,s);ellipse(c,0,86,35,10,'rgba(0,0,0,.32)');
 poly(c,[[-10,68],[11,68],[14,79],[-14,79]],'#444c47');poly(c,[[-6,65],[7,65],[6,-57],[-3,-57]],metal);line(c,[[1,-47],[44,-67],[61,-60]],metal,7);line(c,[[1,-47],[44,-67],[61,-60]],'#a8b2a5',2);
 poly(c,[[42,-68],[68,-67],[76,-57],[42,-54]],shade,'#41463d');poly(c,[[47,-57],[72,-57],[69,-51],[48,-51]],glow);
 ellipse(c,60,-53,25,18,'rgba(255,218,114,.13)');line(c,[[-4,-20],[8,-20]],'#69746c',2);c.restore()}
function drawCrate(c,m,small=false){const [front,dark,top]=m.colors,s=small?.7:1;c.save();c.scale(s,s);ellipse(c,0,64,54,16,'rgba(0,0,0,.32)');
 poly(c,[[-53,-20],[0,-49],[54,-22],[1,8]],top,'#543d2d');poly(c,[[-53,-20],[1,8],[1,63],[-53,34]],front,'#543d2d');poly(c,[[1,8],[54,-22],[54,34],[1,63]],dark,'#543d2d');
 poly(c,[[-43,-18],[0,-40],[44,-20],[1,1]],'#c58d57');line(c,[[-43,-18],[-43,29],[1,52],[1,1],[-43,-18]],'#72492f',5);line(c,[[1,1],[44,-20],[44,26],[1,52]],'#533c2d',5);line(c,[[-33,-16],[1,2],[33,-16]],'#e2b47d',3);
 // stencil mark
 line(c,[[-24,13],[22,35]],'#e5b986',4);line(c,[[-25,22],[22,43]],'#e5b986',2);c.restore()}
function paint(c,m,angle=0,small=false){const w=c.canvas.width,h=c.canvas.height;c.clearRect(0,0,w,h);c.save();c.translate(w/2,h/2+(small?0:25));c.rotate(angle*Math.PI/180);if(m.kind==='car'||m.kind==='hatch')drawCar(c,m,small);if(m.kind==='ped'||m.kind==='cop')drawPed(c,m,small);if(m.kind==='tree')drawTree(c,m,small);if(m.kind==='lamp')drawLamp(c,m,small);if(m.kind==='crate')drawCrate(c,m,small);c.restore()}
function buildList(){const list=$('#modelList');list.innerHTML='';models.forEach((m,i)=>{const b=document.createElement('button');b.className='model-item'+(i===selected?' active':'');b.innerHTML=`<span class="thumb"><canvas width="100" height="80"></canvas></span><span class="item-name">${m.name}</span><span class="mini-rating">${saved[m.id]?.rating?({good:'✦',okay:'≈',bad:'↻'}[saved[m.id].rating]):''}</span><span class="item-num">0${i+1}</span>`;b.onclick=()=>select(i);list.append(b);paint(b.querySelector('canvas').getContext('2d'),m,25,true)})}
function select(i){selected=i;rotation=0;chosenRating=saved[models[i].id]?.rating||null;$('#feedback').value=saved[models[i].id]?.note||'';$('#thanks').classList.remove('show');render()}
function render(){const m=models[selected],data=saved[m.id]||{};$('#modelName').textContent=m.name;$('#modelType').textContent=m.type;$('#modelIndex').textContent=`${String(selected+1).padStart(2,'0')} / 08`;
 $('#modelState').textContent=data.rating?({good:'Оценка: нравится',okay:'Оценка: неплохо',bad:'Нужно переделать'}[data.rating]):'Ждёт твоей оценки';$('#reviewCount').textContent=data.rating?'1 отзыв':'0 отзывов';$$('.rating').forEach(b=>b.classList.toggle('selected',b.dataset.rating===chosenRating));paint(ctx,m,rotation,false);buildList();let n=models.filter(x=>saved[x.id]?.rating).length;$('#progressText').textContent=`${n} / ${models.length} оценено`;$('#progressBar').style.width=`${n/models.length*100}%`}
function save(){if(!chosenRating){$('#thanks').textContent='Сначала выбери оценку выше.';$('#thanks').classList.add('show');return}const m=models[selected];saved[m.id]={rating:chosenRating,note:$('#feedback').value.trim(),updatedAt:new Date().toISOString()};localStorage.setItem('modelReview-v1',JSON.stringify(saved));$('#thanks').textContent='✓ Отзыв сохранён. Он попадёт в экспорт отзывов.';$('#thanks').classList.add('show');render()}
$$('.rating').forEach(b=>b.addEventListener('click',()=>{chosenRating=b.dataset.rating;$$('.rating').forEach(x=>x.classList.toggle('selected',x===b));$('#thanks').classList.remove('show')}));$('#sendFeedback').addEventListener('click',save);$('#rotate').addEventListener('click',()=>{rotation=(rotation+45)%360;paint(ctx,models[selected],rotation,false)});$('#reset').addEventListener('click',()=>{rotation=0;paint(ctx,models[selected],0,false)});document.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){rotation=(rotation+45)%360;paint(ctx,models[selected],rotation,false)}if(e.key==='ArrowLeft'){rotation=(rotation-45+360)%360;paint(ctx,models[selected],rotation,false)}});$('#export').addEventListener('click',()=>{const output={project:'Изометрический город — набор 01',exportedAt:new Date().toISOString(),reviews:models.map(m=>({model:m.name,...(saved[m.id]||{rating:null,note:''})}))};const blob=new Blob([JSON.stringify(output,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='model-reviews.json';a.click();URL.revokeObjectURL(a.href)});window.addEventListener('resize',()=>paint(ctx,models[selected],rotation,false));render();