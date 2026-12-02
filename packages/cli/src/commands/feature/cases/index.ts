import { writeEffect, type Effect } from '@tolva/core';
import { commitAuthor, slugOf, type Forge } from '@tolva/forge';
import {
  boundAgents,
  pickAgents,
  type AgentPicker,
  type AgentsFor,
} from '../../../runtime/agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { commitFiles } from '../../../runtime/git/git-commit.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { git } from '../../../runtime/git/git.ts';
import { remoteBranch } from '../../../runtime/git/remote-branch.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { writeAccess, type WriteAccess } from '../../../runtime/writer/access.ts';
import { plannedProposal, proposalWrites, proposedBy } from '../../../runtime/writer/proposal.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { draftEvents } from '../../repo/init/draft-event.ts';
import { draftCases, type CasesDraft } from './draft.ts';
import { casesBranch } from './proposed.ts';
import { featuresToDraft } from './selection.ts';
import { draftedFrom, pullOption, type DraftSource } from './source.ts';
import { casesBody, renderCases, type CasesResult } from './render.ts';

export type { CasesResult } from './render.ts';

const title = 'test(features): draft claim cases';
/** The work the drafting calls count against: `agents.budget.daily.kinds.cases`. */
export const casesWork = 'cases';
const stage = casesWork;

export function featureCasesCommand(
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<CasesResult> = {
    name: 'feature:cases',
    aliases: [],
    scope: 'forge',
    summary: 'Draft cases for goal and invariant claims without any, as a pull request',
    options: { pr: { type: 'string' } },
    run: async (context) => {
      const tolva = await forgeFor(context.cwd, context.env);
      const ctx = await defaultPolicy(context, tolva);
      const { agents, forges } = await loadRegistry(ctx);
      return cases(ctx, tolva, boundAgents(agentsFor, agents, forges));
    },
    render: renderCases,
  };
  return command;
}

async function cases(ctx: CommandContext, tolva: Forge, agentsFor: AgentsFor) {
  const access = writeAccess(ctx, { tolva });
  const forge = access.view;
  const number = pullOption(ctx);
  const branch = casesBranch(number);
  const details = number === undefined ? undefined : await forge.pullRequest(number);
  const checked = details ? { pull: details.number, head: details.headSha } : {};
  const open = await forge.findOpenPullRequest(branch);
  const empty = { branch, base: '', features: [], alreadyOpen: false, ...checked };
  if (open) return done({ ...empty, alreadyOpen: true, pullRequest: open }, []);
  const base = await forge.defaultBranch();
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const head = (await git(ctx.cwd, ['rev-parse', `origin/${base}`])).trim();
  const repo = slugOf(forge.repo);
  const where = { fs: await gitFileSystem(ctx.cwd, head), read: ctx.events.query, repo };
  const features = await featuresToDraft(forge, where, details);
  if (features.length === 0) return done({ ...empty, base }, []);
  const source = await draftedFrom(ctx, head, details);
  const { reviewer: agent } = agentsFor(ctx);
  const budget = taskBudget(ctx, 'draft-claim-cases', { repo, work: stage });
  const scope = { repository: repo, head: source.head, budget, ...changeOf(source) };
  const draft = await withWorktree(ctx.cwd, source.head, (cwd) =>
    draftCases(agent, cwd, features, scope),
  );
  draftEvents({ repo, base: head, stage }, draft).forEach(ctx.events.record);
  const result = { ...empty, base, agent: agent.name, ...outcomeOf(draft) };
  if (draft.files.length === 0) return done(result, []);
  if (ctx.dryRun) return done(result, [commitEffect(branch, false), ...plannedProposal(branch)]);
  return propose(ctx, access, { head, base, draft, result });
}

interface Proposing {
  head: string;
  base: string;
  draft: CasesDraft;
  result: CasesResult;
}

async function propose(ctx: CommandContext, access: WriteAccess, proposing: Proposing) {
  const { head, base, draft, result } = proposing;
  const { branch } = result;
  const author = commitAuthor(access.view.identity);
  const commit = await commitFiles(ctx.cwd, head, draft.files, title, author);
  const remote = await remoteBranch(ctx.cwd, branch);
  const body = casesBody(draft.features, result.pull);
  const cases = draft.features.filter((each) => each.cases > 0).map((each) => each.feature);
  const proposal = { branch, commit, remote, base, title, body, cases };
  const records = await access.writer.write(proposalWrites(proposal, { command: 'feature:cases' }));
  const proposed = proposedBy(records);
  const effects = [commitEffect(branch, true, commit), ...records.map(writeEffect)];
  if (proposed.outcome !== 'opened') throw new CliError(`${branch}: ${proposed.reason}`);
  return done({ ...result, pullRequest: { number: proposed.number, url: proposed.url } }, effects);
}

function changeOf({ pull, diff }: DraftSource) {
  return pull === undefined ? {} : { change: { pull, diff } };
}

function outcomeOf({ features, error, stopped }: CasesDraft) {
  return { features, ...(error && { error }), ...(stopped && { stopped }) };
}

function commitEffect(branch: string, applied: boolean, commit?: string): Effect {
  return { kind: 'commit', target: branch, applied, ...(commit && { ref: commit }) };
}

function done(result: CasesResult, effects: Effect[]) {
  return { result, effects, exitCode: exitCodes.ok };
}
