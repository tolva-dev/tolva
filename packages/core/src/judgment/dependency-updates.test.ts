import { describe, expect, it } from 'vitest';
import { dependencyUpdates } from './dependency-updates.ts';

const file = (path: string, removed: string[], added: string[]) => ({
  path,
  added,
  removed,
  addedLines: [],
});

describe('dependencyUpdates', () => {
  it('pairs npm dependency entries whose version changed, ignoring manifest fields', () => {
    const files = [
      file(
        'package.json',
        ['    "vite": "^7.4.1",', '    "@types/node": "26.6.0",', '    "zod": "^4.0.0"'],
        ['    "vite": "^7.4.2",', '    "@types/node": "26.7.0",', '    "left-pad": "1.0.0"'],
      ),
      file('packages/web/package.json', ['  "version": "1.0.0",'], ['  "version": "1.0.1",']),
    ];
    expect(dependencyUpdates(files)).toEqual([
      { ecosystem: 'npm', name: 'vite', from: '7.4.1', to: '7.4.2', path: 'package.json' },
      { ecosystem: 'npm', name: '@types/node', from: '26.6.0', to: '26.7.0', path: 'package.json' },
    ]);
  });

  it('pairs GitHub Actions references, preferring the version comment over the SHA', () => {
    const files = [
      file(
        '.github/workflows/ci.yml',
        ['      - uses: actions/checkout@aaa # v6.0.0', '      - uses: actions/setup-node@v4'],
        ['      - uses: actions/checkout@bbb # v7.0.1', '      - uses: actions/setup-node@v5'],
      ),
      file('src/a.ts', ['x'], ['y']),
    ];
    expect(dependencyUpdates(files)).toEqual([
      {
        ecosystem: 'github-actions',
        name: 'actions/checkout',
        from: 'v6.0.0',
        to: 'v7.0.1',
        path: '.github/workflows/ci.yml',
      },
      {
        ecosystem: 'github-actions',
        name: 'actions/setup-node',
        from: 'v4',
        to: 'v5',
        path: '.github/workflows/ci.yml',
      },
    ]);
  });
});
