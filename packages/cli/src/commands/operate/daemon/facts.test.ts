import { workItem, type RunEvent, type WorkKind, type WorkSubject } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { commandRun, pull, reviewReport } from './daemon.fixtures.ts';
import { withFacts, type FactInputs } from './facts.ts';
import { historyOf } from './history.ts';

const pulls = [
  { number: 1, headSha: 'a', headRef: 'feature', draft: false },
  { number: 2, headSha: 'b', headRef: 'tolva/improve/docs', headRepo: 'o/r', draft: false },
  { number: 3, headSha: 'c', headRef: 'tolva/improve/docs', headRepo: 'fork/r', draft: false },
];

function item(kind: WorkKind, subject: WorkSubject = { kind: 'pull', number: 1 }) {
  return workItem({
    repo: 'o/r',
    subject,
    kind,
    version: 'h',
    facts: {},
    source: { trigger: 'sweep' },
  });
}

function inputs(events: RunEvent[], extra: Partial<FactInputs> = {}): FactInputs {
  return { history: historyOf(events), pulls, commands: new Map(), ...extra };
}

const repository = { kind: 'repository' as const };

describe('withFacts', () => {
  it.each<[string, ReturnType<typeof item>, FactInputs, object]>([
    ['nothing without records', item('review'), inputs([]), {}],
    ['the review risk', item('review'), inputs([reviewReport(1, 't1', 'high')]), { risk: 'high' }],
    [
      'blocks from the pull requests queued behind it',
      item('merge'),
      inputs([
        commandRun('stage:land', pull(5), 't1', { ahead: 1 }),
        commandRun('stage:land', pull(6), 't1', { ahead: 1 }),
      ]),
      { blocks: 2 },
    ],
    ['revise of an external change first', item('revise'), inputs([]), { score: 1 }],
    [
      'revise of tolva’s own change after',
      item('revise', { kind: 'pull', number: 2 }),
      inputs([]),
      { score: 0 },
    ],
    [
      'revise of a fork’s change named like tolva’s first',
      item('revise', { kind: 'pull', number: 3 }),
      inputs([]),
      { score: 1 },
    ],
    [
      'Improve’s score from its latest run',
      item('improve', repository),
      inputs([commandRun('stage:improve', repository, 't1', { score: 2105 })]),
      { score: 2105 },
    ],
    [
      'the decision deadline',
      item('decision', repository),
      inputs([], { deadline: '2026-12-01T00:00:00.000Z' }),
      { deadline: '2026-12-01T00:00:00.000Z' },
    ],
    [
      'a person waiting on a command not yet applied',
      item('review'),
      inputs([commandRun('stage:review', pull(1), '2026-11-30T09:00:00Z')], {
        commands: new Map([['pull/1', '2026-11-30T10:00:00Z']]),
      }),
      { waiting: 'person' },
    ],
    [
      'no one waiting once the command ran since',
      item('review'),
      inputs([commandRun('stage:review', pull(1), '2026-11-30T11:00:00Z')], {
        commands: new Map([['pull/1', '2026-11-30T10:00:00Z']]),
      }),
      {},
    ],
  ])('fills %s', (_name, given, from, facts) => {
    expect(withFacts(given, from).facts).toEqual(facts);
  });

  it('estimates the cost from the run log median of the same kind', () => {
    const run = {
      ...commandRun('stage:review', pull(1), 't1'),
      payload: { command: 'stage:review', args: [], code: 0, envelope: {}, durationMs: 120_000 },
    } as RunEvent;
    expect(withFacts(item('review'), inputs([run])).cost).toEqual({ minutes: 2 });
    expect(withFacts(item('merge'), inputs([run])).cost).toBeUndefined();
  });

  it('estimates a runtime record from the earlier records that ran the runtime checks', () => {
    const record = (minutes: number, runtime?: string) =>
      ({
        ...commandRun('quality:record', repository, 't1'),
        payload: {
          ...{ command: 'quality:record', args: [], code: 0 },
          ...{ envelope: { result: runtime ? { runtime } : {} }, durationMs: minutes * 60_000 },
        },
      }) as RunEvent;
    const events = [record(1), record(1), record(9, 'recorded'), record(1, 'already-recorded')];
    const recordItem = item('record', repository);
    expect(withFacts(recordItem, inputs(events)).cost).toEqual({ minutes: 1 });
    expect(withFacts(recordItem, inputs(events, { recordRuntime: true })).cost).toEqual({
      minutes: 9,
    });
    expect(withFacts(recordItem, inputs([record(1)], { recordRuntime: true })).cost).toEqual({
      minutes: 1,
    });
  });
});
