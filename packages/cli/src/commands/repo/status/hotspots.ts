import type { Hotspot, Module } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { hotspotsOf } from '../../../runtime/tools/hotspots.ts';
import { toolSource } from '../../../runtime/tools/local.ts';

/** How many hotspots `repo:status` lists. */
export const shownHotspots = 5;

export type HotspotReader = (context: CommandContext, modules: Module[]) => Promise<Hotspot[]>;

/** The hottest files at HEAD, through the engine's history; none without it. */
export const headHotspots: HotspotReader = async (context, modules) =>
  (await hotspotsOf(modules, toolSource(context, context.cwd, 'HEAD'))).slice(0, shownHotspots);

/** The hotspots as `repo:status` lists them, or nothing when there are none. */
export function renderHotspots(hotspots: readonly Hotspot[]): string[] {
  if (hotspots.length === 0) return [];
  const rows = hotspots.map(
    (hotspot) =>
      `  ${String(hotspot.rank).padStart(2)}. ${hotspot.path.padEnd(48)} score ${String(hotspot.score).padStart(6)}  complexity ${hotspot.complexity}, ${hotspot.commits} commits`,
  );
  return [['Hotspots (complexity × churn, last 180 days):', ...rows].join('\n')];
}
