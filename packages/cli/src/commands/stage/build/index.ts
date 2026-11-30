import type { Agent } from '@tolva/agents';
import { discussingLabel, featuresGoalLabel, specApprovedLabel } from '@tolva/core';
import { slugOf, type Forge, type Issue } from '@tolva/forge';
import { pickAgents, type AgentPicker } from '../../../runtime/agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { git } from '../../../runtime/git/git.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { buildApproved, type ApprovedRun, type Built } from './approved.ts';
import { readModel } from './context.ts';
import { lazy, once } from './lazy.ts';
import { approvedIdeas } from './feature-step.ts';
import { buildIdea, type IdeaRound, type IdeaRun } from './idea.ts';
import { discussedIdeas, goalIdeas, roundsPerRun } from './ideas.ts';
import { buildPlan } from './plan-step.ts';

export interface BuildView {
  base: string;
  ideas: IdeaRound[];
}

export function buildCommand(
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<BuildView> = {
    name: 'stage:build',
    aliases: ['build'],
    scope: 'forge',
    summary:
      "Take the next Build discussion round, apply owners' answers, propose approved features, " +
      'or plan goal features into issues',
    options: {},
    run: async (context) => {
      const tolva = await forgeFor(context.cwd, context.env);
      return build(await defaultPolicy(context, tolva), tolva, agentsFor);
    },
    render: (view) =>
      view.ideas.length === 0
        ? `no ideas in discussion, approved, or to plan on ${view.base}`
        : view.ideas.map(describe).join('\n'),
  };
  return command;
}

async function build(ctx: CommandContext, tolva: Forge, agentsFor: AgentPicker) {
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const base = await forge.defaultBranch();
  const only = ideaArgument(ctx);
  const ideas = discussedIdeas(await forge.openIssues(discussingLabel), only);
  const approved = approvedIdeas(await forge.openIssues(specApprovedLabel), only);
  const goals = goalIdeas(await forge.openIssues(featuresGoalLabel), only);
  const head = lazy(async () => {
    await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
    return (await git(ctx.cwd, ['rev-parse', `origin/${base}`])).trim();
  });
  const agent = once((): Agent => agentsFor(ctx).reviewer);
  const model = lazy(async () => readModel(ctx.cwd, await head()));
  const run: IdeaRun = { ctx, forge, writer, repo: slugOf(forge.repo), agent, head, model };
  const pulls = lazy(async () => {
    const [open, closed] = await Promise.all([
      forge.openPullRequests(),
      forge.closedPullRequests(),
    ]);
    return { open, closed };
  });
  const done = [
    ...(await eachIdea(ideas, run)),
    ...(await eachApproved(approved, { ...run, base, pulls })),
    ...(await eachInTurn(goals, (idea) => buildPlan(idea, run))),
  ];
  const effects = done.flatMap((each) => each.effects);
  const result = { base, ideas: done.map((each) => each.idea) };
  return { result, effects, exitCode: exitCodes.ok };
}

/** One idea at a time, so each round sees the budget the previous one left; a few rounds a run. */
async function eachIdea(ideas: readonly Issue[], run: IdeaRun): Promise<Built[]> {
  return ideas.reduce<Promise<Built[]>>(async (pending, idea) => {
    const done = await pending;
    const rounds = done.filter((each) => each.idea.outcome === 'round').length;
    const deferred = { idea: { number: idea.number, outcome: 'deferred' as const }, effects: [] };
    return [...done, rounds >= roundsPerRun ? deferred : await buildIdea(idea, run)];
  }, Promise.resolve([]));
}

/** Approved ideas one at a time, so each sees the writes of the one before. */
function eachApproved(ideas: readonly Issue[], run: ApprovedRun): Promise<Built[]> {
  return eachInTurn(ideas, (idea) => buildApproved(idea, run));
}

function eachInTurn(ideas: readonly Issue[], step: (idea: Issue) => Promise<Built>) {
  return ideas.reduce<Promise<Built[]>>(
    async (pending, idea) => [...(await pending), await step(idea)],
    Promise.resolve([]),
  );
}

function ideaArgument(ctx: CommandContext): number | undefined {
  const [first] = ctx.positionals;
  if (first === undefined) return undefined;
  const number = Number(first.replace(/^#/, ''));
  if (!Number.isInteger(number) || number <= 0) throw new CliError(`not an issue number: ${first}`);
  return number;
}

function describe(idea: IdeaRound): string {
  const round = idea.round === undefined ? '' : ` ${idea.round}`;
  const by = idea.by ? ` by @${idea.by}` : '';
  const spec = idea.spec ? ` (spec ${idea.spec})` : '';
  const pull = idea.pull ? ` pull #${idea.pull}` : '';
  const issues = idea.issues?.length ? ` issues ${idea.issues.map((n) => `#${n}`).join(' ')}` : '';
  const reason = idea.reason ? `: ${idea.reason}` : '';
  return `${idea.outcome}${round} #${idea.number}${by}${spec}${pull}${issues}${reason}`;
}
