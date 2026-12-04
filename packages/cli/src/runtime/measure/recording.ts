import type { ToolOutput, ToolRequirement, ToolSource } from '@tolva/core';
import { invocationKey } from '../tools/cache.ts';

/** One tool run a measurement made: the invocation as a module declared it, and how long it took. */
export interface RecordedRun {
  tool: ToolRequirement;
  output: ToolOutput;
  durationMs: number;
}

/** A tool source that keeps every successful run by invocation, for the measurement bundle. */
export function recordingTools(inner: ToolSource): {
  tools: ToolSource;
  runs(): RecordedRun[];
} {
  const runs = new Map<string, RecordedRun>();
  const run = async (tool: ToolRequirement) => {
    const started = performance.now();
    const output = await inner.run(tool);
    const key = invocationKey(tool);
    if (!runs.has(key)) runs.set(key, { tool, output, durationMs: performance.now() - started });
    return output;
  };
  return { tools: { ...inner, run }, runs: () => [...runs.values()] };
}
