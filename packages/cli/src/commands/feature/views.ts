import {
  evidenceByFeature,
  readEvidence,
  readFeatures,
  type Feature,
  type FeatureEvidence,
  type FileSystem,
} from '@tolva/core';

export interface FeatureView extends Feature {
  evidence: FeatureEvidence[];
}

export async function featureViews(fs: FileSystem): Promise<FeatureView[]> {
  const [features, evidence] = await Promise.all([readFeatures(fs), readEvidence(fs)]);
  const byFeature = evidenceByFeature(evidence);
  return features.map((feature) => ({ ...feature, evidence: byFeature.get(feature.id) ?? [] }));
}
