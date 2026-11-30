import { describe, expect, it } from 'vitest';
import type { DependencyUpdateReader } from '../contracts/plugin.ts';
import { dependencyUpdates } from './dependency-updates.ts';

const file = (path: string) => ({ path, added: [], removed: [], addedLines: [] });

const reader = (ecosystem: string, suffix: string): DependencyUpdateReader => ({
  ecosystem,
  name: ecosystem,
  read: ({ path }) =>
    path.endsWith(suffix) ? [{ ecosystem, name: path, from: '1', to: '2', path }] : [],
  references: () => [],
  upstream: async () => ({ diff: '', notes: [], findings: [] }),
});

describe('dependencyUpdates', () => {
  it('asks every reader about every file, in file order', () => {
    const files = [file('a.toml'), file('b.json'), file('c.txt'), file('d.toml')];
    const updates = dependencyUpdates(files, [reader('json', '.json'), reader('toml', '.toml')]);
    expect(updates.map((update) => [update.ecosystem, update.path])).toEqual([
      ['toml', 'a.toml'],
      ['json', 'b.json'],
      ['toml', 'd.toml'],
    ]);
  });

  it('keeps an update that several files show once, at its first file', () => {
    const same: DependencyUpdateReader = {
      ...reader('pip', ''),
      read: ({ path }) => [{ ecosystem: 'pip', name: 'idna', from: '1', to: '2', path }],
    };
    const updates = dependencyUpdates([file('requirements.txt'), file('uv.lock')], [same]);
    expect(updates.map((update) => update.path)).toEqual(['requirements.txt']);
  });
});
