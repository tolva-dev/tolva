import { describe, expect, it, vi } from 'vitest';
import { improveMarker, matchesQuery, type EventQuery, type RunEvent } from '@tolva/core';
import type { Gate } from '@tolva/forge';
import { fakeForge, pullDetails } from '@tolva/runtime/forge/forge.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { branch, repository } from '../revise/revise.fixtures.ts';
import { landCommand } from './index.ts';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const deciding = (note: string, at = hoursAgo(1)): Gate => ({
  name: 'tolva/verify',
  conclusion: 'pending',
  title: `tolva: needs a decision${note}`,
  at,
});
const overBudget = deciding(': transition/over-budget: 491 changed lines exceed the budget of 300');
const marker = improveMarker({
  rule: 'complexity/long-function',
  fingerprints: ['7682aac2c0b83c6c', '51d55a4132259071'],
});
const improve = {
  number: 533,
  author: 'tolva[bot]',
  headRef: 'tolva/improve/complexity-long-function',
  body: `${marker}\nImproves`,
};

async function land(
  pull: NonNullable<Parameters<typeof pullDetails>[0]>,
  checks: Gate[],
  options: { config?: string; cwd?: string; history?: RunEvent[] } = {},
) {
  const forge = fakeForge({
    pullRequest: vi.fn(async () => pullDetails(pull)),
    checks: vi.fn(async () => checks),
  });
  const events: RunEvent[] = [];
  const history = (query: EventQuery) =>
    (options.history ?? []).filter((event) => matchesQuery(event, query));
  const files = options.cwd ? {} : { '/work/.tolva/config.yml': options.config ?? '' };
  const io = fakeIo(files, {
    events: (event) => events.push(event),
    history,
    ...(options.cwd && { cwd: options.cwd }),
  });
  await run(['land', String(pull.number ?? 5)], [landCommand(async () => forge)] as never, io);
  return { out: io.out.join('\n'), forge, events };
}

const commentOf = (forge: ReturnType<typeof fakeForge>) =>
  vi.mocked(forge.upsertComment).mock.calls[0]?.[2] ?? '';

describe('stage:land settles tolva’s own pull requests by policy', () => {
  it('closes an improvement over the diff budget so Improve splits it (#533)', async () => {
    const { out, forge, events } = await land(improve, [overBudget]);
    expect(out).toContain('settled (over the diff budget: 491 changed lines exceed the budget');
    expect(forge.closePullRequest).toHaveBeenCalledWith(533);
    expect(commentOf(forge)).toContain('fewer signals per pull request');
    expect(events.find((event) => event.kind === 'improve/declined')?.payload).toMatchObject({
      rule: 'complexity/long-function',
      fingerprints: ['7682aac2c0b83c6c', '51d55a4132259071'],
      outcome: 'oversized',
      pull: 533,
    });
  });

  it('verifies a decision asked on an older base again before settling it (#490)', async () => {
    const { root, head } = await repository(
      { 'a.txt': 'a\n' },
      { 'a.txt': 'b\n' },
      { 'c.txt': 'c\n' },
      '',
    );
    const pull = { ...improve, number: 490, headSha: head, headRef: branch };
    const { out, forge } = await land(pull, [deciding('', '2026-12-06T00:00:00Z')], { cwd: root });
    expect(out).toContain('updating (the decision was asked on an older base');
    expect(forge.updateBranch).toHaveBeenCalledWith(490, head);
    expect(forge.closePullRequest).not.toHaveBeenCalled();
  });

  it('closes a decision left open past owned.decideAfter, for Learn and the cool-down', async () => {
    const asked = deciding(': review/unavailable: the reviewer was rate limited', hoursAgo(25));
    const { out, forge, events } = await land(improve, [asked]);
    expect(out).toContain('settled (no decision within 24 hours (owned.decideAfter))');
    expect(forge.closePullRequest).toHaveBeenCalledWith(533);
    expect(commentOf(forge)).toContain('cool-down');
    expect(events.find((event) => event.kind === 'improve/declined')?.payload).toMatchObject({
      outcome: 'undecided',
    });
  });

  it('settles a Learn pull request by the same policy', async () => {
    const learn = { number: 546, author: 'tolva[bot]', headRef: 'tolva/learn/improve' };
    const asked = deciding(': review/unavailable: the reviewer was rate limited', hoursAgo(25));
    const { out, forge } = await land(learn, [asked]);
    expect(out).toContain('settled (no decision within 24 hours (owned.decideAfter))');
    expect(forge.closePullRequest).toHaveBeenCalledWith(546);
  });

  it.each([
    ['before owned.decideAfter', '', hoursAgo(2)],
    ['when owned.decideAfter is off', 'owned:\n  decideAfter: null\n', hoursAgo(200)],
  ])('waits for a person %s', async (_name, config, at) => {
    const { out, forge } = await land(improve, [deciding('', at)], { config });
    expect(out).not.toContain('settled');
    expect(forge.closePullRequest).not.toHaveBeenCalled();
  });

  it('closes on the recorded judge’s no only when owned.judge is on', async () => {
    const judged: RunEvent = {
      ...{ id: '1', run: 'r', at: hoursAgo(1), v: 1, repo: 'o/r' },
      ...{ subject: { kind: 'pull', number: 533 }, version: 'h'.repeat(40) },
      kind: 'tradeoff/result',
      payload: { intent: { justified: 'no', reason: 'the refactor adds lines', agent: 'claude' } },
    } as never;
    const off = await land(improve, [deciding('')], { history: [judged] });
    expect(off.forge.closePullRequest).not.toHaveBeenCalled();
    const on = await land(improve, [deciding('')], {
      config: 'owned:\n  judge: true\n',
      history: [judged],
    });
    expect(on.out).toContain('the judge found the trade-off unjustified: the refactor adds lines');
    expect(on.forge.closePullRequest).toHaveBeenCalledWith(533);
  });

  it.each([
    ['a person’s', { author: 'someone', headRef: 'fix/big' }],
    ['a dependency update’s', {}],
  ])('leaves %s decision to a person', async (_name, pull) => {
    const { forge } = await land(pull, [overBudget, deciding('', hoursAgo(200))]);
    expect(forge.closePullRequest).not.toHaveBeenCalled();
    expect(forge.updateBranch).not.toHaveBeenCalled();
  });
});
