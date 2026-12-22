import type { AgentTask } from '@tolva/agents';
import { lowered } from '@tolva/core';
import type { Config } from '../config/config.ts';
import type { AgentChoice } from '../agents.ts';
import type { AgentChoiceConfig, AttemptsConfig } from '../config/recipes.ts';

/**
 * Retry the step, run it N times and pick one, run it once per panel member, or climb: rounds that
 * each build on the last kept one.
 */
export type AttemptStrategy =
  | { strategy: 'retry'; times: number }
  | { strategy: 'bestOf'; n: number }
  | { strategy: 'panel'; members: AgentChoice[] }
  | { strategy: 'climb'; rounds: number };

/** What the repository (base branch) and owner configs say about one work type's recipe. */
export interface RecipeSettings {
  workType: string;
  /** The work-type prompt layer: the repository's guidance file, then the owner's text. */
  guidance?: string | undefined;
  /** The agent each task kind names; a kind without one uses the picked agent. */
  agents: Partial<Record<string, AgentChoice>>;
  /** The attempt strategy of each task kind; a kind without one runs once. */
  attempts: Partial<Record<string, AttemptStrategy>>;
  /** What one work may spend over all its calls; the lower of the two configs. */
  budget: { calls?: number | undefined; costUsd?: number | undefined };
  /** Changed lines of product code one work may produce; the lower of the two configs. */
  diffLines?: number | undefined;
}

/** Pure: whether the repository or owner config tunes any work type, so a setting depends on it. */
export function configuresTypes(config: Config): boolean {
  return [config.repo?.recipes, config.owner?.recipes].some(
    (recipes) => Object.keys(recipes ?? {}).length > 0,
  );
}

/**
 * The work type's recipe settings. The owner's agent and attempt choices win over the
 * repository's, since the owner runs the agents; limits are each the lower of the two.
 */
export function recipeSettings(ctx: { config: Config }, workType: string): RecipeSettings {
  const repo = ctx.config.repo?.recipes?.[workType];
  const owner = ctx.config.owner?.recipes?.[workType];
  const guidance = guidanceOf(ctx.config, workType, owner?.guidance);
  const budget = limits({
    calls: lowered(owner?.budget?.calls, repo?.budget?.calls),
    costUsd: lowered(owner?.budget?.costUsd, repo?.budget?.costUsd),
  });
  const diffLines = lowered(owner?.diffLines, repo?.diffLines);
  return {
    workType,
    ...(guidance && { guidance }),
    agents: mapValues({ ...repo?.agents, ...owner?.agents }, agentChoiceOf),
    attempts: mapValues({ ...repo?.attempts, ...owner?.attempts }, strategyOf),
    budget,
    ...(diffLines !== undefined && { diffLines }),
  };
}

/** The task with the work type's guidance as its work-type layer; guidance it has already wins. */
export function withWorkType<T extends AgentTask>(
  task: T,
  settings: Pick<RecipeSettings, 'guidance'> = {},
): T {
  if (!settings.guidance) return task;
  return { ...task, guidance: { workType: settings.guidance, ...task.guidance } };
}

function guidanceOf(config: Config, workType: string, owner: string | undefined) {
  const file = config.repoGuidance?.workTypes?.[workType];
  const path = config.repo?.recipes?.[workType]?.guidance;
  const sections = [
    ...(file ? [`For ${workType} work (${path}):\n${file}`] : []),
    ...(owner?.trim() ? [owner.trim()] : []),
  ];
  return sections.length === 0 ? undefined : sections.join('\n\n');
}

function strategyOf(config: AttemptsConfig): AttemptStrategy {
  if ('retry' in config) return { strategy: 'retry', times: config.retry };
  if ('bestOf' in config) return { strategy: 'bestOf', n: config.bestOf };
  if ('climb' in config) return { strategy: 'climb', rounds: config.climb };
  return { strategy: 'panel', members: config.panel.map(agentChoiceOf) };
}

function agentChoiceOf(member: string | AgentChoiceConfig): AgentChoice {
  return typeof member === 'string' ? { agent: member } : member;
}

function limits<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T;
}

function mapValues<A, B>(record: Record<string, A>, map: (value: A) => B): Record<string, B> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value)]));
}
