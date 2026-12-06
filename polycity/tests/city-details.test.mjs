import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createEngine} from '../../ratcore/ratcore.js';import {readCityGeometry} from '../city-glb-geometry.js';import {createCityNavigation} from '../city-navigation.js';import {BRIDGE_DECK,BUILDING,BUILDING_COLLIDER,bridgeDetails,buildingDetails,secondBuildingDetails,SECOND_COLLIDER,bridgeApproachDetails,approachRamps} from '../city-details.js';
test('new details are sealed RatCore meshes, with valid named footprints',()=>{
 const t=createEngine({}).tools;for(const d of [bridgeDetails(),buildingDetails(),secondBuildingDetails(),...bridgeApproachDetails()]){const r=t.build.fromRecipe({ops:d.ops,preserveColors:true,stitch:false});assert.equal(r.ok,true,JSON.stringify(r.error));assert.ok(r.data.triCount>100);}
 const n=createCityNavigation();assert.throws(()=>n.addPlatform({}));assert.throws(()=>n.addBoxObstacle({...BUILDING,top:BUILDING.bottom}));
});
test('measured bridge deck is above original and walkable; building shell blocks passage',async()=>{
 const g=readCityGeometry(await readFile(new URL('../assets/uploaded-city.glb',import.meta.url))),n=createCityNavigation();for(const c of g.spatialChunks())n.addChunk(c);
 for(let x=BRIDGE_DECK.minX;x<=BRIDGE_DECK.maxX;x+=.5)for(let y=BRIDGE_DECK.minY;y<=BRIDGE_DECK.maxY;y+=.5){const h=n.heights(x,y).filter(z=>z>5).at(-1);assert.ok(Number.isFinite(h)&&h<BRIDGE_DECK.height&&h>6.3,`${x},${y}: ${h}`);}
 n.addPlatform(BRIDGE_DECK);n.addBoxObstacle(BUILDING_COLLIDER);
 for(const y of [89,90,91]){let s={x:-17,y,h:n.heights(-17,y).filter(z=>z>4).at(-1)},seen=false;for(let x=-16.9;x<=28;x+=.1){const next=n.step(s,x,y);assert.ok(next,`blocked at ${x},${y}`);s=next;if(x>0&&x<10&&s.h===BRIDGE_DECK.height)seen=true;}assert.ok(seen);let reverse={x:28,y,h:n.heights(28,y).filter(z=>z>4).at(-1)};for(let x=27.9;x>=-17;x-=.1){const next=n.step(reverse,x,y);assert.ok(next,`reverse blocked at ${x},${y}`);reverse=next;}}
 assert.ok(n.wallAt(-50.5,18,11));assert.ok(n.wallAt(-44,18,11));assert.equal(n.wallAt(-44,18,19),false);
});


test('short approaches cover measured surface and connect to the bridge in both directions',async()=>{
 const g=readCityGeometry(await readFile(new URL('../assets/uploaded-city.glb',import.meta.url))),n=createCityNavigation();for(const c of g.spatialChunks())n.addChunk(c);
 for(const r of approachRamps())for(let x=r.minX;x<=r.maxX+1e-7;x+=.1)for(let y=88.6;y<=91.4+1e-7;y+=.2){
  const cover=r.startHeight+(r.endHeight-r.startHeight)*(x-r.minX)/(r.maxX-r.minX);
  const original=n.heights(x,y).filter(h=>h>4).at(-1);
  assert.ok(Number.isFinite(original)&&original<cover,`surface protrudes: ${x},${y} ${original} >= ${cover}`);
 }
 n.addPlatform(BRIDGE_DECK);for(const r of approachRamps())n.addRamp(r);
 for(const y of [88.8,89,89.5,90,90.5,91,91.2])for(const dir of [-1,1]){
  const from=dir<0?30.8:-21.3,to=dir<0?-21.3:30.8;let s={x:from,y,h:n.heights(from,y).filter(h=>h>4).at(-1)};
  for(let i=1;i<=520;i++){const x=from+dir*i*.1;if(dir<0?x<to:x>to)break;const next=n.step(s,x,y);assert.ok(next,`blocked ${x},${y}, direction ${dir}`);s=next;}
 }
});

test('second replacement has a separate bounded solid collider',()=>{const n=createCityNavigation();const id=n.addBoxObstacle(SECOND_COLLIDER);assert.ok(n.wallAt(-43,1,11));assert.equal(n.wallAt(-43,1,19),false);n.setBoxObstacleEnabled(id,false);assert.equal(n.wallAt(-43,1,11),false);});
