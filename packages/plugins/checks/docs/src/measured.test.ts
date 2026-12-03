import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { docs } from './index.ts';

const fn = (exported: boolean, documented: boolean) => ({ name: 'f', exported, documented });
const file = (path: string, code: number, comment: number, functions: ReturnType<typeof fn>[]) => ({
  path,
  language: 'typescript',
  lines: code + comment,
  code,
  comment,
  blank: 0,
  functions,
});

async function values(tools: ToolSource) {
  const report = await runCheck({ modules: [docs], fs: memoryFs({}), facts: noFacts, tools });
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return Object.fromEntries(
    indicators
      .filter((indicator) => indicator.unit !== 'signals')
      .map((indicator) => [indicator.id, [indicator.value, indicator.direction, indicator.status]]),
  );
}

describe('docs raw values', () => {
  it('measures comment density and doc coverage of exported functions outside tests', async () => {
    const engine = JSON.stringify({
      schema: 2,
      files: [
        file('src/a.ts', 90, 10, [fn(true, true), fn(true, false), fn(false, true)]),
        file('src/b.ts', 45, 5, [fn(true, true)]),
        file('src/a.test.ts', 0, 900, [fn(true, false)]),
      ],
    });
    expect(await values(toolsOf({ 'tolva-metrics': engine }))).toEqual({
      'docs/comment-density': [10, 'up', 'ok'],
      'docs/doc-coverage': [66.67, 'up', 'ok'],
    });
  });

  it('has no doc coverage without exported functions and no values without the engine', async () => {
    const engine = JSON.stringify({
      schema: 2,
      files: [file('src/a.ts', 3, 1, [fn(false, false)])],
    });
    expect(await values(toolsOf({ 'tolva-metrics': engine }))).toEqual({
      'docs/comment-density': [25, 'up', 'ok'],
    });
    expect(await values(toolsOf({}))).toEqual({});
  });
});
