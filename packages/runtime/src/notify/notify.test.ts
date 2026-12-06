import { matchesQuery, type EventDraft, type Notification, type RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { builtins } from '../builtins/index.ts';
import type { Channel } from './channels.ts';
import { createNotify, masked, type NotifySources } from './notify.ts';

const asked: RunEvent = {
  ...{ id: 'e1', run: 'r', v: 1, at: '2026-11-30T09:00:00.000Z', repo: 'o/r' },
  ...{ subject: { kind: 'pull', number: 7 }, version: 'h1', kind: 'decision/asked' },
  payload: {
    ...{ id: '9f2c', topic: 'verdict', about: 'pull/7', question: 'Accept it?' },
    ...{ options: ['accept'], default: { verb: 'wait' }, where: 'pull/7' },
  },
};

function harness(channels: Channel[], overrides: Partial<NotifySources> = {}) {
  const events: RunEvent[] = [asked];
  const record = (draft: EventDraft) =>
    events.unshift({
      ...draft,
      id: `n${events.length}`,
      run: 'r',
      v: 1,
      at: '2026-11-30T10:00:00.000Z',
    } as RunEvent);
  const lines: Record<string, unknown>[] = [];
  const sources: NotifySources = {
    read: (query) => events.filter((event) => matchesQuery(event, query)),
    record,
    log: (line) => lines.push(line),
    channels,
    schedule: { timeZone: 'UTC' },
    dryRun: false,
    fetch: vi.fn(async () => new Response()),
    now: () => new Date('2026-11-30T10:00:00.000Z'),
    ...overrides,
  };
  return { notify: createNotify(sources), events, lines, sources };
}

function fakeChannel(send: (n: Notification) => Promise<void> = async () => {}): Channel {
  return { name: 'ops', notifier: { id: 'fake', send: vi.fn(send) }, config: { token: 'tok-123' } };
}

describe('createNotify', () => {
  it("holds a paced channel's items until its interval has passed", async () => {
    const channel = { ...fakeChannel(), interval: 15 * 60_000 };
    const { notify, events } = harness([channel]);
    events.push({
      ...{ id: 'n0', run: 'r', v: 1, at: '2026-11-30T09:55:00.000Z', repo: 'o/r' },
      ...{ subject: { kind: 'pull', number: 6 }, version: 'h0', kind: 'notification' },
      payload: { key: 'k', reason: 'decision', channel: 'ops', notifier: 'fake', outcome: 'sent' },
    } as RunEvent);
    await notify();
    expect(channel.notifier.send).not.toHaveBeenCalled();
  });

  it('sends a new decision once and records it', async () => {
    const channel = fakeChannel();
    const { notify, events } = harness([channel]);
    await notify();
    await notify();
    expect(channel.notifier.send).toHaveBeenCalledTimes(1);
    const recorded = events.filter((event) => event.kind === 'notification');
    expect(recorded.map((event) => event.payload)).toEqual([
      {
        ...{ key: 'decision/9f2c/h1', reason: 'decision', channel: 'ops', notifier: 'fake' },
        outcome: 'sent',
      },
    ]);
  });

  it('records a failure with the channel settings masked, and logs it as an error', async () => {
    const channel = fakeChannel(async () => {
      throw new Error('rejected token tok-123');
    });
    const { notify, events, lines } = harness([channel]);
    await notify();
    const [recorded] = events.filter((event) => event.kind === 'notification');
    expect(recorded?.payload).toMatchObject({ outcome: 'failed', error: 'rejected token ***' });
    expect(lines).toEqual([
      {
        event: 'error',
        channel: 'ops',
        title: 'o/r pull/7 needs a decision',
        message: 'rejected token ***',
      },
    ]);
  });

  it('sends and records nothing on a dry run', async () => {
    const channel = fakeChannel();
    const { notify, events, lines } = harness([channel], { dryRun: true });
    await notify();
    expect(channel.notifier.send).not.toHaveBeenCalled();
    expect(events).toEqual([asked]);
    expect(lines[0]).toMatchObject({ event: 'notify', dryRun: true });
  });

  it('posts through the built-in webhook with the fetch it is given', async () => {
    const webhook = builtins.notifiers.find((notifier) => notifier.id === 'webhook');
    if (!webhook) throw new Error('no built-in webhook');
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response());
    const config = { url: 'https://hooks.example/t', secret: 'k3y' };
    const { notify } = harness([{ name: 'hook', notifier: webhook, config }], { fetch });
    await notify();
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(body.items.map((item: { key: string }) => item.key)).toEqual(['decision/9f2c/h1']);
    expect(fetch.mock.calls[0]?.[1]?.headers).toHaveProperty('x-tolva-signature');
  });
});

describe('masked', () => {
  it.each([
    ['a configured URL', 'failed for https://h.example/x', 'failed for ***'],
    ['short values', 'id ab stays', 'id ab stays'],
  ])('masks %s', (_name, message, expected) => {
    const channel = { ...fakeChannel(), config: { url: 'https://h.example/x', id: 'ab', n: 3 } };
    expect(masked(message, channel)).toBe(expected);
  });
});
