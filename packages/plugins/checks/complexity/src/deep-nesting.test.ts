import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { complexity } from './index.ts';
import { engineReport } from './engine.fixtures.ts';

async function signals(tools: ToolSource, config?: Record<string, unknown>) {
  const report = await runCheck({
    modules: [complexity],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['typescript'] },
    tools,
    select: ['complexity/deep-nesting'],
    ...(config && { config: { complexity: config } }),
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

const deep = engineReport('src/deep.ts', { name: 'walk', start: 3, end: 30, nesting: 5 });

describe('complexity/deep-nesting', () => {
  it('reports functions nested deeper than the default budget of 4', async () => {
    const [signal, ...rest] = await signals(toolsOf({ 'tolva-metrics': deep }));
    expect(rest).toEqual([]);
    expect(signal).toMatchObject({
      message: 'walk: nesting depth 5, over the budget of 4',
      location: { path: 'src/deep.ts', startLine: 3, endLine: 30 },
      value: { function: 'walk', nesting: 5, max: 4 },
    });
  });

  it('takes the budget from modules.complexity.maxNesting', async () => {
    expect(await signals(toolsOf({ 'tolva-metrics': deep }), { maxNesting: 5 })).toEqual([]);
  });

  it('keeps the fingerprint of complexity/complex-function: path and name', async () => {
    const moved = engineReport('src/deep.ts', { name: 'walk', start: 40, end: 70, nesting: 6 });
    const [before] = await signals(toolsOf({ 'tolva-metrics': deep }));
    const [after] = await signals(toolsOf({ 'tolva-metrics': moved }));
    expect(after?.fingerprint).toBe(before?.fingerprint);
  });

  it('skips tests and has no signals where only lizard measures', async () => {
    const test = engineReport('src/deep.test.ts', { nesting: 9 });
    expect(await signals(toolsOf({ 'tolva-metrics': test }))).toEqual([]);
    expect(await signals(toolsOf({ lizard: '' }))).toEqual([]);
  });
});
