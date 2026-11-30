import { describe, expect, it } from 'vitest';
import { asked, runEvent } from '../notifications/notifications.fixtures.ts';
import { pendingDecisions } from './pending.ts';

const resolved = (id: string, at: string, repo = 'o/r') =>
  runEvent(
    'decision/resolved',
    { id, topic: 'verdict', state: 'answered', chosen: ['accept'], by: 'person' },
    { at, repo },
  );

const ids = (events: Parameters<typeof pendingDecisions>[0]) =>
  pendingDecisions(events).map((pending) => `${pending.repo} ${pending.id} ${pending.version}`);

describe('pendingDecisions', () => {
  it('reads an asked decision with the number stage:decide takes', () => {
    expect(pendingDecisions([asked('9f2c')])).toEqual([
      {
        ...{ id: '9f2c', repo: 'o/r', topic: 'verdict', about: 'pull/7', where: 'pull/7' },
        ...{ number: 7, question: 'Accept 2,428 changed lines?', options: ['accept', 'reject'] },
        ...{ default: { verb: 'wait' }, version: 'h1', askedAt: '2026-11-30T09:00:00.000Z' },
      },
    ]);
  });

  it.each([
    ['nothing resolved', [asked('a')], ['o/r a h1']],
    ['resolved after asking', [asked('a'), resolved('a', '2026-11-30T10:00:00.000Z')], []],
    [
      'asked again after resolving, latest asking wins',
      [
        asked('a', { at: '2026-11-30T11:00:00.000Z', version: 'h2' }),
        resolved('a', '2026-11-30T10:00:00.000Z'),
        asked('a'),
      ],
      ['o/r a h2'],
    ],
    [
      'resolved in another repository',
      [asked('a'), resolved('a', '2026-11-30T10:00:00.000Z', 'o/other')],
      ['o/r a h1'],
    ],
    [
      'newest first',
      [asked('a'), asked('b', { at: '2026-11-30T12:00:00.000Z' })],
      ['o/r b h1', 'o/r a h1'],
    ],
  ])('%s', (_, events, expected) => {
    expect(ids(events)).toEqual(expected);
  });

  it('leaves out a decision whose where names no number', () => {
    const event = asked('a');
    const payload = { ...(event.payload as object), where: 'repository' };
    expect(pendingDecisions([{ ...event, payload } as typeof event])).toEqual([]);
  });
});
