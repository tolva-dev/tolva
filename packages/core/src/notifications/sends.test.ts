import { describe, expect, it } from 'vitest';
import { notificationItems } from './items.ts';
import { asked, notified } from './notifications.fixtures.ts';
import { notificationEvents, sendsDue } from './sends.ts';

const now = new Date('2026-11-30T10:00:00.000Z');
const items = notificationItems([asked('a'), asked('b', { subject: { kind: 'pull', number: 8 } })]);
const titles = (sends: ReturnType<typeof sendsDue>) => sends.map((send) => send.notification.title);

describe('sendsDue', () => {
  it('sends one message per item that has not gone to the channel', () => {
    const sent = [notified('decision/a/h1', 'sent')];
    const sends = sendsDue(now, { timeZone: 'UTC' }, 'ops', items, sent);
    expect(sends.map((send) => send.notification.items.map((item) => item.key))).toEqual([
      ['decision/b/h1'],
    ]);
    expect(titles(sends)).toEqual(['o/r pull/7 needs a decision']);
  });

  it('counts sends per channel', () => {
    const sent = [notified('decision/a/h1', 'sent', { channel: 'slack' })];
    expect(sendsDue(now, {}, 'ops', items, sent)).toHaveLength(2);
  });

  it('retries a failed item until it failed three times', () => {
    const failed = (count: number) =>
      Array.from({ length: count }, () => notified('decision/a/h1', 'failed'));
    const sent = [notified('decision/b/h1', 'sent')];
    expect(sendsDue(now, {}, 'ops', items, [...sent, ...failed(2)])).toHaveLength(1);
    expect(sendsDue(now, {}, 'ops', items, [...sent, ...failed(3)])).toHaveLength(0);
  });

  it('sends nothing in quiet hours', () => {
    const schedule = { quiet: { from: '09:00', to: '11:00' }, timeZone: 'UTC' };
    expect(sendsDue(now, schedule, 'ops', items, [])).toEqual([]);
  });

  it('sends one digest of every pending item once a day', () => {
    const schedule = { digest: 'daily' as const, timeZone: 'UTC' };
    const [digest] = sendsDue(now, schedule, 'ops', items, []);
    expect(digest?.notification).toMatchObject({ title: 'tolva: 2 things need you', digest: true });
    const today = notified('decision/x/h1', 'sent', {
      digest: true,
      at: '2026-11-30T09:00:00.000Z',
    });
    expect(sendsDue(now, schedule, 'ops', items, [today])).toEqual([]);
    expect(sendsDue(now, { ...schedule, at: '11:00' }, 'ops', items, [])).toEqual([]);
  });

  it('batches a paced channel into one message once its interval has passed', () => {
    const schedule = { interval: 15 * 60_000 };
    const [batch] = sendsDue(now, schedule, 'ops', items, []);
    expect(batch?.notification).toMatchObject({ title: 'tolva: 2 things need you', digest: true });
    const recent = notified('decision/x/h1', 'sent', { at: '2026-11-30T09:50:00.000Z' });
    expect(sendsDue(now, schedule, 'ops', items, [recent])).toEqual([]);
    const earlier = notified('decision/a/h1', 'sent', { at: '2026-11-30T09:45:00.000Z' });
    expect(titles(sendsDue(now, schedule, 'ops', items, [earlier]))).toEqual([
      'o/r pull/7 needs a decision',
    ]);
  });

  it('does not count a failed send against the interval', () => {
    const failed = notified('decision/a/h1', 'failed', { at: '2026-11-30T09:59:00.000Z' });
    expect(sendsDue(now, { interval: 15 * 60_000 }, 'ops', items, [failed])).toHaveLength(1);
  });
});

describe('notificationEvents', () => {
  it('records each item of a send with the channel and the failure', () => {
    const [send] = sendsDue(now, { digest: 'daily', timeZone: 'UTC' }, 'ops', items, []);
    const channel = { name: 'ops', notifier: 'webhook' };
    const events = send ? notificationEvents(send, channel, 'webhook answered 500') : [];
    expect(events.map((event) => [event.subject, event.payload])).toEqual([
      [
        { kind: 'pull', number: 7 },
        {
          ...{ key: 'decision/a/h1', reason: 'decision', channel: 'ops', notifier: 'webhook' },
          ...{ outcome: 'failed', digest: true, error: 'webhook answered 500' },
        },
      ],
      [
        { kind: 'pull', number: 8 },
        {
          ...{ key: 'decision/b/h1', reason: 'decision', channel: 'ops', notifier: 'webhook' },
          ...{ outcome: 'failed', digest: true, error: 'webhook answered 500' },
        },
      ],
    ]);
  });
});
