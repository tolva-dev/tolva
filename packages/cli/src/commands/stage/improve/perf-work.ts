import type { Agent } from '@tolva/agents';
import { benchLimitsOf, repositorySubject, type IsTestFile } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { git } from '../../../runtime/git/git.ts';
import { workSpend } from '../../../runtime/limits/work.ts';
import { editAttempts } from '../../../runtime/recipes/attempts/edit-run.ts';
import { benchMeter, type Shell } from '../../../runtime/recipes/bench.ts';
import { collectAttempts } from '../../../runtime/recipes/evidence/collect.ts';
import { recipeSettings, type RecipeSettings } from '../../../runtime/recipes/settings.ts';
import { perfJudge } from './perf-judge.ts';
import type { Candidate } from './select.ts';

/** The work type of a rule's slow benchmarks. */
export const perfType = 'perf-improve';

/** How many rounds a perf work climbs unless `recipes.perf-improve.attempts.fix-signals` says. */
export const defaultRounds = 3;

export interface PerfContext {
  ctx: CommandContext;
  agent: Agent;
  repository: string;
  isTest: IsTestFile;
  /** Runs the bench and profile commands; a real shell when omitted. */
  shell?: Shell | undefined;
}

export type PerfWork = Awaited<ReturnType<typeof perfWork>>;

/** Everything one perf work runs with: its settings, budget, bench meter, judge, and attempts. */
export async function perfWork(path: string, candidate: Candidate, context: PerfContext) {
  const { ctx, repository, isTest } = context;
  const head = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const revise = ctx.config.repo?.revise;
  const settings = climbing(recipeSettings(ctx, perfType));
  const scope = { repo: repository, subject: repositorySubject, version: head, stage: 'improve' };
  const scoped = { ...scope, rules: intentRules(ctx.config) };
  const collected = collectAttempts(ctx.events.record);
  const work = { repo: repository, work: 'improve' };
  const spend = workSpend(ctx, work, settings.budget);
  const limits = benchLimitsOf(ctx.config.repo?.modules?.['bench']);
  const bench = { command: revise?.bench, profile: revise?.profile, shell: context.shell };
  const meter = benchMeter(path, { base: head, limits, ...bench });
  const judged = { meter, test: revise?.test, isTest, command: revise?.bench ?? '' };
  const run = { path, base: head, settings, scope: scoped, record: collected.record, isTest };
  const attempts = editAttempts({ ...run, work: spend, checkout: ctx.cwd });
  const judge = perfJudge(candidate, judged);
  return {
    head,
    test: revise?.test,
    settings,
    scope: scoped,
    work,
    spend,
    collected,
    meter,
    judge,
    attempts,
  };
}

/** The settings with the climb the perf recipe runs: the configured one, else `defaultRounds`. */
export function climbing(settings: RecipeSettings): RecipeSettings {
  const configured = settings.attempts['fix-signals'];
  const climb =
    configured?.strategy === 'climb'
      ? configured
      : { strategy: 'climb' as const, rounds: defaultRounds };
  return { ...settings, attempts: { ...settings.attempts, 'fix-signals': climb } };
}
