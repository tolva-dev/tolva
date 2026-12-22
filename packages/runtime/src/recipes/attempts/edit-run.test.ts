import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildTask } from '@tolva/agents';
import { defaultIntentRules, type EventDraft, type Recipe } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { editingAgent, editReply } from '../../edits/edits.fixtures.ts';
import { gitIn, writeFiles } from '../../git/git.fixtures.ts';
import { workSpend, type WorkLimit } from '../../limits/work.ts';
import { bindAgent } from '../agent.ts';
import { runRecipe, type Attempt } from '../run.ts';
import type { AttemptStrategy } from '../settings.ts';
import { editAttempts } from './edit-run.ts';
import type { SignalProbe } from './signals.ts';
import { temporaryDirectory } from '../../temporary.fixtures.ts';

const scope = {
  repo: 'o/r',
  subject: { kind: 'issue' as const, number: 3 },
  version: 'h',
  stage: 'build-implement',
  rules: defaultIntentRules,
};
const task = buildTask('implement-plan', {
  goal: 'g',
  instructions: 'i',
  context: { repository: 'o/r', head: 'h' },
});
const step = (id: string) => ({
  id,
  type: 'agent' as const,
  summary: id,
  taskKind: 'implement-plan',
});
const recipeOf = (...ids: string[]): Recipe => ({
  id: 'r',
  summary: 'r',
  workTypes: [],
  steps: ids.map(step),
});
const ctx = {
  config: { repo: undefined, owner: undefined, issues: [] },
  events: { record: () => undefined, query: () => [] },
};

async function work() {
  const root = await temporaryDirectory('tolva-edit-attempts-');
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'code.txt': 'a\n', '.gitignore': 'node_modules/\n' });
  git('add', '.');
  git('commit', '-qm', 'base');
  return { root, base: git('rev-parse', 'HEAD') };
}

async function run(
  ids: string[],
  strategy: AttemptStrategy | undefined,
  limit: WorkLimit = {},
  signals?: SignalProbe,
  checkout?: string,
) {
  const { root, base } = await work();
  const events: EventDraft[] = [];
  const record = (event: EventDraft) => events.push(event);
  const spend = workSpend(ctx as never, { repo: 'o/r', work: 'build-implement' }, limit);
  const attempts = editAttempts({
    path: root,
    base,
    settings: { attempts: strategy ? { 'implement-plan': strategy } : {} },
    scope,
    record,
    work: spend,
    isTest: () => false,
    signals,
    checkout,
  });
  const cwds: string[] = [];
  const linkedForAgent: boolean[] = [];
  const bind = async (_steps: unknown, attempt?: Attempt) => {
    const cwd = await attempts.cwd(attempt);
    cwds.push(cwd);
    linkedForAgent.push(existsSync(join(cwd, 'node_modules')));
    const text = attempt?.index === 1 ? 'b\n' : 'b\nc\nd\n';
    const agent = editingAgent([
      { files: { 'code.txt': text }, reply: editReply('implement-plan') },
    ]);
    const check = async () => ({ ok: true as const, value: [] as string[] });
    return bindAgent({ agent, task, cwd, check, scope });
  };
  const agents = Object.fromEntries(ids.map((id) => [id, bind]));
  const outcome = await runRecipe(recipeOf(...ids), { agents, record, attempt: attempts.attempt });
  return { root, outcome, events, cwds, spend, linkedForAgent };
}

describe('editAttempts', () => {
  it('runs a step without a strategy once, in the work tree', async () => {
    const { root, cwds, events } = await run(['a'], undefined);
    expect(cwds).toEqual([root]);
    expect(events.some((event) => event.kind === 'attempt/result')).toBe(false);
  });

  it('runs best-of-N in separate trees and makes the kept attempt the work', async () => {
    const { root, outcome, cwds, events, spend } = await run(['a'], { strategy: 'bestOf', n: 2 });
    expect(cwds).toHaveLength(2);
    expect(cwds).not.toContain(root);
    expect(outcome.steps[0]).toMatchObject({ status: 'passed', attempt: 1 });
    expect(await readFile(join(root, 'code.txt'), 'utf8')).toBe('b\n');
    expect(events.at(-1)).toMatchObject({ kind: 'attempt/result', payload: { chosen: 1 } });
    expect(spend.spent().calls).toBe(2);
  });

  it('keeps the attempt with fewer new signals over the smaller diff', async () => {
    const short = async (path: string) =>
      (await readFile(join(path, 'code.txt'), 'utf8')) === 'b\n' ? ['short-file'] : [];
    const strategy = { strategy: 'bestOf' as const, n: 2 };
    const { root, outcome, events } = await run(['a'], strategy, {}, short);
    expect(outcome.steps[0]).toMatchObject({ status: 'passed', attempt: 0 });
    expect(await readFile(join(root, 'code.txt'), 'utf8')).toBe('b\nc\nd\n');
    expect(events.at(-1)).toMatchObject({
      payload: { chosen: 0, attempts: [{ newSignals: 0 }, { newSignals: 1 }] },
    });
  });

  it("links the checkout's dependencies only while measuring, never for an agent", async () => {
    const checkout = await installedCheckout();
    const linked: boolean[] = [];
    const probe = async (path: string) => {
      linked.push(existsSync(join(path, 'node_modules/dep/index.js')));
      return [];
    };
    const strategy = { strategy: 'bestOf' as const, n: 2 };
    const { root, cwds, linkedForAgent } = await run(['a', 'b'], strategy, {}, probe, checkout);
    expect(linkedForAgent).toEqual([false, false, false, false]);
    expect(linked).toEqual([true, true, true, true, true, true]);
    expect([root, ...cwds].some((cwd) => existsSync(join(cwd, 'node_modules')))).toBe(false);
    expect(existsSync(join(checkout, 'node_modules/dep/index.js'))).toBe(true);
  });

  it('counts every step against the work budget and stops a step once it is spent', async () => {
    const { outcome } = await run(['a', 'b'], { strategy: 'bestOf', n: 2 }, { calls: 1 });
    expect(outcome.steps.map((each) => each.status)).toEqual(['passed', 'failed']);
    expect(outcome.steps[0]?.attempt).toBe(0);
    expect(outcome.steps[1]?.detail).toBe("the work's budget of 1 calls is spent");
  });
});

async function installedCheckout() {
  const root = await temporaryDirectory('tolva-checkout-');
  gitIn(root)('init', '-q', '-b', 'main');
  await writeFiles(root, { '.gitignore': 'node_modules/\n', 'node_modules/dep/index.js': 'd\n' });
  return root;
}
