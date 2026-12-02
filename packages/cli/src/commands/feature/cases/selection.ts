import type { FileSystem } from '@tolva/core';
import type { ForgeView, PullRequestDetails } from '@tolva/forge';
import { uncoveredFeatures, type UncoveredFeature } from './coverage.ts';
import { isProposed, proposedFeatures } from './proposed.ts';
import { touchedBy } from './touched.ts';

/**
 * The features to draft for: those with uncovered claims on the default branch that no open claim
 * cases pull request proposes yet and, for a pull request, that its change touches.
 */
export async function featuresToDraft(
  forge: ForgeView,
  fs: FileSystem,
  details: PullRequestDetails | undefined,
): Promise<UncoveredFeature[]> {
  const uncovered = await uncoveredFeatures(fs);
  if (uncovered.length === 0) return [];
  const proposed = await proposedFeatures(forge);
  const open = uncovered.filter(({ feature }) => !isProposed(proposed, feature.id));
  if (details === undefined || open.length === 0) return open;
  const files = await forge.changedFiles(details.number);
  return touchedBy(open, { ...details, files });
}
