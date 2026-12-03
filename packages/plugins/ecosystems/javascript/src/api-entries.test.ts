import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { packageEntries } from './api-entries.ts';

const manifest = (fields: Record<string, unknown>) => JSON.stringify({ name: 'p', ...fields });

describe('packageEntries', () => {
  it('reads exports, main, and types, mapping built output to its sources', async () => {
    const fs = memoryFs({
      'packages/a/package.json': manifest({
        exports: {
          '.': { import: './dist/index.js', types: './dist/index.d.ts' },
          './x': './src/x.ts',
        },
        main: './dist/index.js',
      }),
      'packages/a/src/index.ts': '',
      'packages/a/src/x.ts': '',
      'packages/b/package.json': manifest({ exports: { './*': './src/*.ts' } }),
      'packages/c/package.json': manifest({ private: true, exports: './src/index.ts' }),
      'packages/c/src/index.ts': '',
      'app/package.json': manifest({ bin: { app: './cli.js' } }),
    });
    expect([...new Set(await packageEntries(fs))].sort()).toEqual([
      'packages/a/src/index.ts',
      'packages/a/src/x.ts',
      'packages/b/src/',
    ]);
  });

  it('skips a manifest that does not parse', async () => {
    expect(await packageEntries(memoryFs({ 'package.json': '{' }))).toEqual([]);
  });
});
