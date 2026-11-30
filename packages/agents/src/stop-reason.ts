import type { AgentReport } from '@tolva/plugin';

/** Why a report stopped short, for people: its summary followed by its blockers. */
export function stopReason({
  summary,
  blockers,
}: Pick<AgentReport, 'summary' | 'blockers'>): string {
  const listed = blockers.map((blocker) => `${blocker.kind}: ${blocker.detail}`).join('; ');
  return [summary.trim(), ...(listed ? [`Blockers: ${listed}`] : [])].join(' ');
}
