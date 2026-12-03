import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { metrics } from './index.ts';

const file = (path: string, code: number, assertions?: number) => ({
  path,
  language: 'typescript',
  lines: code,
  code,
  comment: 0,
  blank: 0,
  functions: [],
  ...(assertions !== undefined && { assertions }),
});
const engine = (files: ReturnType<typeof file>[]) =>
  toolsOf({ 'tolva-metrics': JSON.stringify({ schema: 2, files }) });

async function values(tools: ToolSource, ecosystems: Ecosystem[] = []) {
  const run = { modules: [metrics], fs: memoryFs({}), facts: noFacts, tools, ecosystems };
  const report = await runCheck(run);
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return Object.fromEntries(
    indicators
      .filter((i) => i.id.startsWith('tests/'))
      .map((i) => [i.id, [i.value, i.unit, i.direction]]),
  );
}

describe('test raw values', () => {
  it('reads test lines per product line and assertions per 100 test lines', async () => {
    const files = [
      file('src/a.ts', 300, 2),
      file('src/b.ts', 100),
      file('src/a.test.ts', 150, 9),
      file('tests/b.ts', 50, 3),
      file('dist/a.test.ts', 900, 90),
    ];
    expect(await values(engine(files))).toEqual({
      'tests/test-ratio': [0.5, 'ratio', 'up'],
      'tests/assertion-density': [6, 'per 100 lines', 'up'],
    });
  });

  it('reads the ecosystems’ test paths', async () => {
    const swift: Ecosystem = { id: 'swift', testFiles: [/Tests?\.swift$/] };
    const files = [file('Sources/A.swift', 100), file('Sources/ATests.swift', 25, 1)];
    expect(await values(engine(files), [swift])).toEqual({
      'tests/test-ratio': [0.25, 'ratio', 'up'],
      'tests/assertion-density': [4, 'per 100 lines', 'up'],
    });
  });

  it('has no ratio without product code, no density without tests, nothing without the engine', async () => {
    expect(await values(engine([file('src/a.test.ts', 10, 1)]))).toEqual({
      'tests/assertion-density': [10, 'per 100 lines', 'up'],
    });
    expect(await values(engine([file('src/a.ts', 10)]))).toEqual({
      'tests/test-ratio': [0, 'ratio', 'up'],
    });
    expect(await values(toolsOf({}))).toEqual({});
  });
});
