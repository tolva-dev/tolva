import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { jscpdReport } from './jscpd.fixtures.ts';
import { duplicates, parseJscpdReport } from './index.ts';

const jscpdWrote = (report: string) =>
  toolsOf({ jscpd: { files: { 'jscpd-report.json': report } } });

async function check(tools: ToolSource, config?: Record<string, unknown>) {
  return runCheck({
    modules: [duplicates],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['typescript', 'python'] },
    tools,
    ...(config && { config: { duplicates: config } }),
  });
}

const messages = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals.map((s) => s.message)));

const clone = (first: string, second: string) => ({
  format: 'typescript',
  lines: 10,
  tokens: 80,
  fragment: 'x',
  firstFile: { name: first, start: 1, end: 10 },
  secondFile: { name: second, start: 1, end: 10 },
});

describe('duplicates module', () => {
  it('reports each duplicated block pair from the recorded report', async () => {
    const report = await check(jscpdWrote(jscpdReport));
    expect(messages(report)).toEqual([
      'src/a.ts:1-10 duplicates src/b.ts:1-10 (10 lines, 110 tokens)',
      'src/c.py:1-9 duplicates src/c.py:11-19 (9 lines, 69 tokens)',
    ]);
  });

  it('takes the thresholds from the module config, never below the scan floor', async () => {
    expect(messages(await check(jscpdWrote(jscpdReport), { minTokens: 100 }))).toEqual([
      'src/a.ts:1-10 duplicates src/b.ts:1-10 (10 lines, 110 tokens)',
    ]);
    expect(messages(await check(jscpdWrote(jscpdReport), { minLines: 10 }))).toHaveLength(1);
    expect(messages(await check(jscpdWrote(jscpdReport), { minTokens: 1 }))).toHaveLength(2);
  });

  it('leaves out clones in generated code, data, documentation, and only between tests', async () => {
    const text = JSON.stringify({
      duplicates: [
        clone('dist/a.js', 'src/a.ts'),
        { ...clone('a/package.json', 'b/package.json'), format: 'json' },
        clone('docs/api.md', 'src/api.ts'),
        clone('src/a.test.ts', 'src/b.test.ts'),
        clone('src/a.test.ts', 'src/b.ts'),
      ],
    });
    expect(messages(await check(jscpdWrote(text)))).toEqual([
      'src/a.test.ts:1-10 duplicates src/b.ts:1-10 (10 lines, 80 tokens)',
    ]);
  });

  it('keeps the fingerprint when the block moves', async () => {
    const at = (start: number) =>
      JSON.stringify({
        duplicates: [
          { ...clone('a.ts', 'b.ts'), firstFile: { name: 'a.ts', start, end: start + 9 } },
        ],
      });
    const fingerprints = await Promise.all(
      [1, 40].map(
        async (start) =>
          (await check(jscpdWrote(at(start)))).aspects[0]?.indicators[0]?.signals[0]?.fingerprint,
      ),
    );
    expect(fingerprints[0]).toBeDefined();
    expect(fingerprints[0]).toBe(fingerprints[1]);
  });

  it('is skipped when jscpd writes no report', async () => {
    const report = await check(toolsOf({ jscpd: '' }));
    expect(report.modules[0]?.reason).toBe('jscpd failed: jscpd wrote no jscpd-report.json');
  });

  it('is skipped with the reasons when neither tolva-metrics nor jscpd is installed', async () => {
    const report = await check(toolsOf({}));
    expect(report.modules[0]?.reason).toBe(
      'tolva-metrics 0.15.0 is not installed; jscpd 5.4.3 is not installed',
    );
  });
});

describe('parseJscpdReport', () => {
  it('reads both sides of each clone', () => {
    expect(parseJscpdReport(jscpdReport)[1]).toMatchObject({
      format: 'python',
      lines: 9,
      tokens: 69,
      first: { path: 'src/c.py', startLine: 1, endLine: 9 },
      second: { path: 'src/c.py', startLine: 11, endLine: 19 },
    });
  });

  it('reads a report without duplicates', () => {
    expect(parseJscpdReport('{}')).toEqual([]);
  });
});
