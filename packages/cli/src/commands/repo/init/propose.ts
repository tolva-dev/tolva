import { writeEffect, type Effect } from '@tolva/core';
import { commitAuthor, type PullRequest } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { commitFiles, type FileChange } from '../../../runtime/git/git-commit.ts';
import { remoteBranch } from '../../../runtime/git/remote-branch.ts';
import type { WriteAccess } from '../../../runtime/writer/access.ts';
import { plannedProposal, proposalWrites, proposedBy } from '../../../runtime/writer/proposal.ts';

export interface InitProposal {
  /** The default branch commit the files were planned against. */
  base: string;
  defaultBranch: string;
  branch: string;
  title: string;
  body: string;
  changes: FileChange[];
}

export interface Proposed {
  pullRequest?: PullRequest;
  effects: Effect[];
}

/** Commits the changes on the base and opens them through the writer; a dry run only plans it. */
export async function proposeInit(
  context: CommandContext,
  access: WriteAccess,
  { base, defaultBranch, branch, title, body, changes }: InitProposal,
): Promise<Proposed> {
  if (context.dryRun) return { effects: [commitEffect(branch, false), ...plannedProposal(branch)] };
  const author = commitAuthor(access.view.identity);
  const commit = await commitFiles(context.cwd, base, changes, title, author);
  const remote = await remoteBranch(context.cwd, branch);
  const proposal = { branch, commit, remote, base: defaultBranch, title, body };
  const records = await access.writer.write(proposalWrites(proposal, { command: 'repo:init' }));
  const proposed = proposedBy(records);
  const effects = [commitEffect(branch, true, commit), ...records.map(writeEffect)];
  if (proposed.outcome !== 'opened') throw new CliError(`${branch}: ${proposed.reason}`);
  return { pullRequest: { number: proposed.number, url: proposed.url }, effects };
}

function commitEffect(branch: string, applied: boolean, commit?: string): Effect {
  return { kind: 'commit', target: branch, applied, ...(commit && { ref: commit }) };
}
