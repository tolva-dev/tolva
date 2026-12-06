import type { ToolRequirement, ToolSource } from '@tolva/core';

/** Whether a tool could run when a report was measured, as the report's stored entry keeps it. */
export interface ToolState {
  tool: ToolRequirement;
  missing: boolean;
}

export interface RecordedTools {
  tools: ToolSource;
  /** Every tool asked about so far, with whether it could run. */
  states(): ToolState[];
  /** Whether a tool run failed, such as by timing out; a report with one is not kept. */
  failed(): boolean;
}

/** The tool source, recording which tools it was asked about and whether any run failed. */
export function recordedTools(inner: ToolSource): RecordedTools {
  const asked = new Map<string, ToolState>();
  let failed = false;
  const tools: ToolSource = {
    ...inner,
    missing: async (tool) => {
      const reason = await inner.missing(tool);
      asked.set(JSON.stringify(tool), { tool, missing: reason !== undefined });
      return reason;
    },
    run: (tool) =>
      inner.run(tool).catch((error: unknown) => {
        failed = true;
        throw error;
      }),
  };
  return { tools, states: () => [...asked.values()], failed: () => failed };
}

/** Whether every tool still could, or still could not, run as when the states were recorded. */
export async function sameToolStates(tools: ToolSource, states: readonly ToolState[]) {
  const now = await Promise.all(states.map(({ tool }) => tools.missing(tool)));
  return states.every((state, index) => state.missing === (now[index] !== undefined));
}
