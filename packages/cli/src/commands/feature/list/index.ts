import type { FileSystem } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { featureViews, type FeatureView } from '../views.ts';

export function featureListCommand(fileSystem: (root: string) => FileSystem = nodeFileSystem) {
  const command: Command<{ features: FeatureView[] }> = {
    name: 'feature:list',
    aliases: [],
    scope: 'read',
    summary: 'List features by status with the tests that back them',
    options: { status: { type: 'string' } },
    async run(context) {
      const all = await featureViews(context, fileSystem(context.cwd));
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
