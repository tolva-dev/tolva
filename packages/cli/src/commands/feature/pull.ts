import { readFeatureFiles, writeEffect, type Effect, type FeatureFile } from '@tolva/core';
import { commitAuthor, type Forge, type PullRequest } from '@tolva/forge';
import type { CommandContext } from '../../runtime/cli/command.ts';
import { CliError } from '../../runtime/cli/errors.ts';
import { defaultPolicy } from '../../runtime/config/policy.ts';
import { commitFiles, type FileChange } from '../../runtime/git/git-commit.ts';
import { gitFileSystem } from '../../runtime/git/git-filesystem.ts';
import { git } from '../../runtime/git/git.ts';
import { remoteBranch } from '../../runtime/git/remote-branch.ts';
import { writeAccess, type WriteAccess } from '../../runtime/writer/access.ts';
import { plannedProposal, proposalWrites, proposedBy } from '../../runtime/writer/proposal.ts';

/** A feature command's view of the default branch: its name, commit, and feature files. */
export interface FeatureBase {
  ctx: CommandContext;
  access: WriteAccess;
  base: string;
  head: string;
  features: FeatureFile[];
}

/** A change to feature files, proposed as a pull request from a branch tolva owns. */
export interface FeaturePull {
  branch: string;
  title: string;
  body: string;
  changes: FileChange[];
}

export interface Opened {
  effects: Effect[];
  pullRequest?: PullRequest;
  /** Why the pull request was not opened: the writer held, refused, or found it stale. */
  reason?: string;
}

/** The default branch's policy, commit, and feature files, read through a writer-only access. */
export async function featureBase(ctx: CommandContext, tolva: Forge): Promise<FeatureBase> {
  const policed = await defaultPolicy(ctx, tolva);
  const access = writeAccess(policed, { tolva });
  const base = await access.view.defaultBranch();
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const head = (await git(ctx.cwd, ['rev-parse', `origin/${base}`])).trim();
  const features = await readFeatureFiles(await gitFileSystem(ctx.cwd, head));
  return { ctx: policed, access, base, head, features };
}

/** Commits the change on the default branch as the forge's identity and opens its pull request. */
export async function openFeaturePull(
  { ctx, access, base, head }: FeatureBase,
  pull: FeaturePull,
  command: string,
): Promise<Opened> {
  const { branch, title, body, changes } = pull;
  if (ctx.dryRun) return { effects: [commitEffect(branch, false), ...plannedProposal(branch)] };
  const commit = await commitFiles(
    ctx.cwd,
    head,
    changes,
    title,
    commitAuthor(access.view.identity),
  );
  const remote = await remoteBranch(ctx.cwd, branch);
  const proposal = { branch, commit, remote, base, title, body };
  const records = await access.writer.write(proposalWrites(proposal, { command }));
  const proposed = proposedBy(records);
  const effects = [commitEffect(branch, true, commit), ...records.map(writeEffect)];
  if (proposed.outcome !== 'opened') return { effects, reason: `${branch}: ${proposed.reason}` };
  return { effects, pullRequest: { number: proposed.number, url: proposed.url } };
}

/** Pure: a feature id as tolva writes one, the same shape as a feature file name. */
export function featureId(value: string | undefined): string {
  if (value && /^[a-z0-9][a-z0-9-]*$/.test(value)) return value;
  throw new CliError(`not a feature id: "${value ?? ''}"; use lowercase letters, digits, and -`);
}

function commitEffect(branch: string, applied: boolean, commit?: string): Effect {
  return { kind: 'commit', target: branch, applied, ...(commit && { ref: commit }) };
}
