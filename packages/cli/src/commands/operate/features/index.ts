import { featureStatuses, type FileSystem } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import { featureViews } from '../../feature/views.ts';
import { defaultBranchRef, repositoryRoot } from '../repository-root.ts';
import { featuresByStatus, type FeaturesByStatus } from './groups.ts';
import { claimResultsOf } from './results.ts';

export interface FeaturesView {
  /** The repository read, or null when none is checked out here. */
  repo: string | null;
  /** The revision the features were read at: the default branch. */
  ref: string | null;
  statuses: FeaturesByStatus;
}

/** The most `claim/result` events one call reads. */
const eventLimit = 20_000;

export function featuresCommand(
  fileSystemAt: (root: string, ref: string) => Promise<FileSystem> = gitFileSystem,
  openLog: RunLogOpener = openDefaultRunLog,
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
      const results = claimResultsOf(views, claimEvents(ctx, openLog, located.repo));
      return view({ repo: located.repo, ref, statuses: featuresByStatus(views, results) });
    },
    render: renderFeatures,
  };
}

function claimEvents(ctx: CommandContext, openLog: RunLogOpener, repo: string) {
  const log = openLog(ctx.env, ctx.home);
  try {
    return log.query({ repo, kind: 'claim/result', subject: 'repository', limit: eventLimit });
  } finally {
    log.close();
  }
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
