import { describe, expect, it, onTestFinished } from 'vitest';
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

describe('startTimeOf on other systems', () => {
  /** Reports `platform` as the system until the test finishes. */
  function on(platform: string) {
    const actual = Object.getOwnPropertyDescriptor(process, 'platform') as PropertyDescriptor;
    Object.defineProperty(process, 'platform', { value: platform });
    onTestFinished(() => {
      Object.defineProperty(process, 'platform', actual);
    });
  }

  it('reads no start time on Windows', () => {
    on('win32');
    expect(startTimeOf(process.pid)).toBeNull();
  });

  it.runIf(process.platform !== 'win32')('asks ps where /proc has no answer', () => {
    on('darwin');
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
