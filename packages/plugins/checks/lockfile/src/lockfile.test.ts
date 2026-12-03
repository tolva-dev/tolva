import { planFixes, type Ecosystem } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs, noFacts, signalsOf } from '@tolva/core/testing';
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
const withDedupe: Ecosystem = {
  ...toy,
  commands: [
    {
      packageManager: 'toypm',
      tool: 'toypm',
      dedupe: ({ name, versions }) => [{ command: 'toypm', args: ['dedupe', name, ...versions] }],
    },
  ],
};

describe('lockfile module', () => {
  it('reports packages locked twice within one major, or one minor below 1.0', async () => {
    const lock = 'a 7.24.0\na 7.25.1\nb 7.4.1\nb 8.0.0\ntiny 0.1.0\ntiny 0.2.0\n';
    const signals = await signalsOf(lockfile, { 'toy.lock': lock }, facts, [toy]);
    expect(signals.map((s) => s.message)).toEqual(['a is locked at 7.24.0, 7.25.1']);
    expect(signals[0]?.fixable).toBe('none');
  });

  it('does not report versions the lockfile locks for different environments', async () => {
    const split: Ecosystem = {
      id: 'split',
      lockfiles: [
        {
          path: 'toy.lock',
          packageManager: 'toypm',
          parse: (text) =>
            text
              .split('\n')
              .filter(Boolean)
              .map((line) => {
                const [name = '', version = '', environment] = line.split(' ');
                return { name, version, ...(environment && { environment }) };
              }),
        },
      ],
    };
    const lock = 'a 2.0.0 py<3.10\na 2.1.0 py>=3.10\nb 1.0.0 py<3.10\nb 1.1.0 py<3.10\n';
    const signals = await signalsOf(lockfile, { 'toy.lock': lock }, facts, [split]);
    expect(signals.map((s) => s.message)).toEqual(['b is locked at 1.0.0, 1.1.0']);
    expect(signals[0]?.fixable).toBe('none');
  });

  it('fixes duplicates with the dedupe command of the package manager that wrote the lockfile', async () => {
    const files = { 'toy.lock': 'a 7.24.0\na 7.25.1\n' };
    const signals = await signalsOf(lockfile, files, facts, [withDedupe]);
    expect(signals.map((s) => s.fixable)).toEqual(['deterministic']);
    const context = { fs: memoryFs(files), facts: noFacts, ecosystems: [withDedupe] };
    const plan = await planFixes([lockfile], signals, context);
    expect(plan.commands).toEqual([
      {
        command: 'toypm',
        args: ['dedupe', 'a', '7.24.0', '7.25.1'],
        fingerprints: signals.map((s) => s.fingerprint),
      },
    ]);
    const without = await planFixes([lockfile], signals, { ...context, ecosystems: [toy] });
    expect(without.results.map((r) => r.status)).toEqual(['unfixable']);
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
