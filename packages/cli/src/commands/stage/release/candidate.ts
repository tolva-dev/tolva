import { releaseNotes, withChangelog, type ReleaseProse } from '@tolva/core';
import { commitAuthor, type ForgeView } from '@tolva/forge';
import { commitFiles } from '@tolva/runtime/git/git-commit.ts';
import { gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { remoteBranch } from '@tolva/runtime/git/remote-branch.ts';
import type { Proposal } from '@tolva/runtime/writer/proposal.ts';
import { releaseBranch } from '@tolva/runtime/stage/release-branch.ts';
import { bumpedManifests } from './manifests.ts';
import type { CandidatePlan } from './plan.ts';

export interface CandidateWhere {
  root: string;
  base: string;
  changelog: string;
  /** The day the release is cut, as `YYYY-MM-DD`. */
  date: string;
}

/** The commit with the bumped manifests and the changelog, proposed from the release branch. */
export async function candidateProposal(
  forge: ForgeView,
  plan: CandidatePlan,
  prose: ReleaseProse | undefined,
  where: CandidateWhere,
): Promise<Proposal> {
  const notes = releaseNotes(plan.entries, prose);
  const existing = await gitOrUndefined(where.root, ['show', `${plan.head}:${where.changelog}`]);
  const changelog = withChangelog(existing, `${plan.version} (${where.date})`, notes);
  const files = [
    ...bumpedManifests(plan.manifests, plan.version),
    { path: where.changelog, content: changelog },
  ];
  const title = `chore(release): ${plan.tag}`;
  const commit = await commitFiles(
    where.root,
    plan.head,
    files,
    title,
    commitAuthor(forge.identity),
  );
  const remote = await remoteBranch(where.root, releaseBranch);
  const { version, since } = plan;
  return {
    ...{ branch: releaseBranch, commit, remote, base: where.base, title },
    body: candidateBody(plan, notes),
    workType: 'release',
    release: { version, ...(since && { since }) },
  };
}

/** The pull request body: the version and why, the notes, and how the release goes out. */
export function candidateBody(plan: CandidatePlan, notes: string): string {
  const why = plan.reasons.length > 0 ? `: ${plan.reasons.join(', ')}` : '';
  const since = plan.since ? ` since \`${plan.since}\`` : '';
  return [
    `Release **${plan.tag}** (${plan.bump}${why})${since}.`,
    '',
    notes,
    '',
    '---',
    `Verify compares this candidate with ${plan.since ? `\`${plan.since}\`` : 'nothing (a first release)'} and asks for the \`release\` decision. Approve with \`/tolva accept\` here; Land then merges it, and tolva tags \`${plan.tag}\` and publishes the forge release with these notes. Packages are published by the repository's CI on the tag.`,
  ].join('\n');
}
