import {
  seriesOf,
  type Asker,
  type DecisionComment,
  type HistoryEntry,
  type Module,
} from '@tolva/core';
import { slugOf, type Forge, type ForgeView, type Issue } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { git } from '../../../runtime/git/git.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { readHistory } from '../../../runtime/history/history-store.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { writersAmong } from '../../../runtime/stage/answers.ts';
import { builtinModules, builtinPlugins } from '../../../runtime/builtins/index.ts';
import { measure } from '../../quality/check/measure.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { applyDecisionSteps } from './apply.ts';
import { askedEvents } from './asked.ts';
import { breachAsks } from './asks.ts';
import { decisionLabel } from './body.ts';
import { planDecisions } from './plan.ts';
import { askInput, pluginAsks } from './plugin-asks.ts';
import type { DecisionResult } from './steps.ts';

export interface DecisionsView {
  base: string;
  decisions: DecisionResult[];
}

export type HistoryReader = (root: string) => Promise<HistoryEntry[]>;

export function decisionsCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  history: HistoryReader = readHistory,
) {
  const command: Command<DecisionsView> = {
    name: 'repo:decisions',
    aliases: [],
    scope: 'forge',
    summary: 'Ask tolva:decision issues and apply the answers people give',
    options: {},
    run: async (context) => {
      const tolva = await forgeFor(context.cwd, context.env);
      const ctx = await defaultPolicy(context, tolva);
      return decisions(ctx, await loadRegistry(ctx, builtinPlugins(modules)), tolva, history);
    },
    render: (view) =>
      view.decisions.length === 0
        ? `no decisions to ask on ${view.base}`
        : view.decisions.map(describe).join('\n'),
  };
  return command;
}

async function decisions(
  ctx: CommandContext,
  { modules, topics, asks: askers }: Pick<Registry, 'modules' | 'topics' | 'asks'>,
  tolva: Forge,
  history: HistoryReader,
) {
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const base = await forge.defaultBranch();
  const asks = await asksOnBase(ctx, { modules, askers }, base, await history(ctx.cwd));
  const issues = await forge.labeledIssues(decisionLabel);
  const comments = await commentsOn(forge, issues);
  const writers = await writersAmong(forge, [...comments.values()].flat());
  const now = new Date().toISOString();
  const steps = planDecisions({ asks, issues, comments, writers, now, topics });
  const { decisions: results, effects } = await applyDecisionSteps(writer, steps);
  askedEvents(slugOf(forge.repo), asks, results, topics).forEach(ctx.events.record);
  return { result: { base, decisions: results }, effects, exitCode: exitCodes.ok };
}

/** Measures the base and asks of it: breach decisions first, then each asker's, in load order. */
async function asksOnBase(
  ctx: CommandContext,
  { modules, askers }: { modules: Module[]; askers: readonly Asker[] },
  base: string,
  records: HistoryEntry[],
) {
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  return withWorktree(ctx.cwd, `origin/${base}`, async (path) => {
    const fs = nodeFileSystem(path);
    const weights = (await loadPurpose(fs))?.weights ?? {};
    const tools = toolSource(ctx, ctx.cwd, `origin/${base}`);
    const history = seriesOf(records);
    const report = await measure(fs, { modules, context: ctx, history, records, weights, tools });
    const fromPlugins = await pluginAsks(askers, askInput(fs, report, records));
    return [...breachAsks(report, modules), ...fromPlugins];
  });
}

async function commentsOn(forge: ForgeView, issues: readonly Issue[]) {
  const open = issues.filter((issue) => issue.state === 'open');
  const lists = await Promise.all(open.map((issue) => forge.issueComments(issue.number)));
  return new Map<number, readonly DecisionComment[]>(
    open.map((issue, index) => [issue.number, lists[index] ?? []]),
  );
}

function describe(result: DecisionResult): string {
  const number = result.number === undefined ? '' : ` #${result.number}`;
  const applied = result.applied ? ` (${result.applied.verb})` : '';
  return `${result.outcome}${number}: ${result.topic ?? 'decision'} ${result.id}${applied}`;
}
