import { describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as string[]);

vi.mock('node:module', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:module')>()),
  enableCompileCache: vi.fn(() => calls.push('enableCompileCache')),
}));

vi.mock('./start.ts', () => ({
  start: vi.fn(async () => {
    calls.push('start');
  }),
}));

describe('main', () => {
  it('enables the compile cache before it loads and runs the CI commands', async () => {
    await import('./main.ts');
    expect(calls).toEqual(['enableCompileCache', 'start']);
  });
});
