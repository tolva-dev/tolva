import { describe, expect, it } from 'vitest';
import { engineReport } from './smells.fixtures.ts';
import { signalsOf, valuesOf } from './run.fixtures.ts';

describe('test smells', () => {
  const engine = engineReport(
    {
      path: 'src/a.test.ts',
      tests: [
        { name: 'a > adds', assertions: 0 },
        { name: 'a > skips', assertions: 0, skipped: true },
        { name: 'a > waits', sleeps: 2, conditionals: 1 },
        { name: 'a > only', focused: true, start: 10, end: 130 },
      ],
    },
    { path: 'src/lib.rs', language: 'rust', tests: [{ name: 'tests::parses', assertions: 0 }] },
    {
      path: 'src/helper.py',
      language: 'python',
      tests: [{ name: 'test_connection', assertions: 0 }],
    },
    { path: 'tests/fixtures/a.test.ts', tests: [{ name: 'sample', focused: true }] },
  );

  it('counts test cases in test files and Rust files, fixtures left out', async () => {
    expect(await valuesOf(engine)).toMatchObject({
      'tests/no-assertion': 2,
      'tests/skipped': 1,
      'tests/sleep': 1,
      'tests/conditional': 1,
    });
  });

  it('reports focused test cases by path and name', async () => {
    const signals = await signalsOf(engine, { select: ['tests/focused'] });
    expect(signals.map((signal) => [signal.message, signal.location?.path])).toEqual([
      ['a > only: focused, so the rest of its suite is skipped', 'src/a.test.ts'],
    ]);
  });

  it('reports test cases over the line budget of modules.smells.maxTestLength', async () => {
    const [signal, ...rest] = await signalsOf(engine, { select: ['tests/long-test'] });
    expect(rest).toEqual([]);
    expect(signal?.message).toBe('a > only: 121 lines, over the budget of 100');
    expect(
      await signalsOf(engine, { select: ['tests/long-test'], config: { maxTestLength: 200 } }),
    ).toEqual([]);
  });
});
