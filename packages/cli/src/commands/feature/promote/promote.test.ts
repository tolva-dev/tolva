import { parseFeature, type FeatureFile, type RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { claimResult } from '../../../runtime/history/run-log.fixtures.ts';
import { featureText, pushingRepository, runIn } from '../lifecycle.fixtures.ts';
import { featurePromoteCommand } from './index.ts';
import { promotedFeature, promotionStep } from './plan.ts';

type Outcome = 'pass' | 'fail' | 'error';

const text = featureText('order-cancel', 'goal', ['cancels', 'refuses']);
const cancel: FeatureFile = { ...parseFeature('.tolva/features/order-cancel.md', text), text };
const branch = 'tolva/features/promote-order-cancel';

const result = (day: number, claim: string, outcome: Outcome, feature = 'order-cancel') =>
  claimResult({
    at: `2026-11-${String(day).padStart(2, '0')}T00:00:00.000Z`,
    repo: 'o/r',
    commit: `c${day}`,
    feature,
    claim,
    result: outcome,
  });

/** Records on days 1..n, newest first, each with both claims' results. */
const records = (outcomes: [Outcome, Outcome][]): RunEvent[] =>
  outcomes
    .flatMap(([a, b], index) => [result(index + 1, 'cancels', a), result(index + 1, 'refuses', b)])
    .toReversed();

const closed = (merged: boolean, day = 2) => ({
  number: 9,
  headRef: branch,
  body: '',
  merged,
  closedAt: `2026-11-0${day}T12:00:00.000Z`,
});

describe('promotionStep', () => {
  const passing = records([
    ['fail', 'pass'],
    ['pass', 'pass'],
    ['pass', 'pass'],
    ['pass', 'pass'],
  ]);
  const inputs = { events: passing, open: [], closed: [], after: 3 };

  it.each([
    ['every claim passing the last records', inputs, { kind: 'propose' }],
    [
      'an open promotion',
      { ...inputs, open: [{ number: 8, headSha: 'a', headRef: branch, draft: false }] },
      { kind: 'open', pull: 8 },
    ],
    [
      'a claim failing lately',
      {
        ...inputs,
        events: records([
          ['pass', 'pass'],
          ['pass', 'pass'],
          ['fail', 'pass'],
        ]),
      },
      { kind: 'waiting', reason: '1/2 claim(s) passed the last 3 records' },
    ],
    [
      'too few records',
      { ...inputs, events: records([['pass', 'pass']]) },
      { kind: 'waiting', reason: '0/2 claim(s) passed the last 3 records' },
    ],
    [
      'a declined promotion and too few records since',
      { ...inputs, closed: [closed(false)] },
      { kind: 'waiting', reason: '0/2 claim(s) passed the last 3 records since #9 was declined' },
    ],
    [
      'a declined promotion and enough records since',
      { ...inputs, closed: [closed(false, 1)] },
      { kind: 'propose' },
    ],
    ['a merged promotion only', { ...inputs, closed: [closed(true)] }, { kind: 'propose' }],
  ])('is at the right step with %s', (_, given, step) => {
    expect(promotionStep(cancel, given)).toEqual(step);
  });

  it('writes the feature as invariant and says closing keeps it goal', () => {
    const pull = promotedFeature(cancel, 3);
    const [change] = pull.changes;
    expect(parseFeature(change?.path ?? '', change?.content ?? '')).toMatchObject({
      status: 'invariant',
      claims: ['cancels', 'refuses'],
      issues: [],
    });
    expect(pull.title).toBe('feat(features): promote order-cancel to invariant');
    expect(pull.body).toContain('passed on the default branch in the last 3 records');
    expect(pull.body).toContain('Closing it keeps the feature `goal`');
  });
});

describe('feature:promote', () => {
  const files = {
    '.tolva/features/order-cancel.md': text,
    '.tolva/features/order-list.md': featureText('order-list', 'goal', ['lists']),
    '.tolva/features/order-export.md': featureText('order-export', 'invariant', ['exports']),
  };
  const passing = records([
    ['pass', 'pass'],
    ['pass', 'pass'],
  ]);

  function seeded(events: readonly RunEvent[]) {
    const log = openRunLog(':memory:');
    events.forEach((event) => log.append(event));
    return () => ({ ...log, close: () => undefined });
  }

  it('opens a pull request for each goal feature whose claims keep passing', async () => {
    const config = { '.tolva/config.yml': 'features:\n  promoteAfter: 2\n' };
    const { root, git, forge } = await pushingRepository({ ...files, ...config });
    const command = featurePromoteCommand(async () => forge, seeded(passing));
    const { code, out } = await runIn(root, command, ['feature:promote']);
    expect(code).toBe(0);
    expect(out).toContain('order-cancel: opened #3 to promote it to invariant');
    expect(out).toContain('order-list: stays goal: 0/1 claim(s) passed the last 2 records');
    expect(out).not.toContain('order-export');
    git('fetch', '-q', 'origin');
    const promoted = git('show', `origin/${branch}:.tolva/features/order-cancel.md`);
    expect(parseFeature('a.md', promoted).status).toBe('invariant');
    expect(forge.createPullRequest).toHaveBeenCalledTimes(1);
  });

  it('needs three records by default and plans on a dry run', async () => {
    const { root, forge } = await pushingRepository(files);
    const three = records([
      ['pass', 'pass'],
      ['pass', 'pass'],
      ['pass', 'pass'],
    ]);
    const waiting = await runIn(
      root,
      featurePromoteCommand(async () => forge, seeded(passing)),
      ['feature:promote'],
    );
    expect(waiting.out).toContain('order-cancel: stays goal: 0/2 claim(s) passed the last 3');
    const command = featurePromoteCommand(async () => forge, seeded(three));
    const planned = await runIn(root, command, ['feature:promote', '--dry-run']);
    expect(planned.out).toContain('order-cancel: would open a pull request to promote it');
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('says so when there is no goal feature', async () => {
    const { root, forge } = await pushingRepository({
      '.tolva/features/order-export.md': files['.tolva/features/order-export.md'],
    });
    const openPullRequests = vi.mocked(forge.openPullRequests);
    const { out } = await runIn(
      root,
      featurePromoteCommand(async () => forge, seeded([])),
      ['feature:promote'],
    );
    expect(out).toBe('No goal features on main.');
    expect(openPullRequests).not.toHaveBeenCalled();
  });
});
