import { featureStatuses, type FileSystem } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { featureViews } from '../../feature/views.ts';
import { defaultBranchRef, repositoryRoot } from '../repository-root.ts';
import { featuresByStatus, type FeaturesByStatus } from './groups.ts';

export interface FeaturesView {
  /** The repository read, or null when none is checked out here. */
  repo: string | null;
  /** The revision the features were read at: the default branch. */
  ref: string | null;
  statuses: FeaturesByStatus;
}

export function featuresCommand(
  fileSystemAt: (root: string, ref: string) => Promise<FileSystem> = gitFileSystem,
): Command<FeaturesView> {
  return {
    name: 'operate:features',
    aliases: [],
    scope: 'read',
    summary: 'Features on the default branch by status, with their claims and evidence',
    options: { repo: { type: 'string' } },
    run: async (ctx) => {
      const repo = typeof ctx.values.repo === 'string' ? ctx.values.repo : undefined;
      const located = await repositoryRoot(ctx, repo);
      if (!located) return view({ repo: repo ?? null, ref: null, statuses: featuresByStatus([]) });
      const ref = await defaultBranchRef(located.root);
      const fs = await fileSystemAt(located.root, ref);
      const views = await featureViews({ ...ctx, cwd: located.root }, fs);
      return view({ repo: located.repo, ref, statuses: featuresByStatus(views) });
    },
    render: renderFeatures,
  };
}

function view(result: FeaturesView) {
  return { result, effects: [], exitCode: exitCodes.ok };
}

function renderFeatures({ repo, ref, statuses }: FeaturesView): string {
  if (ref === null) return `No checkout of ${repo ?? 'a repository'} to read features from.`;
  const lines = featureStatuses.flatMap((status) =>
    statuses[status].map(
      (f) =>
        `${status.padEnd(10)}${f.id.padEnd(28)}${claimsText(f.claims.length, f.passing)}, ${f.evidence} test(s)`,
    ),
  );
  return lines.length === 0 ? `No features in ${repo} at ${ref}.` : lines.join('\n');
}

function claimsText(total: number, passing: number | null): string {
  return passing === null ? `${total} claim(s)` : `${passing}/${total} claim(s) passing`;
}
