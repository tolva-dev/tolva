import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { complexity, parseLizardCsv } from './index.ts';
import { csvFields } from './lizard.ts';
import { engineReport } from './engine.fixtures.ts';

const row = (nloc: number, ccn: number, path: string, name: string, start = 1) =>
  `${nloc},${ccn},20,2,${nloc + 2},"${name}@${start}-${start + nloc}@${path}","${path}","${name}","${name}( a , b )",${start},${start + nloc}`;

const csv = [
  row(90, 3, 'src/long.py', 'load'),
  row(20, 16, 'src/branchy.ts', 'route', 10),
  row(10, 2, 'src/ok.go', 'small'),
  row(200, 40, 'src/app.test.ts', 'suite'),
].join('\n');

async function check(tools: ToolSource, config?: Record<string, unknown>) {
  return runCheck({
    modules: [complexity],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['python'] },
    tools,
    ...(config && { config: { complexity: config } }),
  });
}

const messages = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals.map((s) => s.message)));

describe('complexity module', () => {
  it('reports complex and long functions outside tests', async () => {
    const report = await check(toolsOf({ lizard: csv }));
    expect(messages(report)).toEqual([
      'route: complexity 16, over the budget of 15',
      'load: 90 lines of code, over the budget of 80',
    ]);
  });

  it('takes the budgets from the module config', async () => {
    const report = await check(toolsOf({ lizard: csv }), { maxCcn: 2, maxLength: 200 });
    expect(messages(report)).toEqual([
      'route: complexity 16, over the budget of 2',
      'load: complexity 3, over the budget of 2',
    ]);
  });

  it('notes the engine as skipped when lizard measures instead', async () => {
    const report = await check(toolsOf({ lizard: csv }));
    expect(report.modules[0]?.skippedProviders).toEqual([
      { id: 'tolva-metrics', reason: 'tolva-metrics 0.10.0 is not installed' },
    ]);
  });

  it('prefers the engine and leaves lizard out when both are installed', async () => {
    const engine = engineReport('src/branchy.ts', { name: 'route', cyclomatic: 20, nloc: 5 });
    const report = await check(toolsOf({ 'tolva-metrics': engine, lizard: csv }));
    expect(report.modules).toEqual([{ id: 'complexity', status: 'ran' }]);
    expect(messages(report)).toEqual(['route: complexity 20, over the budget of 15']);
  });

  it('is skipped with both reasons when neither tool is installed', async () => {
    const report = await check(toolsOf({}));
    expect(report.modules).toEqual([
      {
        id: 'complexity',
        status: 'skipped',
        reason: 'tolva-metrics 0.10.0 is not installed; lizard 1.26.1 is not installed',
      },
    ]);
  });

  it('does not apply to a repository without a known language', () => {
    expect(complexity.appliesTo(noFacts)).toBe(false);
  });
});

describe('parseLizardCsv', () => {
  it('reads rows and skips a header or noise', () => {
    const text = `NLOC,CCN,token,PARAM,length,location,file,function,long_name,start,end\n${row(6, 3, './a.py', 'f')}\nwarning\n`;
    expect(parseLizardCsv(text)).toEqual([
      { path: 'a.py', name: 'f', startLine: 1, endLine: 7, nloc: 6, ccn: 3, parameters: 2 },
    ]);
  });

  it.each([
    ['a,b,c', ['a', 'b', 'c']],
    ['"x, y",2', ['x, y', '2']],
    ['"say ""hi""",', ['say "hi"', '']],
    ['', []],
  ])('splits %s', (line, expected) => {
    expect(csvFields(line)).toEqual(expected);
  });
});
