import assert from 'node:assert/strict';
import * as pc from 'playcanvas';

assert.equal(typeof pc.Application, 'function');
assert.equal(typeof pc.Entity, 'function');
assert.equal(typeof pc.StandardMaterial, 'function');
assert.equal(pc.PROJECTION_ORTHOGRAPHIC, 1);
assert.equal(typeof pc.RESOLUTION_AUTO, 'string');

const entity = new pc.Entity('contract-test');
entity.setPosition(new pc.Vec3(1, 2, 3));
entity.setEulerAngles(10, 20, 30);
entity.setLocalScale(new pc.Vec3(2, 3, 4));
assert.deepEqual([entity.getPosition().x, entity.getPosition().y, entity.getPosition().z], [1, 2, 3]);
for (const [actual, expected] of [[entity.getEulerAngles().x, 10], [entity.getEulerAngles().y, 20], [entity.getEulerAngles().z, 30]]) {
  assert.ok(Math.abs(actual - expected) < 0.001, `Euler angle ${actual} should be close to ${expected}`);
}
assert.deepEqual([entity.getLocalScale().x, entity.getLocalScale().y, entity.getLocalScale().z], [2, 3, 4]);

const material = new pc.StandardMaterial();
material.diffuse = new pc.Color(0.2, 0.4, 0.6);
material.update();
assert.equal(material.diffuse.g, 0.4);

console.log('PlayCanvas contract: required classes, transforms, material, and camera constants passed');
