import { describe, expect, it } from 'vitest';
import { engineReport } from './smells.fixtures.ts';
import { signalsOf } from './run.fixtures.ts';

describe('smells/swallowed-exception', () => {
  const select = ['smells/swallowed-exception'];

  it('reports each function with an empty handler once, fingerprinted by path and function', async () => {
    const engine = engineReport({
      path: 'src/a.ts',
      smells: [
        { kind: 'empty-catch', function: 'load', line: 9 },
        { kind: 'empty-catch', function: 'load', line: 4 },
        { kind: 'empty-catch', line: 20 },
      ],
    });
    const signals = await signalsOf(engine, { select });
    expect(signals.map((signal) => signal.message)).toEqual([
      'load: 2 empty exception handlers',
      '(top level): 1 empty exception handler',
    ]);
    expect(signals[0]).toMatchObject({ location: { path: 'src/a.ts', startLine: 4 } });
    const moved = engineReport({
      path: 'src/a.ts',
      smells: [{ kind: 'empty-catch', function: 'load', line: 40 }],
    });
    const [after] = await signalsOf(moved, { select });
    expect(after?.fingerprint).toBe(signals[0]?.fingerprint);
  });

  it('skips test files', async () => {
    const engine = engineReport({ path: 'src/a.test.ts', smells: [{ kind: 'empty-catch' }] });
    expect(await signalsOf(engine, { select })).toEqual([]);
  });
});

describe('smells/flag-arguments', () => {
  const select = ['smells/flag-arguments'];
  const flags = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      kind: 'flag-param' as const,
      function: 'render',
      name: `f${index}`,
    }));

  it('reports functions over the default budget of 2 flags', async () => {
    expect(
      await signalsOf(engineReport({ path: 'src/a.ts', smells: flags(2) }), { select }),
    ).toEqual([]);
    const [signal] = await signalsOf(engineReport({ path: 'src/a.ts', smells: flags(3) }), {
      select,
    });
    expect(signal?.message).toBe(
      'render: 3 boolean flag parameters (f0, f1, f2), over the budget of 2',
    );
  });

  it('takes the budget from modules.smells.maxFlagParams', async () => {
    const engine = engineReport({ path: 'src/a.ts', smells: flags(3) });
    expect(await signalsOf(engine, { select, config: { maxFlagParams: 3 } })).toEqual([]);
  });
});

describe('security/eval-call', () => {
  it('reports every function running dynamic code, naming the callees', async () => {
    const engine = engineReport({
      path: 'src/a.ts',
      smells: [
        { kind: 'dynamic-eval', function: 'run', name: 'eval' },
        { kind: 'dynamic-eval', function: 'run', name: 'eval' },
        { kind: 'dynamic-import', function: 'load', name: 'require' },
      ],
    });
    const signals = await signalsOf(engine, { select: ['security/eval-call'] });
    expect(signals.map((signal) => [signal.message, signal.severity])).toEqual([
      ['run: runs dynamic code with eval', 'medium'],
    ]);
  });
});

describe('smells/god-file', () => {
  it('reports files over the named function budget, leaving anonymous functions out', async () => {
    const named = Array.from({ length: 3 }, (_, index) => ({ name: `f${index}`, exported: false }));
    const anonymous = Array.from({ length: 5 }, () => ({ name: '(anonymous)', exported: false }));
    const engine = engineReport({ path: 'src/big.ts', functions: [...named, ...anonymous] });
    const select = ['smells/god-file'];
    expect(await signalsOf(engine, { select, config: { maxFunctions: 3 } })).toEqual([]);
    const [signal] = await signalsOf(engine, { select, config: { maxFunctions: 2 } });
    expect(signal).toMatchObject({
      message: '3 named and 0 exported functions, over the budget of 2 and 30',
      target: { kind: 'file', id: 'src/big.ts' },
    });
  });
});
