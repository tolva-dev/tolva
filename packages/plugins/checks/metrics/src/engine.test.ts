import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { metrics } from './index.ts';

const toy: Ecosystem = { id: 'toy', sourceExtensions: ['ts', 'sh'] };
const lines = (n: number) => 'x\n'.repeat(n);
const measured = (path: string, total: number, code: number) => ({
  path,
  language: 'typescript',
  lines: total,
  code,
  comment: 0,
  blank: total - code,
  functions: [],
});
const engine = JSON.stringify({
  schema: 2,
  files: [
    measured('src/a.ts', 450, 300),
    measured('src/b.ts', 20, 15),
    measured('src/a.test.ts', 900, 800),
  ],
});
const files = {
  'src/a.ts': lines(10),
  'src/b.ts': lines(20),
  'src/a.test.ts': lines(900),
  'run.sh': lines(401),
};

async function check(tools: ToolSource) {
  const report = await runCheck({
    modules: [metrics],
    fs: memoryFs(files),
    facts: noFacts,
    ecosystems: [toy],
    tools,
  });
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return {
    signals: indicators.flatMap((i) => i.signals.map((s) => [s.location?.path, s.value.lines])),
    values: indicators.filter((i) => i.unit !== 'signals').map((i) => [i.id, i.value, i.unit]),
  };
}

describe('metrics module with tolva-metrics', () => {
  it('reads line counts from the engine and counts the files it does not measure', async () => {
    expect((await check(toolsOf({ 'tolva-metrics': engine }))).signals).toEqual([
      ['run.sh', 401],
      ['src/a.ts', 450],
    ]);
  });

  it('records code lines and files of non-test sources as raw values', async () => {
    expect((await check(toolsOf({ 'tolva-metrics': engine }))).values).toEqual([
      ['metrics/code-lines', 315, 'lines'],
      ['metrics/files', 2, 'files'],
      ['metrics/halstead-volume-total', 0, 'bits'],
      ['tests/test-ratio', 2.54, 'ratio'],
      ['tests/assertion-density', 0, 'per 100 lines'],
    ]);
  });

  it('counts lines itself and has no raw values without the engine', async () => {
    expect(await check(toolsOf({}))).toEqual({ signals: [['run.sh', 401]], values: [] });
  });
});
