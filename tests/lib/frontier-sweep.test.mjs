import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlan } from '../../harness/scripts/frontier-sweep.mjs';
const plan = {items:[{task:'Improve navigation',depends_on:[]}], open_questions:['How often do players pause?'], deferred:[], pipeline_notes:[]};
test('preserves curiosity and rejects excess or invalid dependencies', () => {
  assert.deepEqual(parsePlan(JSON.stringify(plan), 1), plan);
  assert.throws(() => parsePlan(JSON.stringify(plan), 0));
  assert.throws(() => parsePlan(JSON.stringify({...plan,items:[{task:'X',depends_on:[1]}]}), 1));
});
