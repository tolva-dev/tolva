import type { Ecosystem } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts, signalsOf } from '../check.fixtures.ts';
import { lockfile } from './index.ts';

const toy: Ecosystem = {
  id: 'toy',
  lockfiles: [
    {
      path: 'toy.lock',
      packageManager: 'toypm',
      parse: (text) =>
        text
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            if (line === '!') throw new Error('unreadable');
            const [name = '', version = ''] = line.split(' ');
            return { name, version };
          }),
    },
    { path: 'toy.sum', packageManager: 'toypm' },
  ],
};
const facts = { packageManagers: ['toypm'] };

describe('lockfile module', () => {
  it('reports packages locked twice within one major, or one minor below 1.0', async () => {
    const lock = 'a 7.24.0\na 7.25.1\nb 7.4.1\nb 8.0.0\ntiny 0.1.0\ntiny 0.2.0\n';
    const signals = await signalsOf(lockfile, { 'toy.lock': lock }, facts, [toy]);
    expect(signals.map((s) => s.message)).toEqual(['a is locked at 7.24.0, 7.25.1']);
    expect(signals[0]?.fixable).toBe('none');
  });

  it('ignores lockfiles it cannot parse', async () => {
    expect(await signalsOf(lockfile, { 'toy.lock': '!' }, facts, [toy])).toEqual([]);
  });

  it('applies where a package manager has a lockfile parser', () => {
    expect(lockfile.appliesTo({ ...noFacts, ...facts }, [toy])).toBe(true);
    expect(lockfile.appliesTo({ ...noFacts, packageManagers: ['other'] }, [toy])).toBe(false);
    expect(lockfile.appliesTo({ ...noFacts, ...facts }, [])).toBe(false);
  });
});
