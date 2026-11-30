import type { FileSystem } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { featureViews, type FeatureView } from '../views.ts';

export function featureShowCommand(fileSystem: (root: string) => FileSystem = nodeFileSystem) {
  const command: Command<FeatureView> = {
    name: 'feature:show',
    aliases: [],
    scope: 'read',
    summary: 'Show one feature with its claims and evidence',
    options: {},
    async run(context) {
      const id = context.positionals[0];
      const feature = (await featureViews(context, fileSystem(context.cwd))).find(
        (f) => f.id === id,
      );
      if (!feature) throw new CliError(`no feature "${id ?? ''}"; run tolva feature:list`);
      return { result: feature, effects: [], exitCode: exitCodes.ok };
    },
    render: renderFeature,
  };
  return command;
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
