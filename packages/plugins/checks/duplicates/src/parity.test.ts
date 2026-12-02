import { describe, expect, it } from 'vitest';
import { runCheck, type Signal } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { duplicates } from './index.ts';
import { differences, recorded } from './parity.fixtures.ts';

const { engine, jscpd } = recorded();

describe('tolva-metrics parity with jscpd on the engine duplicate fixtures', () => {
  it('reports the same blocks with the same fingerprints, except the documented differences', async () => {
    const fromEngine = await signals({ 'tolva-metrics': engine });
    expect(fromEngine).toHaveLength(6);
    expect(fromEngine).toEqual(await signals({ jscpd: { files: { 'jscpd-report.json': jscpd } } }));
  });
});

async function signals(outputs: Parameters<typeof toolsOf>[0]) {
  const report = await runCheck({
    modules: [duplicates],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['typescript'] },
    tools: toolsOf(outputs),
  });
  return report.aspects
    .flatMap((aspect) => aspect.indicators.flatMap((indicator) => indicator.signals))
    .filter((signal) => !differences.includes(signal.location?.path ?? ''))
    .map(({ rule, fingerprint, location }: Signal) => ({ rule, fingerprint, location }));
}
