import assert from 'node:assert/strict';
import {buildPrimitiveGeometry,meshDefects,meshTopologySummary,PRIMITIVE_KINDS} from '../src/assets/mesh-builder.js';
import {createEngine,createRng} from '../ratcore.js';
function compare(buffers){const full=meshDefects(buffers),short=meshTopologySummary(buffers);assert.deepEqual(short,{open:full.open,nonManifold:full.nonManifold,degen:full.degen});}
for(const kind of PRIMITIVE_KINDS){const g=buildPrimitiveGeometry({kind,w:1.5,h:1.5,d:1.5,radius:.7,segments:12});compare(g.buffers);}
// Include duplicate welded coordinates, degeneracies, mixed winding,
// non-manifold edges, mirrored/zero UVs and T-junctions.
const rng=createRng('topology-summary-regression');
for(let pass=0;pass<100;pass++){
 const p=[];for(let i=0;i<30;i++)p.push(Math.floor(rng.next()*4),Math.floor(rng.next()*4),Math.floor(rng.next()*4));
 const indices=[];for(let i=0;i<90;i++)indices.push(Math.floor(rng.next()*30));
 const uvs=[];for(let i=0;i<60;i++)uvs.push(Math.floor(rng.next()*3));
 compare({positions:Float32Array.from(p),indices:Uint32Array.from(indices),uvs:Float32Array.from(uvs)});
}
const junction={positions:new Float32Array([0,0,0,2,0,0,0,0,2,1,0,0,1,1,0,1,0,-1]),indices:new Uint32Array([0,1,2,3,4,5])};
compare(junction);assert.ok(meshDefects(junction).tJunctions>0,'full audit must still detect T-junctions');
const engine=createEngine(),built=engine.tools.build.primitive({shape:'box',w:1,h:1,d:1});assert.equal(built.ok,true);const full=engine.meshDefects(built.data);for(const k of ['open','nonManifold','degen'])assert.equal(built.defects[k],full[k]);
console.log('PASS automatic topology subset matches full mesh audit; full audit retains T-junction checks');
