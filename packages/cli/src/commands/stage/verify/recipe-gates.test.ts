import { describe, expect, it } from 'vitest';
import type { RecipeResult, RunEvent } from '@tolva/core';
import { optedIn, payloadsOf, pullRequest, verify } from './runtime/runtime.fixtures.ts';

const config = {
  '.tolva/config.yml': 'revise:\n  test: test -f bug.test && grep -q fixed code.txt\n',
};
const fixed = { 'code.txt': 'fixed\n', 'bug.test': 'red\n' };
const headRef = 'tolva/build/issue-21';

const opened: RecipeResult = {
  stage: 'build-implement',
  recipe: 'bugfix',
  workType: 'bug-fix',
  calls: 'issue/21',
  steps: [
    {
      step: 'reproduce',
      status: 'passed',
      agent: 'claude',
      evidence: [{ kind: 'failing-test', detail: 'the tests', paths: ['bug.test'] }],
    },
    { step: 'fix', status: 'passed', agent: 'claude', evidence: [] },
    { step: 'red-green', status: 'passed', evidence: [] },
  ],
  attempts: [],
};

function logAt(commit: string): RunEvent[] {
  const stamp = { id: 'e1', run: 'r1', at: '2026-01-01T00:00:00Z', v: 1 };
  const subject = { kind: 'pull' as const, number: 5 };
  return [
    { ...stamp, repo: 'o/r', subject, version: commit, kind: 'recipe/result', payload: opened },
  ];
}

async function verifyLater(change: Record<string, string>, owner = optedIn) {
  const repo = await pullRequest({ ...config, 'code.txt': 'broken\n' }, change);
  const log = logAt(repo.git('rev-parse', 'main'));
  const run = await verify(repo.root, repo.head, owner, headRef, undefined, log);
  return {
    ...run,
    head: repo.head,
    results: payloadsOf(run.events, 'recipe/result') as RecipeResult[],
  };
}

describe('stage:verify on a head pushed after tolva opened the pull request', () => {
  it('runs the recipe gates again on the head and records the result there', async () => {
    const { out, events, head, results } = await verifyLater(fixed);
    expect(results).toEqual([
      expect.objectContaining({ stage: 'verify', recipe: 'bugfix', calls: 'issue/21' }),
    ]);
    expect(results[0]?.steps.map((step) => [step.step, step.status])).toEqual([
      ['reproduce', 'passed'],
      ['fix', 'passed'],
      ['red-green', 'passed'],
    ]);
    expect(events.find((event) => event.kind === 'recipe/result')?.version).toBe(head);
    expect(out).toContain('Gates run again by `stage:verify`');
    expect(out).not.toContain('**Stale**');
  });

  it('records a gate that fails on the head', async () => {
    const { results } = await verifyLater({ 'bug.test': 'red\n' });
    expect(results[0]?.steps.at(-1)).toMatchObject({
      step: 'red-green',
      status: 'failed',
      detail: 'the tests fail on the head',
    });
  });

  it('keeps the evidence stale and says why without the local opt-in', async () => {
    const { out, results } = await verifyLater(fixed, '');
    expect(results).toEqual([]);
    expect(out).toContain('**Stale**');
    expect(out).toContain('The gates were not run again: running pull request code');
  });
});
