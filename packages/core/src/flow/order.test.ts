import { describe, expect, it } from 'vitest';
import { order, type SchedulerPolicies } from './order.ts';
import { tierOf, tierOrder } from './tiers.ts';
import { collect, workItem, type WorkFacts, type WorkKind } from './work-items.ts';

const now = new Date('2026-11-30T12:00:00Z');

function item(kind: WorkKind, number: number, facts: WorkFacts = {}, repo = 'o/a') {
  return workItem({
    repo,
    subject: number === 0 ? { kind: 'repository' } : { kind: 'pull', number },
    kind,
    version: `v${number}`,
    facts,
    source: { trigger: 'sweep' },
  });
}

const labels = (policy: SchedulerPolicies, ...items: ReturnType<typeof item>[]) =>
  order(items, policy, now).map(({ item: each }) => `${each.repo}:${each.kind}#${each.version}`);

describe('workItem', () => {
  it('fingerprints kind, subject, and version, so proposing twice is one item', () => {
    expect(item('merge', 1).id).toBe(item('merge', 1, { blocks: 3 }).id);
    expect(item('merge', 1).id).not.toBe(item('review', 1).id);
    expect(collect([item('merge', 1), item('merge', 1, { blocks: 3 })])).toEqual([
      item('merge', 1),
    ]);
  });
});

describe('tierOf', () => {
  it.each([
    ['merge', {}, 'merge-ready'],
    ['update-base', {}, 'unblocking'],
    ['review', { blocks: 2 }, 'unblocking'],
    ['verify', { waiting: 'person' }, 'people-waiting'],
    ['decision', { deadline: '2026-12-01T06:00:00Z' }, 'decisions-defaulting'],
    ['decision', { deadline: '2026-12-03T06:00:00Z', waiting: 'person' }, 'people-waiting'],
    ['decision', { deadline: '2026-12-03T06:00:00Z' }, 'ledger'],
    ['revise', {}, 'revise'],
    ['review', {}, 'verify-review'],
    ['improve', { score: 4 }, 'improve'],
    ['record', {}, 'ledger'],
  ] as const)('puts %s with %j in %s', (kind, facts, tier) => {
    expect(tierOf(item(kind, 1, facts), {}, now)).toBe(tier);
  });

  it('lets policy move tiers up and narrow the defaulting window', () => {
    expect(tierOrder({ tiers: ['people-waiting', 'merge-ready'] }).slice(0, 3)).toEqual([
      'people-waiting',
      'merge-ready',
      'unblocking',
    ]);
    const decision = item('decision', 1, { deadline: '2026-12-01T06:00:00Z' });
    expect(tierOf(decision, {}, now)).toBe('decisions-defaulting');
    expect(tierOf(decision, { defaultingWindowHours: 6 }, now)).toBe('ledger');
  });
});

describe('order', () => {
  it.each([
    [
      'by tier first',
      [item('review', 1), item('merge', 2), item('revise', 3)],
      ['merge#v2', 'revise#v3', 'review#v1'],
    ],
    [
      'by score within a tier, higher first',
      [item('update-base', 1, { blocks: 1 }), item('update-base', 2, { blocks: 3 })],
      ['update-base#v2', 'update-base#v1'],
    ],
    [
      'by risk, then score, for reviews',
      [
        item('review', 1, { score: 9 }),
        item('review', 2, { risk: 'high' }),
        item('review', 3, { risk: 'high', score: 1 }),
      ],
      ['review#v3', 'review#v2', 'review#v1'],
    ],
    [
      'by time left for defaulting decisions',
      [
        item('decision', 1, { deadline: '2026-12-01T10:00:00Z' }),
        item('decision', 2, { deadline: '2026-12-01T01:00:00Z' }),
      ],
      ['decision#v2', 'decision#v1'],
    ],
    [
      'by since, oldest first, unknown last',
      [
        item('merge', 1),
        item('merge', 2, { since: '2026-11-02T00:00:00Z' }),
        item('merge', 3, { since: '2026-11-01T00:00:00Z' }),
      ],
      ['merge#v3', 'merge#v2', 'merge#v1'],
    ],
    ['by subject text last', [item('merge', 12), item('merge', 11)], ['merge#v11', 'merge#v12']],
  ] as const)('orders %s', (_, items, expected) => {
    expect(labels({}, ...items).map((label) => label.slice(4))).toEqual(expected);
  });

  it('orders Improve items by score, then by the hotspot score', () => {
    const items = [
      item('improve', 0, { score: 2, hotspot: 10 }, 'o/b'),
      item('improve', 0, { score: 2, hotspot: 90 }, 'o/c'),
      item('improve', 0, { score: 3 }, 'o/d'),
    ];
    expect(labels({}, ...items).map((label) => label.slice(0, 3))).toEqual(['o/d', 'o/c', 'o/b']);
  });

  it('applies each repository its own tier policy', () => {
    const policy = { 'o/b': { tiers: ['revise'] as const } };
    expect(labels(policy, item('merge', 1, {}, 'o/a'), item('revise', 2, {}, 'o/b'))).toEqual([
      'o/a:merge#v1',
      'o/b:revise#v2',
    ]);
    expect(labels(policy, item('revise', 1, {}, 'o/a'), item('revise', 2, {}, 'o/b'))[0]).toBe(
      'o/b:revise#v2',
    );
  });

  it('takes turns across repositories within a tier', () => {
    const items = [
      item('merge', 1, { since: '2026-11-01T00:00:00Z' }, 'o/busy'),
      item('merge', 2, { since: '2026-11-02T00:00:00Z' }, 'o/busy'),
      item('merge', 3, { since: '2026-11-03T00:00:00Z' }, 'o/busy'),
      item('merge', 4, { since: '2026-11-10T00:00:00Z' }, 'o/quiet'),
      item('review', 5, {}, 'o/busy'),
    ];
    expect(labels({}, ...items)).toEqual([
      'o/busy:merge#v1',
      'o/quiet:merge#v4',
      'o/busy:merge#v2',
      'o/busy:merge#v3',
      'o/busy:review#v5',
    ]);
  });

  it('comes out the same whatever order the queue came in', () => {
    const items = [
      item('merge', 3),
      item('review', 1, { risk: 'low' }),
      item('improve', 0, { score: 2 }),
      item('merge', 2),
    ];
    expect(labels({}, ...items)).toEqual(labels({}, ...[...items].reverse()));
  });
});
