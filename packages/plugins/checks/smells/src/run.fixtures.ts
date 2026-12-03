import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { smells } from './index.ts';

interface RunOptions {
  select?: string[];
  config?: Record<string, unknown>;
}

async function report(engine: string | undefined, { select, config }: RunOptions = {}) {
  const tools: ToolSource = toolsOf(engine === undefined ? {} : { 'tolva-metrics': engine });
  return runCheck({
    modules: [smells],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['typescript'] },
    tools,
    ...(select && { select }),
    ...(config && { config: { smells: config } }),
  });
}

/** The signals of the selected rules. */
export async function signalsOf(engine: string | undefined, options: RunOptions = {}) {
  const run = await report(engine, options);
  return run.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  );
}

/** The informational values by indicator id. */
export async function valuesOf(engine: string | undefined, options: RunOptions = {}) {
  const run = await report(engine, options);
  const indicators = run.aspects.flatMap((aspect) => aspect.indicators);
  return Object.fromEntries(
    indicators
      .filter((indicator) => indicator.unit !== 'signals')
      .map((indicator) => [indicator.id, indicator.value]),
  );
}
