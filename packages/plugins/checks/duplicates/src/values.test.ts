import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { compared, engineReport, group } from './engine.fixtures.ts';
import { duplicates } from './index.ts';

const engine = engineReport(
  [
    group(['src/a.ts', 1, 10], ['src/b.ts', 21, 30]),
    group(['src/a.ts', 6, 15], ['src/a.test.ts', 1, 10]),
    group(['src/c.test.ts', 1, 10], ['src/d.test.ts', 1, 10]),
    group(['src/a.ts', 40, 42], ['src/b.ts', 40, 42]),
  ],
  [
    compared('src/a.ts', 100),
    compared('src/b.ts', 100),
    compared('src/a.test.ts', 50),
    compared('dist/bundle.ts', 500),
  ],
);

async function values(tools: ToolSource) {
  const report = await runCheck({
    modules: [duplicates],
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

describe('duplicates raw values', () => {
  it('counts the product lines inside reviewed clones once, over the product lines', async () => {
    expect(await values(toolsOf({ 'tolva-metrics': engine }))).toEqual({
      'duplicates/lines': [25, 'lines', 'ok'],
      'duplicates/ratio': [12.5, '%', 'ok'],
    });
  });

  it('has no value where only jscpd measures', async () => {
    const jscpd = { files: { 'jscpd-report.json': '{}' } };
    expect(await values(toolsOf({ jscpd }))).toEqual({});
  });
});
