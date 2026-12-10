import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import type { AgentsFor } from '@tolva/runtime/agents.ts';
import { withWorktree } from '@tolva/runtime/git/worktree.ts';
import { taskBudget } from '@tolva/runtime/limits/budget.ts';
import { draftEvents } from './draft-event.ts';
import { investigateSetup, type Investigation } from './investigate.ts';
import { withInvestigation, type RuntimeSuggestion } from './runtime-hints.ts';
import type { InitInvestigation } from './render.ts';

type InvestigateCall = Investigation & { agent: string };

interface Where {
  root: string;
  base: string;
  repo: string;
}

/** Runs the investigation in a worktree of the default branch and records its task and report. */
export async function investigateWith(
  context: CommandContext,
  agentsFor: AgentsFor,
  declared: RuntimeSuggestion,
  { root, base, repo }: Where,
): Promise<InvestigateCall> {
  const { reviewer } = agentsFor(context);
  const budget = taskBudget(context, 'investigate-setup', { repo, work: 'init' });
  const scope = { repository: repo, head: base, budget };
  const found = await withWorktree(root, base, (cwd) =>
    investigateSetup(reviewer, cwd, declared, scope),
  );
  draftEvents({ repo, base }, found).forEach(context.events.record);
  return { agent: reviewer.name, ...found };
}

/** The runtime, with what the investigation found when it was asked for, and its report. */
export async function investigateStep(
  context: CommandContext,
  agentsFor: AgentsFor,
  declared: RuntimeSuggestion,
  where: Where,
) {
  const investigated = context.values.investigate
    ? await investigateWith(context, agentsFor, declared, where)
    : undefined;
  const runtime = investigated ? withInvestigation(declared, investigated.found) : declared;
  const investigation = investigated && investigationOf(investigated, runtime);
  return { runtime, investigation };
}

/** The investigation as `repo:init` reports it: what it added, dropped, and why it stopped. */
export function investigationOf(
  { agent, error, stopped, found }: InvestigateCall,
  runtime: RuntimeSuggestion,
): InitInvestigation {
  return {
    agent,
    added: runtime.investigated ?? [],
    rejected: found.rejected,
    ...(error && { error }),
    ...(stopped && { stopped }),
  };
}
