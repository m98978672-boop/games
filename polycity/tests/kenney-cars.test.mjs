import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../../ratcore/ratcore.js';
import {kenneyCarRecipe} from '../kenney-cars.js';
import {createFleet,driveCar,canReportTheft,reportCarTheft} from '../vehicles.js';
import {restoreCondition} from '../economy.js';

test('пять моделей Kenney собираются инструментами RatCore и укладываются в габарит',()=>{
 const T=createEngine({}).tools;
 for(const name of ['sedan','taxi','police','sedanSports','suv']){
  const ops=kenneyCarRecipe(name,'#996644');
  assert.ok(ops.length>=6);
  const xyz=ops.flatMap(op=>op.args.positions);
  for(let i=0;i<xyz.length;i+=3){assert.ok(Math.abs(xyz[i])<=.90,`${name} x=${xyz[i]}`);assert.ok(xyz[i+1]>=0 && xyz[i+1]<1.8,`${name} y`);assert.ok(Math.abs(xyz[i+2])<=1.8,`${name} z=${xyz[i+2]}`);}
  const built=T.build.fromRecipe({modelId:name,ops,preserveColors:true,stitch:false});
  assert.ok(built.ok,JSON.stringify(built.error));
  const report=T.build.inspect({mesh:built.data});assert.ok(report.ok,JSON.stringify(report.error));
  assert.ok(report.data.triCount>1000,`${name}: ${report.data.triCount}`);
 }
 assert.throws(()=>kenneyCarRecipe('missing'),RangeError);
});

test('новые классы ведут себя по-разному и старое сохранение даёт им исправный кузов',()=>{
 const fleet=createFleet(),sport=fleet.find(c=>c.id==='sport'),suv=fleet.find(c=>c.id==='suv');
 assert.ok(sport&&suv);assert.equal(restoreCondition(undefined),100);
 for(let i=0;i<20;i++){driveCar(sport,.05,1,0,()=>false);driveCar(suv,.05,1,0,()=>false);}
 assert.ok(sport.speed>suv.speed);assert.notEqual(sport.y,suv.y);
});

test('первый угон новых автомобилей отмечается один раз за сессию',()=>{
 const fleet=createFleet(),sport=fleet.find(c=>c.id==='sport'),suv=fleet.find(c=>c.id==='suv');
 assert.equal(canReportTheft(sport),true);assert.equal(reportCarTheft(sport),true);
 assert.equal(canReportTheft(sport),false);assert.equal(reportCarTheft(sport),false);
 assert.equal(reportCarTheft(suv),true);assert.equal(reportCarTheft(fleet[0]),false);
});
