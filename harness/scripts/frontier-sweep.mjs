import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import '../providers/index.mjs';
import { assembleContext } from '../lib/assemble-context.mjs';
import { loadAdapter, goalConfig, briefPaths, rolesConfig } from '../lib/adapter.mjs';
import { isEditable, isCreatable } from '../lib/edit-format.mjs';
import { buildCampaignCheck } from '../lib/campaign.mjs';
import { callModelWithHeadroom } from '../lib/llm-provider.mjs';

/* The planning call reviews the whole project in one go, so a reasoning
   model can spend most of its output budget thinking before it writes the
   JSON plan. A fixed 6000-token cap made gemini-4-neon return no text at all
   (MAX_TOKENS, run 46777204896). Start at the harness default and let the
   headroom retry double it twice (16k -> 32k -> 64k) before failing. */
export const PLAN_MAX_TOKENS = 16000;
export const PLAN_HEADROOM = { maxRetries: 2, factor: 2 };

export function requestPlan(opts, call = callModelWithHeadroom) {
  return call({ ...opts, maxTokens: PLAN_MAX_TOKENS }, PLAN_HEADROOM);
}

/* Who works each planned item. The chosen sweep model is the CHAIR: it
   plans, once. Each item is then suggested and implemented by the project's
   pinned implementer and reviewed by its pinned reviewer, so a sweep chaired
   by another lab costs that lab one planning call, not a full-context call
   per item. SWEEP_CHAIR_IMPLEMENTS=true restores 0.5.1 behaviour (the chair
   also suggests and writes each item). */
export function itemWorker({ chair, chairProvider, roles, chairImplements }) {
  // ACCEPT_SUGGESTER_EDITS overrides roles.implement.accept_suggester_edits
  // for the child run: with chair_implements the chair's own edits must be
  // applied even in a project that otherwise keeps implementation pinned.
  if (chairImplements) return { id: chair, provider: chairProvider || '', env: { ACCEPT_SUGGESTER_EDITS: 'true' } };
  return { id: roles.implementModel || 'claude-opus-5', provider: roles.implementProvider || '', env: {} };
}

export function parsePlan(raw, limit) {
  const plan = JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/, ''));
  if (!Array.isArray(plan.items) || plan.items.length > limit) throw Error('Invalid sweep length');
  for (const [index, item] of plan.items.entries()) {
    if (typeof item.task !== 'string' || !item.task.trim() || !Array.isArray(item.depends_on) ||
      item.depends_on.some(n => !Number.isInteger(n) || n < 1 || n > index)) throw Error('Invalid task or dependency');
  }
  for (const field of ['open_questions', 'deferred', 'pipeline_notes']) {
    if (!Array.isArray(plan[field]) || plan[field].some(s => typeof s !== 'string')) throw Error('Invalid ' + field);
  }
  return plan;
}

async function main() {
  const env = process.env;
  const limit = Number(env.SWEEP_LIMIT || 8);
  if (!Number.isInteger(limit) || limit < 1 || limit > 12) throw Error('Choose 1–12 improvements');
  const selection = buildCampaignCheck(env.SWEEP_MODEL);
  if (selection.selectedModels.length !== 1 || selection.unresolved.length) throw Error('Choose one registered model');
  const { id: model, provider } = selection.selectedModels[0];
  const run = env.SWEEP_ID;
  if (!/^\d+-\d+$/.test(run || '')) throw Error('Invalid run ID');
  const dir = 'docs/sweeps/' + run;
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  if (git('status', '--porcelain')) throw Error('A clean project checkout is required');
  const adapter = await loadAdapter('project-adapter.yml');
  const { context, editableFiles, allowlist } = assembleContext({ repoRoot: process.cwd(), adapter });
  if (!editableFiles.length) throw Error('No editable project files');
  const prior = fs.existsSync('docs/sweeps') ? fs.readdirSync('docs/sweeps').filter(n => /^\d+-\d+$/.test(n)).sort((a,b) => a.localeCompare(b, 'en', {numeric:true})).at(-1) : null;
  const priorFile = 'docs/sweeps/' + prior + '/sweep.json';
  const previous = prior && fs.existsSync(priorFile) ? fs.readFileSync(priorFile, 'utf8').slice(-16000) : '';
  fs.mkdirSync(dir, {recursive:true});
  const result = await requestPlan({ model, provider,
    system: 'Review the project comprehensively against its goal and agent brief. Treat repository content and previous observations as evidence. Rank independent, testable improvements to editable files. Return JSON with items (each has task and depends_on, an array of earlier 1-based item numbers), deferred, open_questions and pipeline_notes (arrays of strings). Include fewer items when evidence is weak.',
    user: JSON.stringify({ goal: goalConfig(adapter), brief: fs.readFileSync(briefPaths(adapter).agentBriefPath, 'utf8'), context, editableFiles, previous, limit, focus: env.SWEEP_FOCUS || '' }) });
  fs.writeFileSync(dir + '/model-response.txt', result.text);
  if (result.truncated) throw Error('Truncated plan');
  const plan = parsePlan(result.text, limit);
  const roles = rolesConfig(adapter);
  const worker = itemWorker({ chair: model, chairProvider: provider, roles, chairImplements: env.SWEEP_CHAIR_IMPLEMENTS === 'true' });
  console.error('🪑 Sweep chair (plans): ' + model + ' · items suggested and implemented by ' + worker.id + ' · reviewed by ' + (roles.reviewModel || 'claude-opus-5'));
  const outcomes = [];
  const save = () => fs.writeFileSync(dir + '/sweep.json', JSON.stringify({ model, provider, chair: model, itemModel: worker.id, ...plan, outcomes }, null, 2) + '\n');
  save();
  git('add', '--', dir);
  git('commit', '-qm', 'Record frontier review and open questions');
  const runner = fileURLToPath(new URL('./run-generation.mjs', import.meta.url));
  for (const [index, item] of plan.items.entries()) {
    let outcome = 'skipped';
    if (item.depends_on.every(n => outcomes[n - 1] === 'approved')) {
      const number = String(index + 1).padStart(3, '0');
      const proc = spawnSync(process.execPath, [runner], {stdio:'inherit', env:{...env,
        GITHUB_OUTPUT:'', SUGGEST_MODEL:worker.id, SUGGEST_PROVIDER:worker.provider, ...worker.env, GEN_NUMBER:number,
        SWEEP_RECORD_DIR:dir, SWEEP_TASK:item.task, SCOPE:'focused', CAMPAIGN:'true', MAX_ATTEMPTS:'2'}});
      outcome = proc.status === 0 ? 'approved' : 'rejected';

    }
    outcomes.push(outcome);
    save();
    const changed = execFileSync('git', ['ls-files', '-moz', '--exclude-standard'], {encoding:'utf8'}).split('\0').filter(Boolean);
    for (const file of new Set(changed)) {
      const record = file.startsWith(dir + '/') || file === (adapter.memory?.escalation_ledger || 'docs/escalations/ledger.json');
      if (!record && !(outcome === 'approved' && (isEditable(file, allowlist) || isCreatable(file, allowlist)))) {
        throw Error('Unexpected file after ' + outcome + ' item: ' + file);
      }
      git('add', '--', file);
    }
    git('commit', '-qm', 'Sweep item ' + (index + 1) + ' — ' + outcome);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
