import type { EventReader } from '@tolva/core';
import type { ForgeView, Issue } from '@tolva/forge';
import { attemptIn } from '../../stage/build/implement-attempts.ts';
import { discussionsDue } from '../../stage/build/due.ts';
import { implementationsDue } from '../../stage/build/implement-due.ts';

/** What the build loop's counts read besides the forge: the run log and the clone's head. */
export interface BuildSources {
  /** The run log: the items' facts and cost estimates, and the implementations already tried. */
  read?: EventReader | undefined;
  /** The default branch commit the refreshed clone is at. */
  readHead?(path: string): Promise<string>;
}

export interface BuildCounts {
  discussions: number;
  implementations: number;
}

/**
 * The build loop's counts for one repository: discussions due a round, and planned issues ready
 * to implement that were not already tried at their current text and the default branch head.
 */
export async function buildCounts(
  where: { slug: string; path: string; wip?: number | undefined },
  forge: ForgeView,
  sources: BuildSources,
): Promise<BuildCounts> {
  const tried = await triedIssues(where, sources);
  const discussions = await discussionsDue(forge);
  const implementations = await implementationsDue(forge, where.wip, tried);
  return { discussions, implementations };
}

async function triedIssues(
  { slug, path }: { slug: string; path: string },
  { read, readHead }: BuildSources,
): Promise<(issue: Issue) => boolean> {
  if (!read || !readHead) return () => false;
  const head = await readHead(path);
  return (issue) => attemptIn(read, slug, issue, head) !== undefined;
}
