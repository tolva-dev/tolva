import { ideaLabel, type Effect } from '@tolva/core';
import { slugOf, type Forge } from '@tolva/forge';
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
import { git } from '../../../runtime/git/git.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { applyIdeaAnswers, type IdeaAnswer } from './answers.ts';
import { readTriageContext } from './context.ts';
import { splitRun, untriagedIdeas } from './ideas.ts';
import { orderedIdeas } from './order.ts';
import { triageOne, type IdeaTriage, type TriageRun } from './triage.ts';

export interface TriageView {
  base: string;
  /** The owners' answers applied this run, before any triage. */
  answers: IdeaAnswer[];
  ideas: IdeaTriage[];
}

export function triageCommand(
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<TriageView> = {
    name: 'repo:triage',
    aliases: [],
    scope: 'forge',
    summary: "Apply owners' answers on triaged ideas, then triage open tolva:idea issues",
    options: {},
    run: async (context) => {
      const tolva = await forgeFor(context.cwd, context.env);
      const ctx = await defaultPolicy(context, tolva);
      const { agents, forges } = await loadRegistry(ctx);
      return triage(ctx, tolva, boundAgents(agentsFor, agents, forges));
    },
    render: (view) =>
      view.answers.length + view.ideas.length === 0
        ? `no ideas to triage on ${view.base}`
        : [...view.answers.map(describeAnswer), ...view.ideas.map(describe)].join('\n'),
  };
  return command;
}

async function triage(ctx: CommandContext, tolva: Forge, agentsFor: AgentsFor) {
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const base = await forge.defaultBranch();
  const open = await forge.openIssues(ideaLabel);
  const answered = await applyIdeaAnswers(forge, writer, open, ctx.events.record);
  const finish = (ideas: IdeaTriage[], effects: Effect[]) =>
    done({ base, answers: answered.answers, ideas }, [...answered.effects, ...effects]);
  const pending = untriagedIdeas(open);
  if (pending.length === 0) return finish([], []);
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const head = (await git(ctx.cwd, ['rev-parse', `origin/${base}`])).trim();
  const context = await readTriageContext(ctx.cwd, head, open);
  const { reviewer: agent } = agentsFor(ctx);
  const repo = slugOf(forge.repo);
  const order = { ctx, agent, repo, version: head, purpose: context.purpose };
  const perRun = ctx.config.repo?.triage?.perRun;
  const { now, later } = splitRun(await orderedIdeas(pending, order), perRun);
  const run: TriageRun = { ctx, agent, writer, context, repo, head };
  const results = await triageEach(now, run);
  const deferred = later.map((idea) => ({ number: idea.number, outcome: 'deferred' as const }));
  return finish(
    [...results.map((each) => each.triage), ...deferred],
    results.flatMap((each) => each.effects),
  );
}

/** One idea at a time, so each call sees the budget the previous one left. */
async function triageEach(ideas: TriageRun['context']['ideas'], run: TriageRun) {
  return ideas.reduce<Promise<Awaited<ReturnType<typeof triageOne>>[]>>(
    async (pending, idea) => [...(await pending), await triageOne(idea, run)],
    Promise.resolve([]),
  );
}

function done(result: TriageView, effects: Effect[]) {
  return { result, effects, exitCode: exitCodes.ok };
}

function describeAnswer({ number, verb, by, outcome, reason }: IdeaAnswer): string {
  return `${outcome} #${number}: ${verb} by @${by}${reason ? ` (${reason})` : ''}`;
}

function describe(idea: IdeaTriage): string {
  const what = idea.classification
    ? `: ${idea.classification}${idea.duplicateOf ? ` of #${idea.duplicateOf}` : ''}`
    : '';
  return `${idea.outcome} #${idea.number}${what}${idea.reason ? ` (${idea.reason})` : ''}`;
}
