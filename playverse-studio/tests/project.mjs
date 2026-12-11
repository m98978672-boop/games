import assert from 'node:assert/strict';
import {
  MAX_OBJECTS,
  createDefaultProject,
  parseProjectJson,
  safeProjectTitle,
  serializeProject,
  validateProject,
} from '../project.js';

const initial = createDefaultProject('2026-12-10T00:00:00.000Z');
const valid = validateProject(initial);
assert.equal(valid.ok, true, valid.errors?.join('\n'));
assert.equal(valid.project.objects.length, 3);
assert.equal(valid.project.scripts.length, 1);

const serialized = serializeProject(initial);
const parsed = parseProjectJson(serialized);
assert.equal(parsed.ok, true, parsed.errors?.join('\n'));
assert.equal(parsed.project.metadata.name, 'Новый мир');
assert.equal(parsed.project.objects[1].name, 'Куб');
assert.equal(parsed.project.scripts[0].source, initial.scripts[0].source);
assert.equal(parseProjectJson('{bad json').ok, false);
assert.equal(parseProjectJson('x'.repeat(1_000_001)).ok, false);

const malicious = structuredClone(initial);
malicious.scripts[0].source = 'log("hello")\nfetch("https://attacker.invalid")';
assert.equal(validateProject(malicious).ok, false, 'project import must reject active unsafe script text');

const unknownTarget = structuredClone(initial);
unknownTarget.scripts[0].source = 'spin("missing object", 0, 10, 0)';
assert.equal(validateProject(unknownTarget).ok, false, 'commands must target a real object');

const duplicateName = structuredClone(initial);
duplicateName.objects[2].name = duplicateName.objects[1].name;
assert.equal(validateProject(duplicateName).ok, false, 'script names must resolve unambiguously');

const duplicateId = structuredClone(initial);
duplicateId.objects[2].id = duplicateId.objects[1].id;
assert.equal(validateProject(duplicateId).ok, false);

const duplicatePlayer = structuredClone(initial);
duplicatePlayer.objects[1].role = 'player';
assert.equal(validateProject(duplicatePlayer).ok, false);

const unattachedScript = structuredClone(initial);
unattachedScript.scripts[0].objectId = 'missing-object';
assert.equal(validateProject(unattachedScript).ok, false);

const botProject = structuredClone(initial);
botProject.objects.push({
  id: 'bot-1', name: 'Охранник', type: 'capsule', role: 'bot', position: [2, 0.9, 0], rotation: [0, 0, 0],
  scale: [0.75, 1.8, 0.75], color: '#80dcab', visible: true,
});
const validBotProject = validateProject(botProject);
assert.equal(validBotProject.ok, true, validBotProject.errors?.join('\\n'));
assert.equal(validBotProject.project.objects[3].bot.rules.length, 2);
const badBotProject = structuredClone(validBotProject.project);
badBotProject.objects[3].bot.rules[0].action = 'eval';
assert.equal(validateProject(badBotProject).ok, false, 'import rejects unapproved bot actions');

const wedgeProject = structuredClone(initial);
wedgeProject.objects.push({
  id: 'wedge-1', name: 'Скос', type: 'wedge', role: 'object', position: [0, 0, 0], rotation: [0, 0, 0],
  scale: [1, 1, 1], color: '#abcdef', visible: true,
});
assert.equal(validateProject(wedgeProject).ok, true, 'wedge part must be supported in project format');

const tooMany = structuredClone(initial);
tooMany.objects = Array.from({ length: MAX_OBJECTS + 1 }, (_, index) => ({
  id: `object-${index}`, name: `Object ${index}`, type: 'box', role: 'object',
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#abcdef', visible: true,
}));
assert.equal(validateProject(tooMany).ok, false);

const normalized = structuredClone(initial);
normalized.objects[1].position = [Infinity, '3', 9_999_999];
normalized.objects[1].scale = [-9, 'bad', 4];
const normalizedResult = validateProject(normalized);
assert.equal(normalizedResult.ok, true);
assert.deepEqual(normalizedResult.project.objects[1].position, [0, 3, 10_000]);
assert.deepEqual(normalizedResult.project.objects[1].scale, [0.01, 1, 4]);

assert.equal(safeProjectTitle('my/world:?*'), 'my-world---');
assert.equal(parseProjectJson(JSON.stringify({ format: 'playverse-studio-project', version: 999 })).ok, false);

console.log('project format: JSON round-trip, schema validation, script rejection, limits, and normalization passed');
