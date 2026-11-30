import type { Agent } from '@tolva/agents';
import { discussingLabel } from '@tolva/core';
import { slugOf, type Forge, type Issue } from '@tolva/forge';
import { pickAgents, type AgentPicker } from '../../../runtime/agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { git } from '../../../runtime/git/git.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { readModel } from './context.ts';
import { buildIdea, type IdeaRound, type IdeaRun } from './idea.ts';
import { discussedIdeas, roundsPerRun } from './ideas.ts';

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
      "Take the next Build discussion round on ideas in discussion, or apply owners' answers",
    options: {},
    run: async (context) => {
      const tolva = await forgeFor(context.cwd, context.env);
      return build(await defaultPolicy(context, tolva), tolva, agentsFor);
    },
    render: (view) =>
      view.ideas.length === 0
        ? `no ideas in discussion on ${view.base}`
        : view.ideas.map(describe).join('\n'),
  };
  return command;
}

async function build(ctx: CommandContext, tolva: Forge, agentsFor: AgentPicker) {
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const base = await forge.defaultBranch();
  const ideas = discussedIdeas(await forge.openIssues(discussingLabel), ideaArgument(ctx));
  const head = lazy(async () => {
    await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
    return (await git(ctx.cwd, ['rev-parse', `origin/${base}`])).trim();
  });
  const agent = once((): Agent => agentsFor(ctx).reviewer);
  const model = lazy(async () => readModel(ctx.cwd, await head()));
  const run: IdeaRun = { ctx, forge, writer, repo: slugOf(forge.repo), agent, head, model };
  const done = await eachIdea(ideas, run);
  const effects = done.flatMap((each) => each.effects);
  const result = { base, ideas: done.map((each) => each.idea) };
  return { result, effects, exitCode: exitCodes.ok };
}

type Built = Awaited<ReturnType<typeof buildIdea>>;

/** One idea at a time, so each round sees the budget the previous one left; a few rounds a run. */
async function eachIdea(ideas: readonly Issue[], run: IdeaRun): Promise<Built[]> {
  return ideas.reduce<Promise<Built[]>>(async (pending, idea) => {
    const done = await pending;
    const rounds = done.filter((each) => each.idea.outcome === 'round').length;
    const deferred = { idea: { number: idea.number, outcome: 'deferred' as const }, effects: [] };
    return [...done, rounds >= roundsPerRun ? deferred : await buildIdea(idea, run)];
  }, Promise.resolve([]));
}

function ideaArgument(ctx: CommandContext): number | undefined {
  const [first] = ctx.positionals;
  if (first === undefined) return undefined;
  const number = Number(first.replace(/^#/, ''));
  if (!Number.isInteger(number) || number <= 0) throw new CliError(`not an issue number: ${first}`);
  return number;
}

function lazy<T>(read: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | undefined;
  return () => (value ??= read());
}

function once<T>(make: () => T): () => T {
  let value: { made: T } | undefined;
  return () => (value ??= { made: make() }).made;
}

function describe(idea: IdeaRound): string {
  const round = idea.round === undefined ? '' : ` ${idea.round}`;
  const by = idea.by ? ` by @${idea.by}` : '';
  const spec = idea.spec ? ` (spec ${idea.spec})` : '';
  const reason = idea.reason ? `: ${idea.reason}` : '';
  return `${idea.outcome}${round} #${idea.number}${by}${spec}${reason}`;
}
