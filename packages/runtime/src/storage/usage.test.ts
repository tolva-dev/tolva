import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { memoryReader } from '../history/events.ts';
import type { RunEvent } from '@tolva/core';
import { storageLimits } from './budgets.ts';
import { storageLines } from './render.ts';
import { bytesText, storageReport } from './usage.ts';
import { file, machine } from './storage.fixtures.ts';

const pruned = {
  id: '1',
  run: 'r',
  at: '2026-12-01T00:00:00.000Z',
  v: 1,
  repo: '*',
  subject: { kind: 'repository' },
  version: null,
  kind: 'storage/pruned',
  payload: { by: 'daemon', stores: [{ store: 'tools', removed: 3, bytes: 2048 }] },
} as RunEvent;

describe('storageReport', () => {
  it('reports the bytes of every store, its limit, and the last prune', async () => {
    const { env, home } = await machine();
    await file(join(env.XDG_CACHE_HOME, 'tolva', 'tools', 'a.json'), 300);
    await file(join(env.XDG_STATE_HOME, 'tolva', 'runs.sqlite'), 70);
    const owner = { storage: { tools: { maxSizeMb: 0.0001 } } };
    const report = await storageReport({ env, home, owner, read: memoryReader([pruned]) });
    expect(report.stores.map(({ store, bytes }) => [store, bytes])).toEqual([
      ['tools', 300],
      ['releases', 0],
      ['recordings', 0],
      ['clones', 0],
      ['runLog', 70],
      ['temp', 0],
    ]);
    expect(storageLines(report)).toEqual([
      'tools 300 B of 104 B (over the limit)',
      'releases 0 B of 64.0 MB',
      'recordings 0 B of 4.0 GB',
      'clones 0 B',
      'runLog 70 B',
      'temp 0 B',
      'last prune 2026-12-01T00:00:00.000Z by daemon: tools 3 (2.0 KB)',
    ]);
    const none = await storageReport({ env, home, owner: undefined });
    expect(storageLines(none).at(-1)).toBe('last prune: none recorded');
  });
});

describe('storageLimits', () => {
  it('fills in the defaults and follows the run log retention for recordings', () => {
    const limits = storageLimits({
      runLog: { retentionDays: 10 },
      storage: { temp: { maxAgeHours: 2 } },
    });
    expect(limits.budgets.tools).toEqual({
      maxBytes: 1024 * 1024 * 1024,
      maxAgeMs: 30 * 86_400_000,
    });
    expect(limits.budgets.recordings.maxAgeMs).toBe(10 * 86_400_000);
    expect(limits.tempMaxAgeMs).toBe(2 * 3_600_000);
    expect(limits.keepUnlistedClones).toBe(false);
  });
});

describe('bytesText', () => {
  it.each([
    [0, '0 B'],
    [512, '512 B'],
    [1536, '1.5 KB'],
    [5 * 1024 ** 3, '5.0 GB'],
  ])('%d is %s', (bytes, text) => {
    expect(bytesText(bytes)).toBe(text);
  });
});
