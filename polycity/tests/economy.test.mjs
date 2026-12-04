import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEconomy,takeItem,checkout,price,basketCost,replenish,payDelivery,returnBasket} from '../economy.js';
test('корзина резервирует товар, списание и владение только после оплаты',()=>{
 const e=createEconomy();assert.equal(takeItem(e,'cafe','bun'),'taken');assert.equal(e.cash,85);assert.equal(e.owned.bun,0);assert.equal(e.stock.bun,6);
 assert.equal(takeItem(e,'books','book'),'other');assert.equal(basketCost(e),22);assert.equal(checkout(e,'books'),false);
 assert.equal(checkout(e,'cafe'),true);assert.equal(e.cash,63);assert.equal(e.owned.bun,1);assert.equal(e.stock.bun,5);
 assert.ok(price(e,'bun')>22);replenish(e);assert.equal(price(e,'bun'),22);
});
test('неоплаченная корзина не меняет остатки; оплата за доставку разовая',()=>{
 const e=createEconomy({cash:0});takeItem(e,'cafe','meal');assert.equal(checkout(e,'cafe'),false);
 returnBasket(e);assert.equal(e.stock.meal,6);assert.equal(e.owned.meal,0);
 assert.equal(payDelivery(e),true);assert.equal(payDelivery(e),false);assert.equal(e.cash,120);
 assert.equal(createEconomy(JSON.parse(JSON.stringify(e))).cash,120);
});

test('цена ремонта растёт с повреждением и состояние старых сохранений безопасно',async()=>{
 const {repairPrice,restoreCondition}=await import('../economy.js');
 assert.equal(repairPrice(100),0);assert.equal(repairPrice(50),10);
 assert.equal(repairPrice(0),20);assert.equal(repairPrice(0,true),30);
 assert.equal(restoreCondition(undefined),100);assert.equal(restoreCondition(-1),100);
 assert.equal(restoreCondition(25),25);
});
