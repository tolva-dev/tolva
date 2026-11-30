import {
  evidenceByFeature,
  outputOf,
  readEvidence,
  readFeatures,
  signalOf,
  testFiles,
  type Feature,
  type FeatureEvidence,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
} from '@tolva/core';

export interface FeatureFiles {
  features: Feature[];
  evidence: FeatureEvidence[];
}

export const featureFiles: Provider<FeatureFiles> = {
  id: 'feature-files',
  run: async ({ fs, ecosystems }) => ({
    features: await readFeatures(fs),
    evidence: await readEvidence(fs, testFiles(ecosystems)),
  }),
};

export const invalidFeature: Rule = {
  id: 'features/invalid-feature',
  summary: 'Feature files tolva cannot read: missing id, unknown status, or no claims',
  aspect: 'functional-suitability',
  severity: 'medium',
  uses: [featureFiles.id],
  brief:
    'Repair the feature file so it has an id, a status of proposed, goal, invariant, or retired, and at least one claim. Keep its meaning; do not invent claims the code does not support.',
  detect: (input) =>
    outputOf(input, featureFiles)
      .features.filter((feature) => feature.issues.length > 0)
      .map((feature) =>
        signalOf(invalidFeature, 'features', {
          target: { kind: 'feature', id: feature.id },
          location: { path: feature.path, startLine: 1 },
          message: feature.issues.join('; '),
          key: [feature.path],
          fixable: 'agent',
        }),
      ),
};

export const unbackedInvariant: Rule = {
  id: 'features/unbacked-invariant',
  summary: 'Invariant features that no test claims as evidence with @feature <id>',
  aspect: 'functional-suitability',
  severity: 'medium',
  uses: [featureFiles.id],
  brief:
    'Mark the tests that check the feature’s claims with a `@feature <id>` comment, or add a test when none checks them. Do not change existing assertions.',
  detect: (input) => {
    const { features, evidence } = outputOf(input, featureFiles);
    const backed = evidenceByFeature(evidence);
    return features
      .filter((feature) => feature.status === 'invariant' && !backed.has(feature.id))
      .map((feature) =>
        signalOf(unbackedInvariant, 'features', {
          target: { kind: 'feature', id: feature.id },
          location: { path: feature.path, startLine: 1 },
          message: `No test is annotated with @feature ${feature.id}`,
          key: [feature.id],
          fixable: 'agent',
        }),
      );
  },
};

export const features: Module = {
  id: 'features',
  summary: 'Feature files under .tolva/features and the tests that back their claims',
  appliesTo: () => true,
  providers: [featureFiles],
  rules: [invalidFeature, unbackedInvariant],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-features', modules: [features] };

export default plugin;
