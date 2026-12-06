import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EventDraft, Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { editReply, editingAgent } from '../../../runtime/edits/edits.fixtures.ts';
import { gitIn, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import type { Shell } from '../../../runtime/recipes/bench.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';
import { climbing, fixPerformance } from './perf-fix.ts';
import type { Candidate } from './select.ts';

const timings: Record<string, number> = { slow: 100, fast: 80, faster: 60, same: 59 };

/** A bench command whose numbers follow what `code.txt` says, so the fake agent's edits move them. */
const shell: Shell = async (_command, cwd) => {
  const code = (await readFile(join(cwd, 'code.txt'), 'utf8')).trim();
  const value = timings[code] ?? 1000;
  const benchmark = { name: 'engine/metrics', unit: 'ms', value, samples: 5, stddev: 1 };
  const stdout = JSON.stringify({ version: 1, benchmarks: [{ ...benchmark, better: 'lower' }] });
  return { ok: true, stdout, output: stdout };
};

const signal: Signal = {
  rule: 'bench/slow',
  module: 'bench',
  severity: 'medium',
  target: { kind: 'benchmark', id: 'engine/metrics' },
  location: null,
  message: 'is 100 ms, worse than its target of 70 ms',
  value: {},
  fingerprint: 'b1',
  fixable: 'agent',
};
const candidate: Candidate = {
  ...{ rule: 'bench/slow', summary: 'Slow benchmarks', module: 'bench', weight: 'normal' },
  ...{ status: 'ok', value: 1, signals: [signal], fixer: 'agent', brief: 'Make it faster.' },
};

async function perf(edits: string[], bench = 'node bench.ts') {
  const root = await temporaryDirectory('tolva-perf-');
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'code.txt': 'slow\n' });
  git('add', '.');
  git('commit', '-qm', 'base');
  const events: EventDraft[] = [];
  const revise = { test: 'true', ...(bench && { bench }) };
  const ctx = {
    cwd: root,
    config: { repo: { revise }, owner: undefined, issues: [] },
    events: { record: (event: EventDraft) => events.push(event), query: () => [] },
  };
  const steps = edits.map((text) => ({
    files: { 'code.txt': `${text}\n` },
    reply: editReply('fix-signals'),
  }));
  const agent = editingAgent(steps, null);
  const context = { ctx: ctx as never, agent, repository: 'o/r', isTest: () => false, shell };
  const fixed = await fixPerformance(root, candidate, context);
  return { fixed, root, events, agent };
}

describe('fixPerformance', () => {
  it('keeps each round the benchmarks call faster and stops at the first that is not', async () => {
    const { fixed, root, events, agent } = await perf(['fast', 'faster', 'same']);
    expect(agent.prompts).toHaveLength(3);
    expect(fixed).toMatchObject({ ok: true, resolved: ['b1'], files: ['code.txt'] });
    expect(await readFile(join(root, 'code.txt'), 'utf8')).toBe('faster\n');
    const evidence = fixed.evidence;
    expect(evidence?.steps.map((step) => [step.step, step.status])).toEqual([
      ['profile', 'passed'],
      ['climb', 'passed'],
      ['differential', 'passed'],
      ['bench', 'passed'],
    ]);
    expect(evidence?.attempts[0]).toMatchObject({ strategy: 'climb', chosen: 1 });
    expect(evidence?.bench).toEqual([
      expect.objectContaining({ name: 'engine/metrics', worse: -40, outcome: 'improved' }),
    ]);
    expect(events.filter((event) => event.kind === 'attempt/result')).toHaveLength(1);
  });

  it('attaches the numbers to beat, the last kept round’s after the first', async () => {
    const { agent } = await perf(['fast', 'faster', 'same']);
    const attached = agent.prompts.map(
      (prompt) => prompt.prompt.match(/engine\/metrics: (\d+) ms/)?.[1],
    );
    expect(attached).toEqual(['100', '80', '60']);
  });

  it('opens nothing when the first round is not faster', async () => {
    const { fixed, root } = await perf(['same-ish']);
    expect(fixed).toMatchObject({ ok: false, outcome: 'unfixed' });
    expect(await readFile(join(root, 'code.txt'), 'utf8')).toBe('slow\n');
  });

  it('fails at the profile step without a bench command, before any agent call', async () => {
    const { fixed, agent } = await perf(['fast'], '');
    expect(agent.prompts).toHaveLength(0);
    expect(fixed).toMatchObject({ ok: false, detail: expect.stringContaining('revise.bench') });
  });
});

describe('climbing', () => {
  const settings = { workType: 'perf-improve', agents: {}, budget: {} };

  it.each([
    ['nothing configured', {}, 3],
    ['a configured climb', { 'fix-signals': { strategy: 'climb' as const, rounds: 5 } }, 5],
    ['another strategy', { 'fix-signals': { strategy: 'bestOf' as const, n: 2 } }, 3],
  ])('climbs with %s', (_name, attempts, rounds) => {
    expect(climbing({ ...settings, attempts }).attempts['fix-signals']).toEqual({
      strategy: 'climb',
      rounds,
    });
  });
});
