import type { ApiFile } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { publicPaths } from './api-public.ts';

const file = (path: string, reexports: string[] = []): ApiFile => ({
  path,
  language: 'typescript',
  signatures: [],
  reexports,
});

describe('publicPaths', () => {
  const files = [
    file('src/index.ts', ['src/cart.ts']),
    file('src/cart.ts', ['src/price.ts']),
    file('src/price.ts', ['src/index.ts']),
    file('src/internal.ts'),
    file('pkg/a.go'),
  ];

  it('reaches every file the entries re-export, transitively and through cycles', () => {
    expect([...publicPaths(files, ['src/index.ts'])].sort()).toEqual([
      'src/cart.ts',
      'src/index.ts',
      'src/price.ts',
    ]);
  });

  it('makes every file under an entry directory public', () => {
    expect([...publicPaths(files, ['pkg/'])]).toEqual(['pkg/a.go']);
  });

  it('has no public file without entries', () => {
    expect(publicPaths(files, []).size).toBe(0);
  });
});
