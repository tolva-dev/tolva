import { describe, expect, it } from 'vitest';
import { engineReport } from './smells.fixtures.ts';
import { valuesOf } from './run.fixtures.ts';

describe('smells raw values', () => {
  it('counts each smell kind in non-test, non-generated files', async () => {
    const engine = engineReport(
      {
        path: 'src/a.ts',
        smells: [
          { kind: 'magic-number', function: 'f' },
          { kind: 'magic-number', function: 'g' },
          { kind: 'empty-catch', function: 'f' },
          { kind: 'dynamic-eval', function: 'f', name: 'eval' },
          { kind: 'flag-param', function: 'f', name: 'force' },
        ],
      },
      { path: 'src/a.test.ts', smells: [{ kind: 'magic-number' }] },
      { path: 'dist/a.js', smells: [{ kind: 'magic-number' }] },
    );
    expect(await valuesOf(engine)).toMatchObject({
      'smells/magic-numbers': 2,
      'smells/empty-catch': 1,
      'smells/catch-all': 0,
      'smells/flag-params': 1,
      'smells/god-files': 0,
      'security/dynamic-eval': 1,
      'security/dynamic-import': 0,
    });
  });

  it('has no values where the engine did not run', async () => {
    const values = await valuesOf(undefined);
    expect(values['smells/magic-numbers']).toBeUndefined();
    expect(values['tests/skipped']).toBeUndefined();
  });

  it('counts god files over the budgets of modules.smells', async () => {
    const functions = Array.from({ length: 4 }, (_, index) => ({
      name: `f${index}`,
      exported: true,
    }));
    const engine = engineReport({ path: 'src/big.ts', functions });
    expect((await valuesOf(engine))['smells/god-files']).toBe(0);
    const tight = await valuesOf(engine, { config: { maxExports: 3 } });
    expect(tight['smells/god-files']).toBe(1);
  });
});
