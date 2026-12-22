import assert from 'node:assert/strict';
import { INITIAL_STORY, STORY_STEPS, Story } from '../src/zone/story.ts';
import { parseSurvivalSave } from '../src/zone/survivalSave.ts';

const story = new Story();
assert.deepEqual(story.snapshot(), INITIAL_STORY);
assert.equal(story.current.id, 'briefing');
assert.equal(story.visit('northfields'), false, 'a location cannot skip the first NPC conversation');
assert.equal(story.talk('sosna'), false, 'the wrong NPC cannot advance the mission');
assert.equal(story.talk('dubrava'), true);
assert.equal(story.current.id, 'fields');
assert.equal(story.visit('northfields'), true);
assert.equal(story.current.id, 'ranger');
assert.equal(story.talk('sosna'), true);
assert.equal(story.current.id, 'artifact');
assert.equal(story.collectArtifact(), true);
assert.equal(story.current.id, 'reactor');
assert.equal(story.visit('unit4'), true);
assert.equal(story.current.id, 'return');
assert.equal(story.talk('dubrava'), true);
assert.equal(story.completed, true);
assert.equal(story.current, null);
assert.equal(story.talk('dubrava'), false, 'a finished mission cannot be replayed accidentally');

const restored = new Story();
restored.restore({ step: 4, completed: false });
assert.equal(restored.current.id, 'reactor');
restored.restore({ step: 99, completed: false });
assert.equal(restored.completed, true, 'invalid save positions are clamped');

const parsed = parseSurvivalSave(JSON.stringify({
  inventory: { wood: 1, artifact: 1 },
  openedChests: [],
  blocks: [],
  story: { step: 2, completed: false },
}));
assert.deepEqual(parsed.story, { step: 2, completed: false });
assert.equal(parsed.inventory.artifact, 1);
assert.equal(parseSurvivalSave(JSON.stringify({ inventory: {}, openedChests: [], blocks: [], story: { step: 'bad' } })).story, undefined);
assert.ok(STORY_STEPS.length >= 6, 'the campaign includes both NPC conversations and the return');
console.log('✓ story: NPC briefings, sequential objectives, artifact stage, completion and save restoration');
