import * as THREE from 'three';

const { visuals, data, view } = window.SKYHOP_SCENE;
const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#20394a', 260, 620);
const camera = new THREE.PerspectiveCamera(view === 'overview' ? 42 : 45, window.innerWidth / window.innerHeight, 0.1, 900);
if (view === 'models') { camera.position.set(48, 48, 88); camera.lookAt(1, 23, 37); }
else if (view === 'gameplay') { camera.position.set(-20, 52, 18); camera.lookAt(-51, 28, -18); }
else if (view === 'hero') { camera.position.set(78, 78, 115); camera.lookAt(3, 25, 15); }
else { camera.position.set(160, 130, 170); camera.lookAt(66, 30, -22); }

scene.add(new THREE.HemisphereLight('#d8eee8', '#23364a', 1.25));
const key = new THREE.DirectionalLight('#ffe3b0', 2.15);
key.position.set(-95, 170, 115); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -220; key.shadow.camera.right = 220; key.shadow.camera.top = 170; key.shadow.camera.bottom = -170;
key.shadow.camera.near = 1; key.shadow.camera.far = 500; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.5;
scene.add(key);
const fill = new THREE.DirectionalLight('#82cbdc', 0.75); fill.position.set(140, 75, -135); scene.add(fill);
const rim = new THREE.DirectionalLight('#b5a3df', 0.35); rim.position.set(-120, 55, -120); scene.add(rim);

const materialCache = new Map();
const textureCache = new Map();
function surfaceTexture(kind) {
  if (textureCache.has(kind)) return textureCache.get(kind);
  const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
  const base=kind==='Slate'?235:kind==='Grass'?232:kind==='Wood'?225:kind==='Sand'?238:238;
  ctx.fillStyle=`rgb(${base},${base},${base})`;ctx.fillRect(0,0,128,128);
  for(let j=0;j<650;j++){
    const x=(j*73+19)%128,y=(j*41+31)%128;const n=(j*29)%25;const v=base-16+n;
    ctx.fillStyle=`rgba(${v},${v},${v},${kind==='Grass'?0.28:0.36})`;ctx.fillRect(x,y,kind==='Wood'?2:1,kind==='Wood'?8:1+(j%3));
  }
  if(kind==='Slate') {ctx.strokeStyle='rgba(92,102,107,.10)';ctx.lineWidth=1;for(let j=0;j<3;j++){ctx.beginPath();ctx.moveTo((j*41)%128,0);ctx.lineTo((j*59)%128,64);ctx.lineTo((j*83)%128,128);ctx.stroke();}}
  if(kind==='Wood') {ctx.strokeStyle='rgba(75,53,43,.34)';ctx.lineWidth=2;for(let j=0;j<8;j++){ctx.beginPath();ctx.moveTo(j*16,0);ctx.bezierCurveTo(j*16+8,32,j*16-6,72,j*16+3,128);ctx.stroke();}}
  if(kind==='Grass') {ctx.strokeStyle='rgba(70,100,75,.28)';ctx.lineWidth=1;for(let j=0;j<35;j++){const x=(j*53)%128,y=(j*29)%128;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+3,y-6);ctx.stroke();}}
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(2,2);textureCache.set(kind,texture);return texture;
}
function material(item) {
  const key = `${item.color}|${item.material}|${item.transparency}`;
  if (materialCache.has(key)) return materialCache.get(key);
  const neon = item.material === 'Neon'; const glass=item.material==='Glass';
  const textured=['Slate','Grass','Wood','Sand','Metal'].includes(item.material);
  const mat = neon ? new THREE.MeshBasicMaterial({ color:item.color,transparent:item.transparency>0,opacity:1-item.transparency,depthWrite:item.transparency<0.5,toneMapped:false }) : new THREE.MeshStandardMaterial({ color:item.color,roughness:glass?0.18:item.material==='Metal'?0.42:item.material==='Slate'?0.92:item.material==='Grass'?0.95:0.78,metalness:item.material==='Metal'?0.35:glass?0.05:0.03,transparent:item.transparency>0,opacity:1-item.transparency,depthWrite:item.transparency<0.5,side:THREE.DoubleSide,map:textured?surfaceTexture(item.material):null,bumpMap:textured&&item.material!=='Metal'?surfaceTexture(item.material):null,bumpScale:item.material==='Slate'?0.12:item.material==='Wood'?0.1:0.05 });
  materialCache.set(key, mat); return mat;
}

function matrix(rows) {
  const m = new THREE.Matrix4();
  m.set(rows[0][0], rows[0][1], rows[0][2], 0, rows[1][0], rows[1][1], rows[1][2], 0, rows[2][0], rows[2][1], rows[2][2], 0, 0, 0, 0, 1);
  return m;
}
function wedgeGeometry(size) {
  const [w,h,d]=size.map(n=>n/2);const p=[-w,-h,-d, w,-h,-d, -w,h,-d, w,h,-d, -w,-h,d, w,-h,d];
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1,0,0,1,0],2));g.setIndex([0,2,1,1,2,3,4,5,2,5,3,2,0,1,5,0,5,4,0,4,2,1,3,5]);g.computeVertexNormals();return g;
}
const cylinderBase = new THREE.Matrix4().makeRotationZ(-Math.PI / 2);
for (const item of visuals) {
  let geometry;
  if (item.shape === 'Ball') geometry = new THREE.SphereGeometry(1, 24, 16);
  else if (item.shape === 'Cylinder') geometry = new THREE.CylinderGeometry(item.size[1] / 2, item.size[2] / 2, item.size[0], 48, 1, false);
  else if (item.shape === 'Wedge') geometry = wedgeGeometry(item.size);
  else geometry = new THREE.BoxGeometry(item.size[0], item.size[1], item.size[2]);
  const mesh = new THREE.Mesh(geometry, material(item));
  if (item.shape === 'Ball') mesh.scale.set(item.size[0] / 2, item.size[1] / 2, item.size[2] / 2);
  mesh.position.set(...item.position);
  const orient = matrix(item.orientation);
  if (item.shape === 'Cylinder') orient.multiply(cylinderBase);
  mesh.quaternion.setFromRotationMatrix(orient);
  mesh.castShadow = item.castShadow && item.transparency < 0.4;
  mesh.receiveShadow = item.transparency < 0.4;
  scene.add(mesh);
}

function padTexture(kind, accent) {
  const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');const base=kind==='crumble'?'#ff637e':kind==='moving'?'#8fd5e8':'#d9c39a';
  ctx.strokeStyle=base;ctx.lineWidth=5;ctx.beginPath();ctx.roundRect(9,9,238,238,16);ctx.stroke();ctx.fillStyle=base;
  for(const x of [20,221])for(const y of [20,221])ctx.fillRect(x,y,15,15);
  if(kind==='crumble'){ctx.save();ctx.translate(128,128);ctx.rotate(Math.PI/5);for(let j=-1;j<=1;j++)ctx.fillRect(j*48-5,-50,10,100);ctx.restore();}
  else if(kind==='moving'){ctx.save();ctx.translate(128,128);ctx.rotate(Math.PI/4);ctx.fillRect(-35,-5,70,10);ctx.rotate(Math.PI/2);ctx.fillRect(-35,-5,70,10);ctx.restore();}
  else {ctx.fillRect(121,84,13,92);ctx.fillRect(102,98,52,13);}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function flatOverlay(texture,position,size,rotation=0) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(size[0],size[1]),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));mesh.rotation.x=-Math.PI/2;mesh.rotation.z=rotation;mesh.position.set(...position);scene.add(mesh);return mesh;
}
for(const pad of data.pads){const p=pad.position;flatOverlay(padTexture(pad.kind,pad.accent),[p[0],p[1]+0.105,p[2]],[pad.size-0.24,pad.size-0.24]);}
for(const trial of data.trials){for(const pad of trial.pads){const p=pad.position;flatOverlay(padTexture(pad.kind,trial.accent),[p[0],p[1]+0.105,p[2]],[pad.size-0.24,pad.size-0.24]);}}
function checkpointTexture(accent){const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.strokeStyle=accent;ctx.lineWidth=6;ctx.beginPath();ctx.arc(128,128,110,0,Math.PI*2);ctx.stroke();ctx.fillStyle=accent;ctx.save();ctx.translate(128,128);ctx.rotate(Math.PI/4);ctx.fillRect(-23,-23,46,46);ctx.restore();const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
for(const island of data.islands){flatOverlay(checkpointTexture(island.accent),[island.position[0],island.position[1]+0.42,island.position[2]],[3.2,3.2]);}
function kioskTexture(){const c=document.createElement('canvas');c.width=256;c.height=80;const ctx=c.getContext('2d');ctx.fillStyle='#14253f';ctx.fillRect(0,0,256,80);ctx.strokeStyle='#d9c39a';ctx.lineWidth=4;ctx.strokeRect(2,2,252,76);for(const [i,color] of ['#75e8cb','#8fd5e8','#f1c775'].entries()){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(34+i*74,18,32,44,8);ctx.fill();}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
const hub=data.islands[0];const kioskScreen=new THREE.Mesh(new THREE.PlaneGeometry(4.7,1.0),new THREE.MeshBasicMaterial({map:kioskTexture(),transparent:false,toneMapped:false}));kioskScreen.position.set(hub.position[0]+11,hub.position[1]+1.25,hub.position[2]+5.69);scene.add(kioskScreen);
function welcomeTexture(){const c=document.createElement('canvas');c.width=320;c.height=150;const ctx=c.getContext('2d');ctx.fillStyle='#172b3d';ctx.fillRect(0,0,320,150);ctx.strokeStyle='#75e8cb';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(2,2,316,146,12);ctx.stroke();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f4f9ff';ctx.font='bold 32px Arial, DejaVu Sans, sans-serif';ctx.fillText('НЕБОПРЫГ',160,52);ctx.fillStyle='#75e8cb';ctx.font='bold 18px Arial, DejaVu Sans, sans-serif';ctx.fillText('САДЫ ВЕТРА • 8+',160,99);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
const welcomeScreen=new THREE.Mesh(new THREE.PlaneGeometry(9.8,4.6),new THREE.MeshBasicMaterial({map:welcomeTexture(),transparent:false,toneMapped:false}));welcomeScreen.position.set(hub.position[0]-7,hub.position[1]+4.5,hub.position[2]+13.36);scene.add(welcomeScreen);

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,245,190,0.95)'); g.addColorStop(0.18, 'rgba(255,222,125,0.7)'); g.addColorStop(0.5, 'rgba(255,205,95,0.22)'); g.addColorStop(1, 'rgba(255,205,95,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const glow = glowTexture();
for (const star of data.stars) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
  sprite.position.set(...star.position); sprite.scale.set(3.6, 3.6, 1); scene.add(sprite);
}
for(const trial of data.trials){for(const rune of trial.runes){const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,transparent:true,opacity:0.4,blending:THREE.AdditiveBlending,depthWrite:false}));sprite.position.set(...rune.position);sprite.scale.set(4.5,4.5,1);scene.add(sprite);}}

function labelSprite(title, color, width = 18) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 160; const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(16,28,52,0.83)'; ctx.strokeStyle = color; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(8, 8, 752, 144, 30); ctx.fill(); ctx.stroke();
  ctx.font = 'bold 54px Arial, DejaVu Sans, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f4f9ff'; ctx.fillText(title, 384, 82);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })); sprite.scale.set(width, width * 160 / 768, 1); return sprite;
}
for (const island of data.islands) {
  if (view === 'overview' && (island.id === 0 || island.id === 5)) {
    const label = labelSprite(island.id === 0 ? 'СТАРТ • 0/5' : 'ФИНИШ • 3 ПЕЧАТИ', island.accent, island.id === 0 ? 14 : 19);
    label.position.set(island.position[0], island.position[1] + (island.id === 5 ? 17 : 8), island.position[2]); scene.add(label);
  }
}

function avatar() {
  const group = new THREE.Group(); const p = data.spawn.position;
  const skin = new THREE.MeshStandardMaterial({ color: '#ffd49a', roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: '#65ffd3', roughness: 0.7 });
  const pants = new THREE.MeshStandardMaterial({ color: '#344d73', roughness: 0.8 });
  const box = (size, pos, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat); m.position.set(...pos); m.castShadow = true; group.add(m); return m; };
  box([1.8, 1.8, 1.2], [0, 3.9, 0], skin); box([2.1, 2.1, 1.1], [0, 1.8, 0], shirt);
  box([0.75, 1.8, 0.85], [-0.65, 0, 0], pants); box([0.75, 1.8, 0.85], [0.65, 0, 0], pants);
  box([0.7, 1.8, 0.8], [-1.45, 1.8, 0], skin); box([0.7, 1.8, 0.8], [1.45, 1.8, 0], skin);
  box([0.22, 0.18, 0.06], [-0.38, 4.05, 0.62], pants); box([0.22, 0.18, 0.06], [0.38, 4.05, 0.62], pants);
  box([0.65, 0.12, 0.06], [0, 3.65, 0.62], pants);
  group.position.set(p[0], p[1] + 0.9, p[2]); scene.add(group);
}
avatar();

const skyStars = new THREE.BufferGeometry(); const skyPositions = [];
for (let i = 0; i < 260; i++) {
  const x = Math.sin(i * 127.1) * 380; const y = 65 + ((i * 73) % 160); const z = -160 - ((i * 47) % 260);
  skyPositions.push(x, y, z);
}
skyStars.setAttribute('position', new THREE.Float32BufferAttribute(skyPositions, 3));
scene.add(new THREE.Points(skyStars, new THREE.PointsMaterial({ color: '#cce6ff', size: 0.65, transparent: true, opacity: 0.7, depthWrite: false })));

renderer.render(scene, camera);
window.__skyhopRendered = true;
