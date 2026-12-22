import { codeHistory, hotspotsAt, type Hotspot, type Module, type ToolSource } from '@tolva/core';

/** The hotspots at the tools' commit, when an active module reads the history; none otherwise. */
export async function hotspotsOf(
  modules: readonly Module[],
  tools: ToolSource,
): Promise<Hotspot[]> {
  const reads = modules.some((module) => module.providers.some((p) => p.id === codeHistory.id));
  return reads ? hotspotsAt(tools) : [];
}
