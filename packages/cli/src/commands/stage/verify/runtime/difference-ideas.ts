import {
  differenceIdeas,
  ideaLabel,
  type DifferenceSource,
  type DifferentialResult,
  type WriteSource,
} from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { planIssues } from '../../../../runtime/issues/issues.ts';
import type { WriteAccess } from '../../../../runtime/writer/access.ts';
import type { Written } from '../../../../runtime/writer/writer.ts';

/** New ideas one run may open; the rest wait for a later run with the same difference. */
const maxNew = 3;

/**
 * Files each changed result as a Build idea when the base branch sets
 * `verify.runtime.fileDifferences`: one open idea per difference, found again by its fingerprint.
 */
export async function fileDifferences(
  ctx: Pick<CommandContext, 'config'>,
  { view, writer }: WriteAccess,
  results: readonly DifferentialResult[],
  from: { source: DifferenceSource; write: WriteSource },
): Promise<Written[]> {
  if (ctx.config.repo?.verify?.runtime?.fileDifferences !== true) return [];
  const ideas = differenceIdeas(results, from.source);
  if (ideas.length === 0) return [];
  const drafts = ideas.map((idea) => ({ ...idea, labels: [ideaLabel] }));
  const steps = planIssues(await view.openIssues(ideaLabel), drafts, { maxNew }, from.write);
  return writer.write(steps.flatMap((step) => (step.write ? [step.write] : [])));
}
