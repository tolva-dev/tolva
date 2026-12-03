import { describe, expect, it } from 'vitest';
import { parseCodeHistory, tolvaHistoryTool, type CodeHistory } from './code-history.ts';
import { tolvaMetricsTool } from './code-metrics.ts';
import { hotspotsAt, productHistory } from './history-values.ts';
import { toolsOf } from './testing/tools.ts';

const hotspot = (rank: number, path: string) => ({
  rank,
  path,
  complexity: 9,
  commits: 3,
  score: 50,
});
const file = (path: string) => ({
  path,
  commits: 3,
  added: 9,
  removed: 1,
  authors: 2,
  ownership: 66.67,
  firstCommit: 1,
  lastCommit: 2,
});
const history: CodeHistory = {
  head: 'abc',
  headTime: 100,
  days: 180,
  since: 0,
  commits: 4,
  authors: 2,
  files: [file('src/a.ts'), file('src/a.test.ts'), file('dist/a.js')],
  couplings: [{ paths: ['src/a.test.ts', 'src/a.ts'], commits: 3, support: 75, confidence: 100 }],
  hotspots: [hotspot(1, 'src/a.test.ts'), hotspot(2, 'src/a.ts')],
};
const report = JSON.stringify({ schema: 1, ...history });

describe('tolvaHistoryTool', () => {
  it('is the engine at its pin, reading the repository at the commit', () => {
    expect(tolvaHistoryTool).toMatchObject({
      name: 'tolva-metrics',
      version: tolvaMetricsTool.version,
    });
    expect(tolvaHistoryTool.run).toEqual([
      'history',
      '--root',
      '{repository}',
      '--rev',
      '{revision}',
    ]);
  });
});

describe('parseCodeHistory', () => {
  it('reads a schema 1 report', () => {
    expect(parseCodeHistory(report)).toEqual(history);
  });

  it('rejects another schema', () => {
    expect(() => parseCodeHistory('{"schema":2}')).toThrow(
      'tolva-metrics history schema 2 is not 1',
    );
  });
});

describe('productHistory', () => {
  it('leaves out test and generated files, keeping the ranks', () => {
    const product = productHistory(history, []);
    expect(product.files.map((each) => each.path)).toEqual(['src/a.ts']);
    expect(product.couplings).toEqual([]);
    expect(product.hotspots).toEqual([hotspot(2, 'src/a.ts')]);
  });
});

describe('hotspotsAt', () => {
  it('runs the history subcommand and keeps product files', async () => {
    const tools = toolsOf({ 'tolva-metrics': '{}', 'tolva-metrics history': report });
    expect(await hotspotsAt(tools)).toEqual([hotspot(2, 'src/a.ts')]);
  });

  it('is empty without the engine or with output it cannot read', async () => {
    expect(await hotspotsAt(toolsOf({}))).toEqual([]);
    expect(await hotspotsAt(toolsOf({ 'tolva-metrics': 'not json' }))).toEqual([]);
  });
});
