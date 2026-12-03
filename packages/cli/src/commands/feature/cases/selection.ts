import type { EventReader, FileSystem } from '@tolva/core';
import type { ForgeView, PullRequestDetails } from '@tolva/forge';
import { uncoveredFeatures, type UncoveredFeature } from './coverage.ts';
import { isProposed, proposedFeatures } from './proposed.ts';
import { touchedBy } from './touched.ts';

export interface DraftSelection {
  features: UncoveredFeature[];
  /** Whether an open claim cases pull request already proposes for the feature. */
  covered: (feature: string) => boolean;
}

/**
 * The features to draft for: those with uncovered claims on the default branch that no open claim
 * cases pull request proposes yet and, for a pull request, that its change touches. With
 * `proposing`, the open proposals are read even when no claim is uncovered.
 */
export async function draftSelection(
  forge: ForgeView,
  where: { fs: FileSystem; read: EventReader; repo: string },
  details: PullRequestDetails | undefined,
  proposing: boolean,
): Promise<DraftSelection> {
  const uncovered = await uncoveredFeatures(where.fs);
  if (uncovered.length === 0 && !proposing) return { features: [], covered: () => true };
  const proposed = await proposedFeatures(forge, where.read, where.repo);
  const covered = (feature: string) => isProposed(proposed, feature);
  const open = uncovered.filter(({ feature }) => !covered(feature.id));
  if (details === undefined || open.length === 0) return { features: open, covered };
  const files = await forge.changedFiles(details.number);
  return { features: touchedBy(open, { ...details, files }), covered };
}
