import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { compared, engineReport, group } from './engine.fixtures.ts';
import { jscpdReport } from './jscpd.fixtures.ts';
import { duplicates, engineClones, parseEngineDuplicates } from './index.ts';

async function check(tools: ToolSource, languages = ['typescript']) {
  return runCheck({
    modules: [duplicates],
    fs: memoryFs({}),
    facts: { ...noFacts, languages },
    tools,
  });
}

const signals = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));

const both = (engine: string) =>
  toolsOf({ 'tolva-metrics': engine, jscpd: { files: { 'jscpd-report.json': jscpdReport } } });

describe('duplicates module with tolva-metrics', () => {
  it('reports every copy of a group against its first location', async () => {
    const engine = engineReport([
      { ...group(['src/a.ts', 3, 12], ['src/b.ts', 5, 14]), locations: [] },
      {
        ...group(['src/a.ts', 3, 12], ['src/b.ts', 5, 14]),
        locations: [
          { path: 'src/a.ts', start: 3, end: 12 },
          { path: 'src/b.ts', start: 5, end: 14 },
          { path: 'src/c.ts', start: 1, end: 10 },
        ],
      },
    ]);
    expect(signals(await check(both(engine))).map((signal) => signal.message)).toEqual([
      'src/a.ts:3-12 duplicates src/b.ts:5-14 (10 lines, 80 tokens)',
      'src/a.ts:3-12 duplicates src/c.ts:1-10 (10 lines, 80 tokens)',
    ]);
  });

  it('leaves jscpd on standby while the engine runs', async () => {
    const report = await check(both(engineReport([])));
    expect(report.modules[0]).toEqual({ id: 'duplicates', status: 'ran' });
    expect(signals(report)).toEqual([]);
  });

  it('runs jscpd when the repository has a language the engine has no table for', async () => {
    const report = await check(both(engineReport([])), ['typescript', 'php']);
    expect(signals(report)).toHaveLength(2);
  });

  it('applies the thresholds of the module config to the engine groups', async () => {
    const engine = engineReport([group(['a.ts', 1, 4], ['b.ts', 1, 4], { tokens: 30 })]);
    expect(signals(await check(both(engine)))).toEqual([]);
  });
});

describe('parseEngineDuplicates', () => {
  it('reads the groups and files of a schema 1 report', () => {
    const report = parseEngineDuplicates(engineReport([], [compared('a.ts', 3)]));
    expect(report).toEqual({ groups: [], files: [compared('a.ts', 3)] });
  });

  it('rejects another schema', () => {
    expect(() => parseEngineDuplicates('{"schema":2}')).toThrow(
      'tolva-metrics duplicates schema 2 is not 1',
    );
  });
});

describe('engineClones', () => {
  it('pairs the first location with each copy, carrying the fragment', () => {
    const [clone] = engineClones({ groups: [group(['a.ts', 2, 9], ['b.ts', 4, 11])], files: [] });
    expect(clone).toEqual({
      format: 'typescript',
      lines: 8,
      tokens: 80,
      first: { path: 'a.ts', startLine: 2, endLine: 9 },
      second: { path: 'b.ts', startLine: 4, endLine: 11 },
      fragment: 'a.ts:2',
    });
  });
});
