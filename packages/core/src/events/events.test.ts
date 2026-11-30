import { describe, expect, it } from 'vitest';
import { decisionId, type Answers, type Resolution } from '../decisions/decisions.ts';
import { verdictDecision, verdictTopic } from '../decisions/overrides.ts';
import { breachTopic } from '../decisions/topics.ts';
import type { Judged } from '../judgment/verdicts.ts';
import { askedEvent, decisionEvents } from './decision-events.ts';
import { judgmentEvents } from './judgment-events.ts';

const judged = (fingerprint: string, effect: Judged['effect']): Judged => ({
  check: 'c',
  kind: 'k',
  severity: 'low',
  subject: 's',
  message: 'm',
  fingerprint,
  effect,
});

describe('judgmentEvents', () => {
  it('gives one finding event each, then the verdict with fingerprints per effect', () => {
    const scope = { repo: 'o/r', pull: 3, head: 'h1', status: 'tolva/verify' };
    const events = judgmentEvents(scope, 'fail', [
      judged('a', 'block'),
      judged('b', 'inform'),
      judged('c', 'block'),
    ]);
    expect(events.map((event) => event.kind)).toEqual(['finding', 'finding', 'finding', 'verdict']);
    expect(events[0]).toMatchObject({
      subject: { kind: 'pull', number: 3 },
      version: 'h1',
      payload: { status: 'tolva/verify', finding: { fingerprint: 'a', effect: 'block' } },
    });
    expect(events.at(-1)?.payload).toEqual({
      status: 'tolva/verify',
      verdict: 'fail',
      findings: { block: ['a', 'c'], inform: ['b'] },
    });
  });

  it('names the origin on the verdict when the scope has it', () => {
    const scope = {
      repo: 'o/r',
      pull: 3,
      head: 'h1',
      status: 'tolva/verify',
      origin: 'improve' as const,
    };
    const [verdict] = judgmentEvents(scope, 'pass', []);
    expect(verdict?.payload).toMatchObject({ origin: 'improve', verdict: 'pass' });
  });
});

describe('decisionEvents', () => {
  const decision = verdictDecision(5, 'h1', '2026-11-30T10:00:00Z');
  const answers: Answers = {
    valid: [{ verb: 'accept', argument: 'fp1', by: 'owner', at: 't1' }],
    ignored: [{ verb: 'accept', by: 'drive-by', at: 't2', because: 'no-authority' }],
  };
  const id = decisionId(decision);

  it.each<[string, Resolution, unknown]>([
    ['open', { state: 'open' }, undefined],
    [
      'answered',
      { state: 'answered', answers: answers.valid },
      { id, topic: 'verdict', state: 'answered', chosen: ['accept'], by: 'person' },
    ],
    [
      'defaulted',
      { state: 'defaulted', verb: 'accept' },
      { id, topic: 'verdict', state: 'defaulted', chosen: ['accept'], by: 'rule' },
    ],
  ])('records every answer and resolves when %s', (_, resolution, resolved) => {
    const events = decisionEvents('o/r', decision, answers, resolution);
    expect(events.slice(0, 2).map((event) => event.payload)).toEqual([
      {
        id,
        topic: 'verdict',
        author: 'owner',
        verb: 'accept',
        argument: 'fp1',
        at: 't1',
        valid: true,
      },
      {
        id,
        topic: 'verdict',
        author: 'drive-by',
        verb: 'accept',
        at: 't2',
        valid: false,
        because: 'no-authority',
      },
    ]);
    expect(events[2]?.payload).toEqual(resolved);
    expect(events[0]).toMatchObject({ subject: { kind: 'pull', number: 5 }, version: 'h1' });
  });
});

describe('askedEvent', () => {
  const asking = { question: 'Accept?', where: 'issue/12' };

  it('records the topic options and default on the decision subject', () => {
    const event = askedEvent('o/r', verdictDecision(5, 'h1', undefined), verdictTopic, asking);
    expect(event).toMatchObject({ subject: { kind: 'pull', number: 5 }, version: 'h1' });
    expect(event.payload).toMatchObject({
      topic: 'verdict',
      about: 'pull/5',
      options: ['accept', 'reject'],
      default: { verb: 'wait' },
      ...asking,
    });
  });

  it('records an indicator decision on the repository', () => {
    const subject = { kind: 'indicator' as const, id: 'x/y' };
    const decision = { topic: 'breach', subject, version: '3' };
    const event = askedEvent('o/r', decision, breachTopic, asking);
    expect(event.subject).toEqual({ kind: 'repository' });
    expect(event.payload).toMatchObject({ id: decisionId(decision), about: 'indicator/x/y' });
  });
});
