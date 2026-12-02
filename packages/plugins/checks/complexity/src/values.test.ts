import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { complexity } from './index.ts';

const file = (path: string, functions: [number, number, number?, number?][]) => ({
  path,
  language: 'typescript',
  lines: 10,
  code: 8,
  comment: 0,
  blank: 2,
  functions: functions.map(([cyclomatic, cognitive, nesting = 0, params = 0], index) => ({
    name: `f${index}`,
    start: index + 1,
    end: index + 1,
    length: 1,
    nloc: 1,
    params,
    cyclomatic,
    cognitive,
    nesting,
  })),
});

const engine = JSON.stringify({
  schema: 2,
  files: [
    file('src/a.ts', [
      [3, 4, 2, 1],
      [7, 9, 3, 4],
    ]),
    file('src/b.ts', [[2, 1]]),
    file('src/a.test.ts', [[40, 50, 9, 9]]),
    file('dist/bundle.ts', [[90, 90, 9, 9]]),
  ],
});

async function values(tools: ToolSource) {
  const report = await runCheck({
    modules: [complexity],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['typescript'] },
    tools,
  });
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return Object.fromEntries(
    indicators
      .filter((indicator) => indicator.unit !== 'signals')
      .map((indicator) => [indicator.id, [indicator.value, indicator.unit, indicator.status]]),
  );
}

describe('complexity raw values', () => {
  it('sums and maxes the engine values of non-test, non-generated functions', async () => {
    expect(await values(toolsOf({ 'tolva-metrics': engine }))).toEqual({
      'complexity/cyclomatic-total': [12, 'cyclomatic', 'ok'],
      'complexity/cyclomatic-max': [7, 'cyclomatic', 'ok'],
      'complexity/cognitive-total': [14, 'cognitive', 'ok'],
      'complexity/nesting-max': [3, 'depth', 'ok'],
      'complexity/params-max': [4, 'parameters', 'ok'],
    });
  });

  it('has no value where only lizard measures', async () => {
    expect(await values(toolsOf({ lizard: '' }))).toEqual({});
  });

  it('breaks the totals down by function, keyed by path and name', async () => {
    const report = await runCheck({
      modules: [complexity],
      fs: memoryFs({}),
      facts: { ...noFacts, languages: ['typescript'] },
      tools: toolsOf({ 'tolva-metrics': engine }),
    });
    const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
    const parts = (id: string) => indicators.find((indicator) => indicator.id === id)?.parts;
    expect(parts('complexity/cyclomatic-total')).toEqual({
      'src/a.ts#f0': 3,
      'src/a.ts#f1': 7,
      'src/b.ts#f0': 2,
    });
    expect(parts('complexity/cognitive-total')).toMatchObject({ 'src/a.ts#f1': 9 });
    expect(parts('complexity/cyclomatic-max')).toBeUndefined();
  });
});
