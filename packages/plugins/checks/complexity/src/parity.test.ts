import { describe, expect, it } from 'vitest';
import { runCheck, type Signal } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { parseCodeMetrics } from '@tolva/plugin';
import { complexity, engineFunctions, parseLizardCsv, type FunctionMetrics } from './index.ts';
import { differences, recorded } from './parity.fixtures.ts';

const { engine, lizard } = recorded();
const documented = (path: string, line: number | undefined) =>
  differences.includes(`${path}:${line}`);

describe('tolva-metrics parity with lizard on the engine fixtures', () => {
  it('measures every function as lizard does, except the documented differences', () => {
    const byKey = (functions: FunctionMetrics[]) =>
      functions
        .filter((fn) => !documented(fn.path, fn.startLine))
        .map((fn) => `${fn.path}:${fn.startLine}:${fn.name} ${JSON.stringify(fn)}`)
        .toSorted();
    const ours = byKey(engineFunctions(parseCodeMetrics(engine)));
    expect(ours).toHaveLength(34);
    expect(ours).toEqual(byKey(parseLizardCsv(lizard)));
  });

  it.each([[{ maxCcn: 2, maxLength: 5 }], [{ maxCcn: 3, maxLength: 8 }]])(
    'reports the same signals and fingerprints at %o',
    async (budgets) => {
      const fromEngine = await signals({ 'tolva-metrics': engine }, budgets);
      expect(fromEngine.length).toBeGreaterThan(0);
      expect(fromEngine).toEqual(await signals({ lizard }, budgets));
    },
  );
});

async function signals(outputs: Record<string, string>, config: Record<string, number>) {
  const report = await runCheck({
    modules: [complexity],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['python'] },
    tools: toolsOf(outputs),
    config: { complexity: config },
  });
  return report.aspects
    .flatMap((aspect) => aspect.indicators.flatMap((indicator) => indicator.signals))
    .filter((signal) => !documented(signal.location?.path ?? '', signal.location?.startLine))
    .map(({ rule, fingerprint, message }: Signal) => ({ rule, fingerprint, message }));
}
