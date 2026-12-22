import assert from 'node:assert/strict';
import { Survival, RECIPES, chestLoot } from '../src/zone/survival.ts';
import { ITEM_IDS, hotbarLayout } from '../src/zone/items.ts';

const survival = new Survival();
survival.add('wood', 4);
survival.add('stone', 4);
assert.equal(survival.craft('planks'), true);
assert.equal(survival.count('planks'), 2);
assert.equal(survival.craft('campfire'), true);
assert.equal(survival.count('campfire'), 1);
assert.equal(survival.craft('ammo'), false, 'without scrap the ammo recipe must stay locked');
survival.add('scrap', 1);
assert.equal(survival.craft('ammo'), true);
assert.equal(survival.count('ammo'), 12);
assert.equal(survival.cook(), true);
assert.equal(survival.count('cookedFood'), 1);
assert.equal(survival.cook(), false, 'one can of food makes only one meal');
assert.ok(RECIPES.length >= 6, 'the survival recipe list must contain several recipes');

// — перенос классической версии: полный список рецептов, станки, хотбар —
assert.ok(RECIPES.length >= 30, 'all classic recipes must be ported');
assert.ok(RECIPES.every((r) => r.id && r.out && Object.keys(r.in).length > 0), 'every recipe has an id, an output and inputs');
survival.add('planks', 12);
survival.add('wood', 10);
survival.add('stone', 12);
assert.equal(survival.craft('stick'), true, 'sticks are crafted from planks as in the classic version');
assert.equal(survival.count('stick'), 4);
assert.equal(survival.craft('axe'), false, 'the axe requires a workbench nearby');
assert.equal(survival.craft('axe', { table: true, furnace: false }), true, 'the axe is crafted at the workbench');
assert.equal(survival.count('axe'), 1);
survival.add('iron_ore', 1);
survival.add('coal', 1);
assert.equal(survival.craft('iron_ingot', { table: true, furnace: false }), false, 'smelting needs a furnace or a campfire');
assert.equal(survival.craft('iron_ingot', { table: false, furnace: true }), true, 'a burning campfire works as a furnace');
assert.equal(survival.count('iron_ingot'), 1);

// Хотбар классической версии: девять слотов, предметы слева направо в порядке реестра.
const layout = hotbarLayout(survival.snapshot());
assert.equal(layout.length, 9, 'the hotbar has nine slots');
const owned = ITEM_IDS.filter((id) => survival.count(id) > 0);
assert.ok(owned.length > 0 && owned.length <= 9, 'the test backpack fits the hotbar');
assert.deepEqual(layout.slice(0, owned.length), owned, 'hotbar slots mirror the backpack order');
assert.ok(layout[0] !== null, 'the first slot holds the first owned item');

const a = chestLoot(196, 372);
const b = chestLoot(196, 372);
assert.deepEqual(a, b, 'chest loot must be deterministic');
assert.ok(Object.values(a).some((n) => n > 0), 'a chest must contain loot');
console.log(`✓ survival: ${RECIPES.length} recipes (classic port included), stations, hotbar layout, chest loot`);
