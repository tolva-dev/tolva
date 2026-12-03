import { readFeatures, type Feature } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { purposePath } from '../../../runtime/config/purpose.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';

/** What every idea is judged against, read from the default branch. */
export interface TriageContext {
  purpose: string;
  /** One line per live feature: id, status, and title. */
  features: string[];
  /** The open ideas, whose titles let the model spot duplicates. */
  ideas: Issue[];
}

/** The purpose file and features at `revision`; empty when the repository has none yet. */
export async function readTriageContext(
  root: string,
  revision: string,
  ideas: readonly Issue[],
): Promise<TriageContext> {
  const fs = await gitFileSystem(root, revision);
  const [purpose, features] = await Promise.all([fs.read(purposePath), readFeatures(fs)]);
  return {
    purpose: purpose?.trim() ?? '',
    features: features.filter((feature) => feature.status !== 'retired').map(featureLine),
    ideas: [...ideas],
  };
}

function featureLine(feature: Feature): string {
  return `${feature.id} (${feature.status}): ${feature.title}`;
}
