import { describe, expect, it } from 'vitest';
import { escapes, localReferences, manifestPaths } from './imports.ts';

describe('localReferences', () => {
  it.each([
    ['plugin.mjs', `import a from './a.mjs';`, ['a.mjs'], []],
    ['tools/p.ts', `export { b } from "../lib/b.ts";`, ['lib/b.ts'], []],
    [
      'p.mjs',
      `import './side.mjs';\nconst c = await import('./c.mjs');`,
      ['side.mjs', 'c.mjs'],
      [],
    ],
    ['p.cjs', `const d = require('./d.cjs');`, ['d.cjs'], []],
    ['p.mjs', `import fs from 'node:fs';\nimport y from 'yaml';`, [], []],
    ['p.mjs', `readFileSync(new URL('./data.txt', import.meta.url));`, [], ['data.txt']],
    ['p.mjs', `import a from './a.mjs';\nimport { x } from './a.mjs';`, ['a.mjs'], []],
    ['data.json', `{ "from": "./a.mjs" }`, [], []],
  ])('finds the references of %s', (path, source, required, optional) => {
    expect(localReferences(path, source)).toEqual({ required, optional });
  });
});

describe('escapes', () => {
  it.each([
    ['plugin.mjs', false],
    ['tools/p.mjs', false],
    ['..', true],
    ['../p.mjs', true],
    ['/etc/p.mjs', true],
  ])('%s leaves the root: %s', (path, expected) => {
    expect(escapes(path)).toBe(expected);
  });
});

describe('manifestPaths', () => {
  it.each([
    ['plugin.mjs', ['package.json']],
    ['tools/lint/p.mjs', ['tools/lint/package.json', 'tools/package.json', 'package.json']],
  ])('lists the manifests above %s', (path, expected) => {
    expect(manifestPaths(path)).toEqual(expected);
  });
});
