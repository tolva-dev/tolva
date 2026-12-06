import { compareBenchmarks, type BenchProbe } from '@tolva/core';
import { builtins } from '../../../runtime/builtins/index.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { withinWork } from '../../../runtime/limits/work.ts';
import { bindAgent } from '../../../runtime/recipes/agent.ts';
import type { BenchMeter } from '../../../runtime/recipes/bench.ts';
import { recordedBench } from '../../../runtime/recipes/evidence/bench.ts';
import { recipeResultOf } from '../../../runtime/recipes/evidence/collect.ts';
import { worktreeProbes } from '../../../runtime/recipes/probes.ts';
import { runRecipe, type Attempt } from '../../../runtime/recipes/run.ts';
import { recipeFor } from '../../../runtime/recipes/select.ts';
import { withWorkType } from '../../../runtime/recipes/settings.ts';
import type { FixOutcome } from './agent-fix.ts';
import { perfOutcome } from './perf-outcome.ts';
import { perfTask } from './perf-task.ts';
import { perfType, perfWork, type PerfContext, type PerfWork } from './perf-work.ts';
import type { Candidate } from './select.ts';

export { climbing, defaultRounds, perfType, type PerfContext } from './perf-work.ts';

/**
 * Runs the recipe of `perf-improve` on a bench rule's candidate: the base is benchmarked, an agent
 * climbs in rounds that are each kept only when the benchmarks say they are faster, then the tests
 * and the benchmarks of the head against the base decide. Every judgment is a bench number.
 */
export async function fixPerformance(
  path: string,
  candidate: Candidate,
  context: PerfContext,
): Promise<FixOutcome> {
  const work = await perfWork(path, candidate, context);
  const heads = recordingHeads(work.meter, path);
  const setup = { base: work.head, test: work.test, isTest: context.isTest };
  const probes = { ...worktreeProbes(path, setup), bench: heads.probe };
  const outcome = await runRecipe(recipeFor(builtins, perfType), {
    agents: { climb: climbBinding(work, candidate, context) },
    probes,
    record: work.collected.record,
    attempt: work.attempts.attempt,
  });
  const bench = recordedBench(await heads.compared());
  const meta = {
    stage: 'improve',
    workType: perfType,
    test: work.test,
    calls: 'repository',
    bench,
  };
  const evidence = recipeResultOf(outcome, work.collected.attempts(), meta);
  return perfOutcome(outcome, evidence, work.scope.rules);
}

/** The climb step's binding per round: its tree, the numbers to beat, and the judge as checks. */
function climbBinding(work: PerfWork, candidate: Candidate, context: PerfContext) {
  return async (_steps: unknown, attempt?: Attempt) => {
    const cwd = await work.attempts.cwd(attempt);
    const budget = withinWork(taskBudget(context.ctx, 'fix-signals', work.work), work.spend.left());
    const data = { current: await work.judge.current(), profile: await work.meter.profile() };
    const revision = { repository: context.repository, head: work.head };
    const task = withWorkType(perfTask(candidate, revision, data, budget), work.settings);
    const check = () => work.judge.check(cwd);
    return bindAgent({ agent: context.agent, task, cwd, check, scope: work.scope });
  };
}

/** The step context's bench probe, remembering the last head it measured for the recipe result. */
function recordingHeads(meter: BenchMeter, path: string) {
  let last: BenchProbe | undefined;
  const probe = async (at: 'base' | 'head') => {
    const run = await meter.probe(path)(at);
    if (at === 'head') last = run;
    return run;
  };
  const compared = async () => {
    if (!last?.ok) return [];
    return compareBenchmarks(last.benchmarks, (await meter.base()).benchmarks, last.limits);
  };
  return { probe, compared };
}
