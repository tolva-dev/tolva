import { describe, expect, it } from 'vitest';
import type { RunEvent } from '../events/run-event.ts';
import { parseFeature } from '../model/features.ts';
import {
  claimKey,
  claimRuns,
  passedInARow,
  promotionReadiness,
  type ClaimRuns,
} from './feature-promotion.ts';

const feature = (id: string, status: string, claims = ['a', 'b']) =>
  parseFeature(
    `.tolva/features/${id}.md`,
    `---\nid: ${id}\nstatus: ${status}\n---\n# ${id}\n\n## Claims\n\n${claims.map((c) => `- ${c}\n`).join('')}`,
  );

type Result = 'pass' | 'fail' | 'error';

const runs = (entries: Record<string, Result[]>): ClaimRuns =>
  new Map(Object.entries(entries).map(([claim, results]) => [claimKey('cancel', claim), results]));

describe('passedInARow', () => {
  it.each([
    [['pass', 'pass', 'pass'], 3, true],
    [['pass', 'pass', 'pass', 'fail'], 3, true],
    [['pass', 'pass'], 3, false],
    [['pass', 'fail', 'pass'], 3, false],
    [['error', 'pass', 'pass'], 2, false],
    [[], 1, false],
  ] as const)('%j with %d needed is %s', (results, after, expected) => {
    expect(passedInARow(results, after)).toBe(expected);
  });
});

describe('promotionReadiness', () => {
  const passing = runs({ a: ['pass', 'pass', 'pass'], b: ['pass', 'pass', 'pass'] });

  it('promotes a goal feature whose every claim passed the last records', () => {
    const readiness = promotionReadiness(feature('cancel', 'goal'), passing);
    expect(readiness).toEqual({ ready: true, passing: ['a', 'b'] });
  });

  it.each([
    ['an invariant feature', feature('cancel', 'invariant'), passing],
    ['a proposed feature', feature('cancel', 'proposed'), passing],
    ['a claim with too few records', feature('cancel', 'goal'), runs({ a: ['pass'] })],
    ['a claim with no record', feature('cancel', 'goal', ['a', 'b', 'c']), passing],
    ['a feature without claims', feature('cancel', 'goal', []), passing],
    [
      'a claim that failed lately',
      feature('cancel', 'goal'),
      runs({ a: ['pass', 'pass', 'pass'], b: ['pass', 'fail', 'pass'] }),
    ],
  ])('leaves %s', (_, each, results) => {
    expect(promotionReadiness(each, results).ready).toBe(false);
  });

  it('reads the threshold it is given', () => {
    const one = runs({ a: ['pass'], b: ['pass', 'fail'] });
    expect(promotionReadiness(feature('cancel', 'goal'), one, 1).ready).toBe(true);
    expect(promotionReadiness(feature('cancel', 'goal'), one, 2).passing).toEqual([]);
  });
});

describe('claimRuns', () => {
  const event = (at: string, claim: string, result: Result, more: Partial<RunEvent> = {}) =>
    ({
      id: at,
      run: at,
      at,
      repo: 'o/r',
      subject: { kind: 'repository' },
      version: 'c',
      kind: 'claim/result',
      v: 1,
      payload: { feature: 'cancel', claim, side: 'head', result },
      ...more,
    }) as RunEvent;
  const base = { feature: 'cancel', claim: 'a', side: 'base', result: 'fail' } as const;

  it('keeps the head side of repository results, newest first, after `since`', () => {
    const events = [
      event('2026-01-04', 'a', 'pass'),
      event('2026-01-03', 'a', 'fail', { subject: { kind: 'pull', number: 1 } }),
      event('2026-01-03', 'b', 'pass'),
      event('2026-01-02', 'a', 'fail', { payload: base } as Partial<RunEvent>),
      event('2026-01-02', 'a', 'error'),
      event('2026-01-01', 'a', 'pass'),
    ];
    expect(claimRuns(events)).toEqual(
      new Map([
        [claimKey('cancel', 'a'), ['pass', 'error', 'pass']],
        [claimKey('cancel', 'b'), ['pass']],
      ]),
    );
    expect(claimRuns(events, '2026-01-02')).toEqual(
      new Map([
        [claimKey('cancel', 'a'), ['pass']],
        [claimKey('cancel', 'b'), ['pass']],
      ]),
    );
  });
});
