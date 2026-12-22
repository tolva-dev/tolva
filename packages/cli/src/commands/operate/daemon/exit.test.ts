import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import type { RunEvent } from '@tolva/core';
import type { DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import { exitEvent, previousCrash, stopReason, watchFatal } from './exit.ts';

const previous = {
  pid: 7,
  state: 'running',
  startedAt: '2026-12-12T00:00:00.000Z',
  heartbeatAt: '2026-12-12T03:00:00.000Z',
  passes: 40,
} as DaemonStatus;

const told = {
  kind: 'daemon/exit',
  payload: { reason: 'signal', pid: 7, startedAt: previous.startedAt },
} as RunEvent;

const sources = (alive: boolean, events: RunEvent[] = []) => ({
  pid: 9,
  alive: () => alive,
  read: () => events,
});

describe('previousCrash', () => {
  it('reports a daemon that never stopped, no longer runs, and told no one', () => {
    expect(previousCrash(previous, sources(false))).toEqual({
      reason: 'crashed',
      pid: 7,
      startedAt: previous.startedAt,
      passes: 40,
      message: 'last heartbeat 2026-12-12T03:00:00.000Z',
    });
  });

  it.each([
    ['no daemon ran', undefined, sources(false)],
    ['it stopped', { ...previous, state: 'stopped' as const }, sources(false)],
    ['it still runs', previous, sources(true)],
    ['it is this daemon', { ...previous, pid: 9 }, sources(false)],
    ['it recorded its exit', previous, sources(false, [told])],
  ])('reports nothing when %s', (_name, status, from) => {
    expect(previousCrash(status, from)).toBeUndefined();
  });
});

describe('watchFatal', () => {
  it('hands the first uncaught error or rejection over once, until stopped', () => {
    const source = new EventEmitter();
    const fatal = vi.fn();
    const stop = watchFatal(source, fatal);
    source.emit('unhandledRejection', new Error('a'));
    source.emit('uncaughtException', new Error('b'));
    expect(fatal).toHaveBeenCalledExactlyOnceWith(new Error('a'));
    stop();
    expect(source.listenerCount('uncaughtException')).toBe(0);
  });
});

describe('stopReason', () => {
  it.each([
    [{ once: false, signal: 'SIGTERM', updating: true }, { reason: 'update' }],
    [
      { once: false, signal: 'SIGINT', updating: false },
      { reason: 'signal', signal: 'SIGINT' },
    ],
    [{ once: true, signal: undefined, updating: false }, { reason: 'once' }],
  ])('is %o -> %o', (stopped, expected) => {
    expect(stopReason(stopped)).toEqual(expected);
  });
});

describe('exitEvent', () => {
  it('is about the machine', () => {
    expect(exitEvent({ reason: 'once', pid: 1 })).toEqual({
      repo: '*',
      subject: { kind: 'repository' },
      version: null,
      kind: 'daemon/exit',
      payload: { reason: 'once', pid: 1 },
    });
  });
});
