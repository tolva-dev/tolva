import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem } from '@tolva/core';
import { memoryFs, noFacts, signalsOf } from '@tolva/core/testing';
import { metrics } from './index.ts';

const lines = (n: number) => `${'x\n'.repeat(n)}`;
const toy: Ecosystem = { id: 'toy', sourceExtensions: ['ts', 'rb', 'go'] };

describe('metrics module', () => {
  it('reports source files over 400 lines', async () => {
    const signals = await signalsOf(
      metrics,
      {
        'src/big.ts': lines(401),
        'src/ok.rb': lines(400),
        'README.md': lines(900),
        'src/big.test.ts': lines(900),
        'src/big.toy': lines(900),
      },
      {},
      [toy],
    );
    expect(signals.map((s) => [s.location?.path, s.value.lines])).toEqual([['src/big.ts', 401]]);
  });

  it('takes the budget from the module config', async () => {
    const report = await runCheck({
      modules: [metrics],
      fs: memoryFs({ 'a.go': lines(120) }),
      facts: noFacts,
      ecosystems: [toy],
      config: { metrics: { maxLines: 100 } },
    });
    expect(
      report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)).map((s) => s.message),
    ).toEqual(['120 lines, over the budget of 100']);
  });
});
