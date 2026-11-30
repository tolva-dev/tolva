import { describe, expect, it } from 'vitest';
import type { RunEvent } from '../events/run-event.ts';
import { ratesOf } from './rates.ts';
import { opened, outcome, pullSubject, stamped } from './trust.fixtures.ts';

const since = '2026-11-01T00:00:00.000Z';

const verdict = (number: number, origin?: 'human' | 'dependency', at?: string): RunEvent =>
  stamped(
    {
      repo: 'o/r',
      subject: pullSubject(number),
      version: 'h',
      kind: 'verdict',
      payload: {
        status: 'tolva/verify',
        ...(origin && { origin }),
        verdict: 'needs-decision',
        findings: {},
      },
    },
    at,
  );

const asked = (number: number, topic = 'verdict'): RunEvent =>
  stamped({
    repo: 'o/r',
    subject: pullSubject(number),
    version: 'h',
    kind: 'decision/asked',
    payload: {
      id: 'd',
      topic,
      about: `pull/${number}`,
      question: 'q',
      options: [],
      default: { verb: 'wait' },
      where: `pull/${number}`,
    },
  });

const answered = (number: number, verb: string, valid = true, topic = 'verdict'): RunEvent =>
  stamped({
    repo: 'o/r',
    subject: pullSubject(number),
    version: 'h',
    kind: 'decision/answered',
    payload: { id: 'd', topic, author: 'owner', verb, at: 't', valid },
  });

const merged = (number: number, rule?: string, at = '2026-11-10T00:00:00Z') =>
  outcome('o/r', number, {
    outcome: 'merged',
    origin: rule ? 'improve' : 'dependency',
    ...(rule && { rule }),
    at,
  });

const row = (events: RunEvent[]) => ratesOf(events, since);

describe('ratesOf', () => {
  it.each<[string, RunEvent[], Record<string, unknown>[]]>([
    ['nothing', [], []],
    [
      'Improve pull requests per rule: opened, merged, closed, reverted',
      [
        opened('o/r', 1, 'unused/export'),
        opened('o/r', 2, 'unused/export'),
        opened('o/r', 3, 'unused/export'),
        merged(1, 'unused/export'),
        merged(2, 'unused/export'),
        outcome('o/r', 3, {
          outcome: 'closed',
          origin: 'improve',
          rule: 'unused/export',
          at: '2026-11-11T00:00:00Z',
        }),
        outcome('o/r', 2, {
          outcome: 'reverted',
          origin: 'improve',
          rule: 'unused/export',
          at: '2026-11-12T00:00:00Z',
        }),
      ],
      [
        {
          origin: 'improve',
          rule: 'unused/export',
          opened: 3,
          merged: 2,
          closed: 1,
          reverted: 1,
          mergeRate: 2 / 3,
          revertRate: 0.5,
          overrideRate: null,
          acceptRate: null,
        },
      ],
    ],
    [
      'an outcome before the window, recorded inside it',
      [merged(1, 'r', '2026-10-01T00:00:00Z')],
      [],
    ],
    [
      'an opening before the window still names the rule of a later merge',
      [opened('o/r', 1, 'r', '2026-10-01T00:00:00.000Z'), merged(1, 'r')],
      [{ origin: 'improve', rule: 'r', opened: 0, merged: 1, mergeRate: 1 }],
    ],
    [
      'verdict overrides and decide→accept per origin',
      [
        verdict(1, 'human'),
        verdict(2, 'human'),
        verdict(3, 'human'),
        asked(1),
        asked(2),
        asked(3, 'breach'),
        answered(1, 'accept'),
        answered(1, 'accept'),
        answered(2, 'reject'),
        answered(3, 'accept', false),
      ],
      [
        {
          origin: 'human',
          rule: null,
          judged: 3,
          asked: 2,
          accepted: 1,
          rejected: 1,
          overrideRate: 2 / 3,
          acceptRate: 0.5,
          mergeRate: null,
        },
      ],
    ],
    [
      'a pull request nothing names the origin of',
      [answered(9, 'accept')],
      [{ origin: 'unknown', rule: null, accepted: 1 }],
    ],
    [
      'groups busiest first',
      [verdict(1, 'human'), merged(2), merged(3), verdict(2, 'dependency')],
      [
        { origin: 'dependency', merged: 2, judged: 1 },
        { origin: 'human', judged: 1 },
      ],
    ],
    ['a verdict before the window', [verdict(1, 'human', '2026-10-01T00:00:00.000Z')], []],
  ])('%s', (_, events, expected) => {
    const rows = row(events);
    expect(rows).toHaveLength(expected.length);
    expected.forEach((each, index) => expect(rows[index]).toMatchObject({ repo: 'o/r', ...each }));
  });
});
