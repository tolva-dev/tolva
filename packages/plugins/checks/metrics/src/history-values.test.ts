import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { metrics } from './index.ts';

const file = (path: string, commits: number) => ({
  path,
  commits,
  added: 1,
  removed: 0,
  authors: 1,
  ownership: 100,
  firstCommit: 1,
  lastCommit: 2,
});
const hotspot = (rank: number, path: string, score: number) => ({
  rank,
  path,
  complexity: 4,
  commits: 2,
  score,
});
const history = JSON.stringify({
  schema: 1,
  head: 'abc',
  headTime: 100,
  days: 180,
  since: 0,
  commits: 3,
  authors: 1,
  files: [file('src/a.ts', 2), file('src/b.ts', 1), file('src/a.test.ts', 3)],
  couplings: [],
  hotspots: [hotspot(1, 'src/a.test.ts', 100), hotspot(2, 'src/a.ts', 42.5)],
});

async function values(tools: ToolSource) {
  const report = await runCheck({ modules: [metrics], fs: memoryFs({}), facts: noFacts, tools });
  return report.aspects
    .flatMap((aspect) => aspect.indicators)
    .filter((indicator) =>
      ['metrics/churn-files', 'metrics/hotspot-top-score'].includes(indicator.id),
    )
    .map((indicator) => [indicator.id, indicator.value, indicator.unit]);
}

describe('history values', () => {
  it('records churned files and the top hotspot score of non-test sources', async () => {
    const tools = toolsOf({
      'tolva-metrics': '{"schema":2,"files":[]}',
      'tolva-metrics history': history,
    });
    expect(await values(tools)).toEqual([
      ['metrics/churn-files', 2, 'files'],
      ['metrics/hotspot-top-score', 42.5, 'score'],
    ]);
  });

  it('has no value without the engine', async () => {
    expect(await values(toolsOf({}))).toEqual([]);
  });
});
