import { describe, expect, it } from 'vitest';
import { notificationItems } from './items.ts';
import { asked, runEvent, written } from './notifications.fixtures.ts';

const keys = (events: Parameters<typeof notificationItems>[0]) =>
  notificationItems(events).map(({ item }) => item.key);

describe('notificationItems', () => {
  it('turns an asked decision into an item keyed by its id and version', () => {
    const [pending] = notificationItems([asked('9f2c')]);
    expect(pending?.item).toEqual({
      key: 'decision/9f2c/h1',
      reason: 'decision',
      repo: 'o/r',
      subject: 'pull/7',
      text: 'Accept 2,428 changed lines?',
      where: 'pull/7',
      at: '2026-11-30T09:00:00.000Z',
    });
    expect(pending?.subject).toEqual({ kind: 'pull', number: 7 });
  });

  it('drops a decision resolved after it was asked, and keeps one asked again later', () => {
    const resolved = runEvent(
      'decision/resolved',
      { id: '9f2c', topic: 'verdict', state: 'answered', chosen: ['accept'], by: 'person' },
      { at: '2026-11-30T10:00:00.000Z' },
    );
    expect(keys([asked('9f2c'), resolved])).toEqual([]);
    const again = asked('9f2c', { at: '2026-11-30T11:00:00.000Z', version: 'h2' });
    expect(keys([again, resolved, asked('9f2c')])).toEqual(['decision/9f2c/h2']);
  });

  it.each([
    [
      'an applied needs-human label',
      written('label', { add: ['tolva:needs-human'], remove: [] }),
      ['escalation/o/r/pull/7/h1'],
    ],
    [
      'a label that was not applied',
      written('label', { add: ['tolva:needs-human'] }, { outcome: 'unchanged' }),
      [],
    ],
    ['another label', written('label', { add: ['tolva:queued'], remove: [] }), []],
    [
      'a learn pull request',
      written('pull-open', {}, { number: 12, source: { command: 'stage:learn' } }),
      ['learn/o/r/12'],
    ],
    [
      'an improve pull request',
      written('pull-open', {}, { number: 12, source: { command: 'stage:improve' } }),
      [],
    ],
  ])('reads %s', (_name, event, expected) => {
    expect(keys([event])).toEqual(expected);
  });

  it.each([
    [
      'the repository',
      'daily budget of 5 calls for the repository spent',
      ['budget/2026-11-30/o/r/the repository'],
    ],
    ['the machine', 'daily budget of $20 for the machine spent', ['budget/2026-11-30/machine']],
    ['a month', 'monthly budget of $300 for the machine spent', ['budget/2026-11/machine']],
    ['an estimate', 'estimated 2 calls exceed what is left of the daily budget for review', []],
    ['the hold', 'held by #3 (tolva:hold)', []],
  ])('reads a limit by %s', (_name, reason, expected) => {
    expect(keys([runEvent('work/limited', { kind: 'review', reason })])).toEqual(expected);
  });

  it.each([
    [
      'an error',
      { reason: 'error', pid: 9, message: 'boom' },
      ['daemon/9/2026-11-30T09:00:00.000Z'],
    ],
    ['a crash', { reason: 'crashed', pid: 9 }, ['daemon/9/2026-11-30T09:00:00.000Z']],
    ['a drain', { reason: 'signal', pid: 9, signal: 'SIGTERM' }, []],
    ['an update', { reason: 'update', pid: 9 }, []],
  ])('reads a daemon exit on %s', (_name, payload, expected) => {
    expect(keys([runEvent('daemon/exit', payload, { repo: '*' })])).toEqual(expected);
  });

  it('says what failed the daemon', () => {
    const [pending] = notificationItems([
      runEvent('daemon/exit', { reason: 'error', pid: 9, message: 'boom' }, { repo: '*' }),
    ]);
    expect(pending?.item).toMatchObject({
      reason: 'daemon',
      repo: '*',
      text: 'the daemon failed: boom',
    });
  });

  it('keeps one item per key, oldest first', () => {
    const later = asked('b', { at: '2026-11-30T12:00:00.000Z' });
    const first = asked('a', { at: '2026-11-30T08:00:00.000Z' });
    expect(keys([later, first, asked('a', { at: '2026-11-30T09:30:00.000Z' })])).toEqual([
      'decision/a/h1',
      'decision/b/h1',
    ]);
  });
});
