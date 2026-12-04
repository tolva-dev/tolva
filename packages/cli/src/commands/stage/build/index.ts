import { discussingLabel, featuresGoalLabel, specApprovedLabel } from '@tolva/core';
import { repositoryPulls, type Forge, type Issue } from '@tolva/forge';
import {
  boundAgents,
  pickAgents,
  type AgentPicker,
  type AgentsFor,
} from '../../../runtime/agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { buildApproved, type ApprovedRun, type Built } from './approved.ts';
import { buildRun, ideaArgument } from './build-run.ts';
import { approvedIdeas } from './feature-step.ts';
import { buildIdea, type IdeaRound, type IdeaRun } from './idea.ts';
import { discussedIdeas, goalIdeas, roundsPerRun } from './ideas.ts';
import { describeImplementation, implement } from './implement-command.ts';
import type { ImplementRound } from './implement-run.ts';
import { lazy } from './lazy.ts';
import { buildPlan } from './plan-step.ts';
import { repositoryWork, withSubjectLock } from '../../../runtime/locks/subject.ts';

export interface BuildView {
  base: string;
  ideas: IdeaRound[];
  /** With `--implement`: the planned issues the run looked at, in order. */
  implemented?: ImplementRound[];
  held?: string;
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
      'plan goal features into issues, or with --implement implement the next planned issue',
    options: { implement: { type: 'boolean' } },
    run: (context) =>
      withSubjectLock(context.env, repositoryWork, forgeFor, (locked) =>
        buildIn(context, locked, agentsFor),
      ),
    render,
  };
  return command;
}

function render(view: BuildView): string {
  if (view.held) return `held: ${view.held}`;
  if (view.implemented)
    return view.implemented.length === 0
      ? `no planned issue ready to implement on ${view.base}`
      : view.implemented.map(describeImplementation).join('\n');
  return view.ideas.length === 0
    ? `no ideas in discussion, approved, or to plan on ${view.base}`
    : view.ideas.map(describe).join('\n');
}

async function buildIn(context: CommandContext, forgeFor: ForgeFactory, agentsFor: AgentPicker) {
  const tolva = await forgeFor(context.cwd, context.env);
  const ctx = await defaultPolicy(context, tolva);
  const registry = await loadRegistry(ctx);
  const agents = boundAgents(agentsFor, registry.agents, registry.forges);
  return ctx.values.implement ? implement(ctx, tolva, agents) : build(ctx, tolva, agents);
}

async function build(ctx: CommandContext, tolva: Forge, agentsFor: AgentsFor) {
  const run = await buildRun(ctx, tolva, agentsFor);
  const { forge, base } = run;
  const only = ideaArgument(ctx);
  const ideas = discussedIdeas(await forge.openIssues(discussingLabel), only);
  const approved = approvedIdeas(await forge.openIssues(specApprovedLabel), only);
  const goals = goalIdeas(await forge.openIssues(featuresGoalLabel), only);
  const pulls = lazy(() => repositoryPulls(forge));
  const done = [
    ...(await eachIdea(ideas, run)),
    ...(await eachApproved(approved, { ...run, pulls })),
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

function describe(idea: IdeaRound): string {
  const round = idea.round === undefined ? '' : ` ${idea.round}`;
  const by = idea.by ? ` by @${idea.by}` : '';
  const spec = idea.spec ? ` (spec ${idea.spec})` : '';
  const pull = idea.pull ? ` pull #${idea.pull}` : '';
  const issues = idea.issues?.length ? ` issues ${idea.issues.map((n) => `#${n}`).join(' ')}` : '';
  const reason = idea.reason ? `: ${idea.reason}` : '';
  return `${idea.outcome}${round} #${idea.number}${by}${spec}${pull}${issues}${reason}`;
}
