import {
  evidenceByFeature,
  readEvidence,
  readFeatures,
  testFiles,
  type Feature,
  type FeatureEvidence,
  type FileSystem,
} from '@tolva/core';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';

export interface FeatureView extends Feature {
  evidence: FeatureEvidence[];
}

/** Each feature with the tests that name it; the registered ecosystems say which files are tests. */
export async function featureViews(
  context: CommandContext,
  fs: FileSystem,
): Promise<FeatureView[]> {
  const isTest = testFiles((await loadRegistry(context)).ecosystems);
  const [features, evidence] = await Promise.all([readFeatures(fs), readEvidence(fs, isTest)]);
  const byFeature = evidenceByFeature(evidence);
  return features.map((feature) => ({ ...feature, evidence: byFeature.get(feature.id) ?? [] }));
}
