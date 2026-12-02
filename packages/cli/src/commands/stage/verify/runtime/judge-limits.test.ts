import type { RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { judging } from './judge.fixtures.ts';
import { judgeReports, optedIn, payloadsOf, pullRequest, verify } from './runtime.fixtures.ts';

const claims = '## Claims\n\n- Greets.\n- Waves.\n';
const feature = (status: string) =>
  `---\nid: greet\nstatus: ${status}\n---\n\n# Greet\n\n${claims}`;
const cases = [
  '- claim: Greets.\n  run: cat greeting.txt\n  judge: A friendly greeting.\n',
  '- claim: Waves.\n  run: cat wave.txt\n  judge: A wave.\n',
].join('');
const files = (status: string) => ({
  'greeting.txt': 'hello there\n',
  'wave.txt': 'o/\n',
  '.tolva/features/greet.md': feature(status),
  '.tolva/features/greet.cases.yml': cases,
});
const passing = { verdict: 'pass', reason: 'fine', evidence: null };
const capReason = (cap: number) =>
  `not judged: the run already made its ${cap} judge-case calls (judgeCalls)`;

describe('stage:verify judge-case limits', () => {
  it.each([
    { name: 'the owner', owner: `${optedIn}  judgeCalls: 1\n`, config: {}, cap: 1 },
    {
      name: 'the base branch',
      owner: `${optedIn}  judgeCalls: 5\n`,
      config: { '.tolva/config.yml': 'verify:\n  runtime:\n    judgeCalls: 0\n' },
      cap: 0,
    },
  ])('marks cases beyond the cap of $name as not judged', async ({ owner, config, cap }) => {
    const { root, head } = await pullRequest({ ...files('invariant'), ...config }, { 'x.txt': '' });
    const { picker, prompts } = judging(passing);
    const { code, events } = await verify(root, head, owner, 'feature', picker);
    expect(code).toBe(0);
    expect(prompts).toHaveLength(cap);
    const results = payloadsOf(events, 'claim/result') as { reason?: string }[];
    expect(results.at(-1)?.reason).toBe(capReason(cap));
  });

  it('reuses the judgment of output byte-identical on base and head', async () => {
    const { root, head } = await pullRequest(files('goal'), { 'x.txt': '' });
    const { picker, prompts } = judging(passing);
    const { events } = await verify(root, head, optedIn, 'feature', picker);
    expect(prompts).toHaveLength(2);
    const results = payloadsOf(events, 'claim/result') as { result: string }[];
    expect(results.map((each) => each.result)).toEqual(['pass', 'pass', 'pass', 'pass']);
    expect(judgeReports(events)).toHaveLength(2);
  });

  it('reuses judgments an earlier run recorded in the run log', async () => {
    const { root, head } = await pullRequest(files('invariant'), { 'x.txt': '' });
    const log: RunEvent[] = [];
    const first = judging(passing);
    await verify(root, head, optedIn, 'feature', first.picker, log);
    const second = judging(passing);
    const { code, out } = await verify(root, head, optedIn, 'feature', second.picker, log);
    expect([first.prompts.length, second.prompts.length, code]).toEqual([2, 0, 0]);
    expect(out).toContain('| pass (judged by claude) |');
  });
});
