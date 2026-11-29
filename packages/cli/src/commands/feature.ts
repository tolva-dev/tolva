import {
  evidenceByFeature,
  readEvidence,
  readFeatures,
  type Feature,
  type FeatureEvidence,
  type FileSystem,
} from '@tolva/core';
import { exitCodes, type Command } from '../command.ts';
import { CliError } from '../errors.ts';
import { nodeFileSystem } from '../filesystem.ts';

export interface FeatureView extends Feature {
  evidence: FeatureEvidence[];
}

export function featureListCommand(fileSystem: (root: string) => FileSystem = nodeFileSystem) {
  const command: Command<{ features: FeatureView[] }> = {
    name: 'feature:list',
    aliases: [],
    scope: 'read',
    summary: 'List features by status with the tests that back them',
    options: { status: { type: 'string' } },
    async run(context) {
      const all = await featureViews(fileSystem(context.cwd));
      const status = context.values.status;
      const features =
        typeof status === 'string' ? all.filter((feature) => feature.status === status) : all;
      return { result: { features }, effects: [], exitCode: exitCodes.ok };
    },
    render: ({ features }) =>
      features.length === 0
        ? 'No features yet; add them under .tolva/features.'
        : features
            .map(
              (f) =>
                `${f.status.padEnd(10)}${f.id.padEnd(28)}${f.claims.length} claim(s), ${f.evidence.length} test(s)`,
            )
            .join('\n'),
  };
  return command;
}

export function featureShowCommand(fileSystem: (root: string) => FileSystem = nodeFileSystem) {
  const command: Command<FeatureView> = {
    name: 'feature:show',
    aliases: [],
    scope: 'read',
    summary: 'Show one feature with its claims and evidence',
    options: {},
    async run(context) {
      const id = context.positionals[0];
      const feature = (await featureViews(fileSystem(context.cwd))).find((f) => f.id === id);
      if (!feature) throw new CliError(`no feature "${id ?? ''}"; run tolva feature:list`);
      return { result: feature, effects: [], exitCode: exitCodes.ok };
    },
    render: renderFeature,
  };
  return command;
}

async function featureViews(fs: FileSystem): Promise<FeatureView[]> {
  const [features, evidence] = await Promise.all([readFeatures(fs), readEvidence(fs)]);
  const byFeature = evidenceByFeature(evidence);
  return features.map((feature) => ({ ...feature, evidence: byFeature.get(feature.id) ?? [] }));
}

function renderFeature(feature: FeatureView): string {
  const claims = feature.claims.map((claim) => `  - ${claim}`);
  const evidence = feature.evidence.map((e) => `  ${e.path}:${e.line}`);
  const issues = feature.issues.map((issue) => `  ${issue}`);
  return [
    `${feature.title} (${feature.id}, ${feature.status})`,
    ...(feature.description ? ['', feature.description] : []),
    '',
    'Claims:',
    ...claims,
    '',
    `Evidence: ${feature.evidence.length === 0 ? 'none' : ''}`.trimEnd(),
    ...evidence,
    ...(issues.length > 0 ? ['', 'Issues:', ...issues] : []),
  ].join('\n');
}
