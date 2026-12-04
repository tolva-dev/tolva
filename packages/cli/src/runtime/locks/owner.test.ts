import { describe, expect, it } from 'vitest';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import {
  ownedByOther,
  ownerAlive,
  parseOwner,
  recordOwner,
  selfOwner,
  startTimeOf,
} from './owner.ts';

describe('ownerAlive', () => {
  it.each<[string, { pid: number; start: string | null }, boolean]>([
    ['a gone pid', { pid: 1, start: null }, false],
    ['a live pid without a recorded start', { pid: 2, start: null }, true],
    ['a live pid that started when recorded', { pid: 2, start: 'then' }, true],
    ['a reused pid', { pid: 2, start: 'before' }, false],
  ])('%s: %s', (_, owner, alive) => {
    const liveness = { alive: (pid: number) => pid === 2, startOf: () => 'then' };
    expect(ownerAlive(owner, liveness)).toBe(alive);
  });

  it('counts a live pid whose start cannot be read', () => {
    const liveness = { alive: () => true, startOf: () => null };
    expect(ownerAlive({ pid: 2, start: 'then' }, liveness)).toBe(true);
  });
});

describe('selfOwner', () => {
  it('reads this process start time where the system reports one', () => {
    expect(selfOwner().pid).toBe(process.pid);
    if (process.platform === 'linux') expect(startTimeOf(process.pid)).toMatch(/^\d+$/);
    expect(startTimeOf(2 ** 22 + 1)).toBeNull();
  });
});

describe('ownedByOther', () => {
  it('is true only for a live owner other than this process', async () => {
    const dir = await temporaryDirectory('tolva-owner-');
    expect(await ownedByOther(dir, 'owner.json')).toBe(false);
    await recordOwner(dir, 'owner.json');
    expect(await ownedByOther(dir, 'owner.json')).toBe(false);
    expect(parseOwner('not json')).toBeUndefined();
  });
});
