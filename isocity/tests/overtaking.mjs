import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { passingCandidate, canReturn } from '../src/overtaking.js';
import { HighwayTraffic, Traffic } from '../src/traffic.js';
import { buildCountryside } from '../src/countryside.js';
import { buildCity, CITY_SIZE, ROAD } from '../src/city.js';
import { CITY_EXIT_LENGTH, exitDirection } from '../src/world.js';
const rng={next:()=>.31}, scene=new THREE.Scene(), city=buildCountryside(scene,rng,0);
const z=city.network.gateZ, x=city.network.junctions[0].x+12;
const self={pos:{x,z:z+1.7},direction:1,speed:12,maxSpeed:15,v:{length:4,category:'car'},heading:0};
const lead={pos:{x:x+12,z:z+1.7},direction:1,speed:5,v:{length:4,category:'car'},heading:0};
assert.equal(passingCandidate(self,[lead],city.network.junctions,z,city.size/2-12),lead);
const oncoming={pos:{x:x+90,z:z-1.7},direction:-1,speed:9,v:{length:4,category:'car'},heading:Math.PI};
assert.equal(passingCandidate(self,[lead,oncoming],city.network.junctions,z,city.size/2-12),null,'встречная машина');
const behind={...oncoming,pos:{x:x-20,z:z-1.7},direction:1,heading:0};
assert.equal(passingCandidate(self,[lead,behind],city.network.junctions,z,city.size/2-12),null,'проверяем и сзади');
assert.equal(passingCandidate(self,[lead],[{x:x+30}],z,city.size/2-12),null,'не обгоняем у съезда');
assert.equal(canReturn(self,[{...lead,pos:{x:x+2,z:z+1.7}}],z),false);
const traffic=new HighwayTraffic(city,new THREE.Group(),rng); traffic.setTarget(0);
const slow=traffic.spawn('car',x+12), fast=traffic.spawn('car',x); assert(slow && fast);
for(const [v,pos,max] of [[slow,x+12,5],[fast,x,15]]) {v.pos.set(pos,0,z+1.7);v.direction=1;v.heading=0;v.v.maxSpeed=max;v.speed=max;}
traffic.target=2;let wentLeft=false,returned=false;
for(let i=0;i<400;i++){traffic.update(.04);if(fast.pos.z<z-.8)wentLeft=true;if(wentLeft&&!fast.pass&&Math.abs(fast.pos.z-(z+1.7))<.01&&fast.pos.x>slow.pos.x+5){returned=true;break;}}
assert(wentLeft&&returned,`бот не закончил обгон: ${fast.pos.x}, ${fast.pos.z}, ${slow.pos.x}, ${fast.pass?.phase}`);
assert.equal(exitDirection(CITY_SIZE/2, -10.5, 2, -10.5, CITY_SIZE, ROAD, CITY_EXIT_LENGTH),0);
assert.equal(exitDirection(CITY_SIZE/2+CITY_EXIT_LENGTH-3, -10.5, 2, -10.5, CITY_SIZE, ROAD, CITY_EXIT_LENGTH),1);
const town=buildCity(new THREE.Scene(),rng);const exitRoads=town.group.children.filter(o=>o.userData.cityExitRoad);assert.equal(exitRoads.length,2);
for (const road of exitRoads) { const size=new THREE.Box3().setFromObject(road).getSize(new THREE.Vector3()); assert.ok(Math.abs(size.x-CITY_EXIT_LENGTH)<.001 && Math.abs(size.z-ROAD)<.001, 'выезд идёт вдоль дороги, а не поперёк'); }

const townTraffic=new Traffic(town,new THREE.Group(),rng); const a=townTraffic.spawn('sedan');
a.from=townTraffic.grid[2][2];a.to=townTraffic.grid[3][2];a.path=townTraffic.lanePoints(a.from,a.to);a.pos.copy(a.path[1]);a.pathIdx=2;
assert(townTraffic.nextEdge(a)); assert.equal(a.pathIdx,0,'поворот начинается с въезда на новую полосу');
// Водители видят управляемую машину: не появляются вплотную и не едут сквозь неё.
const followerTraffic=new Traffic(town,new THREE.Group(),rng), follower=followerTraffic.spawn('sedan');
follower.from=followerTraffic.grid[3][5]; follower.to=followerTraffic.grid[4][5]; follower.to.phase='EW';
follower.axis='EW'; follower.path=followerTraffic.lanePoints(follower.from,follower.to); follower.pathIdx=1; follower.pos.copy(follower.path[0]); follower.speed=10;
const player={pos:{x:follower.pos.x+13,z:follower.pos.z},heading:0,direction:1,speed:0,v:{length:5,category:'truck'}};
followerTraffic.vehicles=[follower];followerTraffic.getPlayer=()=>player;
for(let i=0;i<100;i++)followerTraffic.updateAgent(follower,.02);
assert.ok(follower.pos.x + follower.v.length/2 < player.pos.x - player.v.length/2, 'городской бот должен остановиться за игроком');
const roadTraffic=new HighwayTraffic(city,new THREE.Group(),rng), roadFollower=roadTraffic.spawn('car',x);
roadFollower.pos.set(x,0,z+1.7);roadFollower.direction=1;roadFollower.heading=0;roadFollower.speed=8;roadFollower.v.maxSpeed=8;
const roadPlayer={...player,pos:{x:x+13,z:z+1.7}};roadTraffic.getPlayer=()=>roadPlayer;roadTraffic.target=1;
city.network.junctions.push({x:x+25}); // здесь обгон запрещён
for(let i=0;i<160;i++)roadTraffic.update(.02);
city.network.junctions.pop();
assert.ok(roadFollower.pos.x + roadFollower.v.length/2 < roadPlayer.pos.x - roadPlayer.v.length/2, 'бот трассы должен видеть игрока');
console.log('Обгон, встречная и задняя дистанция, городские полосы и физические выезды проверены');
