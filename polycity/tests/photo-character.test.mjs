import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEngine,createRng} from '../../ratcore/ratcore.js';
import {projectPhotoColors} from '../../ratcore/src/assets/photo-sculpt.js';
import {HEAD_VIEWS,BOLLARD_VIEWS,buildPhotoHead,buildPhotoBollard} from '../photo-character.js';
import {createCity} from '../world.js';

test('передний и задний снимки окрашивают соответствующую сторону головы',()=>{
 const white=0xffffffff,red=0xff0000dd,green=0xff00bb00;
 const image=color=>({width:3,height:3,pixels:Uint32Array.from([white,white,white,white,color,white,white,white,white])});
 const buffers={positions:Float32Array.from([0,.5,-.2,0,.5,.2]),normals:Float32Array.from([0,0,-1,0,0,1]),colors:Uint32Array.from([0,0])};
 const bounds={x:[-.5,.5],y:[0,1],z:[-.5,.5]};
 projectPhotoColors(buffers,[{view:'front',image:image(red)},{view:'back',image:image(green)}],bounds);
 assert.deepEqual(Array.from(buffers.colors),[red,green]);
});

test('модель головы действительно строится из четырёх PNG и применяется в городе',()=>{
 const {tools}=createEngine({modules:['anim'],heightField:{width:43,height:35,cellSize:10,originX:-230,originY:-170}});
 const images=HEAD_VIEWS.map(v=>readFileSync(new URL(`../references/person-head-${v}.png`,import.meta.url)).toString('base64'));
 assert.throws(()=>buildPhotoHead(tools.build,images.slice(0,3)));
 const mesh=buildPhotoHead(tools.build,images),inspection=tools.build.inspect({mesh});
 const bollardImages=BOLLARD_VIEWS.map(v=>readFileSync(new URL(`../references/bollard-${v}.png`,import.meta.url)).toString('base64'));
 const bollard=buildPhotoBollard(tools.build,bollardImages);let placements=0;
 assert.ok(inspection.ok);assert.ok(inspection.data.watertight);assert.equal(inspection.data.defects.tJunctions,0);
 let seen=[];const rng=createRng(7742);
 const city=createCity({...tools,build:{...tools.build,placeEntity(args){if(args.id.endsWith(':head') && args.mesh.id===mesh.id)seen.push({id:args.id,mesh:args.mesh});if(args.mesh.id===bollard.id){placements++;const ground=args.id.startsWith('park-photo:')?1.27:1.25;assert.ok(Math.abs(args.h+args.mesh.bounds.minY-ground)<1e-6);}return tools.build.placeEntity(args);}}},()=>rng.next(),{photoHead:mesh,photoBollard:bollard});
 assert.ok(placements>0);
 assert.deepEqual(seen.map(x=>x.id),['walk-0:head','customer:cafe:browse0:head']);
 assert.ok(seen.every(x=>x.mesh.id===mesh.id));
 const head=city.actors.find(x=>x.id==='walk-0:head');assert.ok(head);
 assert.notEqual(head.pose(0).yawDeg,head.pose(1).yawDeg);
});
