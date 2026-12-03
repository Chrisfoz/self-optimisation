import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlan, requestPlan, PLAN_MAX_TOKENS } from '../../harness/scripts/frontier-sweep.mjs';
const plan = {items:[{task:'Improve navigation',depends_on:[]}], open_questions:['How often do players pause?'], deferred:[], pipeline_notes:[]};
test('preserves curiosity and rejects excess or invalid dependencies', () => {
  assert.deepEqual(parsePlan(JSON.stringify(plan), 1), plan);
  assert.throws(() => parsePlan(JSON.stringify(plan), 0));
  assert.throws(() => parsePlan(JSON.stringify({...plan,items:[{task:'X',depends_on:[1]}]}), 1));
});

test('plans with room for hidden reasoning and retries a no-text answer', async () => {
  const calls = [];
  const fake = async (opts, tuning) => { calls.push({ opts, tuning }); return { text: '{}' }; };
  await requestPlan({ model: 'gemini-4-neon', provider: 'google', system: 's', user: 'u' }, fake);
  assert.equal(calls[0].opts.maxTokens, PLAN_MAX_TOKENS);
  assert.ok(PLAN_MAX_TOKENS >= 16000);
  assert.ok(calls[0].tuning.maxRetries >= 1);
});

test('the chair plans; the pinned implementer works each item unless told otherwise', async () => {
  const { itemWorker } = await import('../../harness/scripts/frontier-sweep.mjs');
  const roles = { implementModel: 'claude-opus-5-5', implementProvider: null };
  assert.deepEqual(itemWorker({ chair: 'gemini-4-neon', chairProvider: 'google', roles, chairImplements: false }), { id: 'claude-opus-5-5', provider: '', env: {} });
  assert.deepEqual(itemWorker({ chair: 'gemini-4-neon', chairProvider: 'google', roles, chairImplements: true }), { id: 'gemini-4-neon', provider: 'google', env: { ACCEPT_SUGGESTER_EDITS: 'true' } });
  assert.equal(itemWorker({ chair: 'gemini-4-neon', roles: {}, chairImplements: false }).id, 'claude-opus-5');
});
