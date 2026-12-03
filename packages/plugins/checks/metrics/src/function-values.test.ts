import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { percentile } from './function-values.ts';
import { metrics } from './index.ts';

const fn = (nloc: number, volume: number, maintainability: number) => ({
  name: 'f',
  nloc,
  halstead: { volume },
  maintainability,
});
const file = (path: string, functions: ReturnType<typeof fn>[]) => ({
  path,
  language: 'typescript',
  lines: 10,
  code: 8,
  comment: 0,
  blank: 2,
  functions,
});

async function values(tools: ToolSource) {
  const report = await runCheck({ modules: [metrics], fs: memoryFs({}), facts: noFacts, tools });
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return Object.fromEntries(
    indicators
      .filter(
        (i) =>
          i.id.startsWith('metrics/') &&
          !['metrics/code-lines', 'metrics/files', 'metrics/long-files'].includes(i.id),
      )
      .map((i) => [i.id, [i.value, i.unit, i.direction]]),
  );
}

describe('function raw values', () => {
  it('reads the length, volume, and maintainability of non-test functions', async () => {
    const lengths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 40];
    const engine = JSON.stringify({
      schema: 2,
      files: [
        file(
          'src/a.ts',
          lengths.map((nloc) => fn(nloc, 10.004, 70)),
        ),
        file('src/b.ts', [fn(3, 0.5, 91)]),
        file('src/a.test.ts', [fn(500, 9000, 0)]),
      ],
    });
    expect(await values(toolsOf({ 'tolva-metrics': engine }))).toEqual({
      'metrics/function-length-p90': [9, 'lines', 'down'],
      'metrics/halstead-volume-total': [100.54, 'bits', 'down'],
      'metrics/maintainability-avg': [71.91, 'index', 'up'],
    });
  });

  it('has no length or maintainability without functions and no values without the engine', async () => {
    const engine = JSON.stringify({ schema: 2, files: [file('src/a.ts', [])] });
    expect(await values(toolsOf({ 'tolva-metrics': engine }))).toEqual({
      'metrics/halstead-volume-total': [0, 'bits', 'down'],
    });
    expect(await values(toolsOf({}))).toEqual({});
  });
});

describe('percentile', () => {
  it.each([
    [[], 0.9, undefined],
    [[5], 0.9, 5],
    [[3, 1, 2], 0.5, 2],
    [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9, 9],
    [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 0.9, 10],
  ])('of %j at %d is %d', (values, rank, expected) => {
    expect(percentile(values, rank)).toBe(expected);
  });
});
