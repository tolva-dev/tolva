import type { EditCheck } from '@tolva/agents';
import type { Benchmark, IsTestFile } from '@tolva/core';
import type { BenchMeter } from '../../../runtime/recipes/bench.ts';
import { changedFiles } from './fix-checks.ts';
import { failingTests, testsOf, type Fixed } from './fix-outcome.ts';
import { climbVerdict } from './perf-verdict.ts';
import type { Candidate } from './select.ts';

export interface JudgeContext {
  meter: BenchMeter;
  /** The repository's test command (`revise.test`), if any. */
  test: string | undefined;
  isTest: IsTestFile;
  /** The bench command, named in the pull request body. */
  command: string;
}

/** The deterministic judge of the perf recipe's rounds: bench numbers decide, never the model. */
export interface PerfJudge {
  /** The benchmarks of the work as the last kept round left it; the base's before any round. */
  current(): Promise<readonly Benchmark[]>;
  /** Checks a round in its tree; a passing round's benchmarks become the ones to beat. */
  check(tree: string): Promise<EditCheck<Fixed>>;
}

export function perfJudge(candidate: Candidate, context: JudgeContext): PerfJudge {
  let kept: readonly Benchmark[] | undefined;
  const base = async () => (await context.meter.base()).benchmarks;
  const current = async () => kept ?? (await base());
  const targets = candidate.signals.map((signal) => signal.target.id);
  const check = async (tree: string): Promise<EditCheck<Fixed>> => {
    const failed = (await refusalIn(tree, context.isTest)) ?? (await testsIn(tree, context.test));
    if (failed) return failed;
    const head = await context.meter.measure(tree);
    if (!head.ok)
      return { ok: false, detail: 'the benchmarks fail after the change', left: head.output };
    const input = { targets, head: head.benchmarks, kept: await current(), base: await base() };
    const verdict = climbVerdict({ ...input, limits: head.limits });
    if (!verdict.ok) return { ok: false, detail: verdict.detail, left: verdict.detail };
    kept = head.benchmarks;
    const files = await changedFiles(tree);
    return { ok: true, value: fixedOf(candidate, verdict.faster, files, context) };
  };
  return { current, check };
}

async function testsIn(tree: string, test: string | undefined) {
  const tests = await testsOf(tree, test);
  return tests.ok ? undefined : failingTests(tests.output);
}

async function refusalIn(tree: string, isTest: IsTestFile): Promise<EditCheck<Fixed> | undefined> {
  const files = await changedFiles(tree);
  if (files.length === 0) return { ok: false, detail: 'the agent changed nothing' };
  const tests = files.filter(isTest);
  if (tests.length === 0) return undefined;
  return {
    ok: false,
    refused: true,
    detail: `a perf change may not touch tests (${tests.join(', ')})`,
  };
}

function fixedOf(candidate: Candidate, faster: string[], files: string[], context: JudgeContext) {
  const resolved = candidate.signals
    .filter((signal) => faster.includes(signal.target.id))
    .map((signal) => signal.fingerprint);
  return {
    resolved,
    files,
    measurement: { status: 'benchmarked' as const, command: context.command },
  };
}
