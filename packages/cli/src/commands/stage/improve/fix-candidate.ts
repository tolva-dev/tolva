import { slugOf } from '@tolva/forge';
import { fixIn } from '../../quality/fix/index.ts';
import { fixByAgent, type FixOutcome } from './agent-fix.ts';
import type { ApplyContext } from './apply.ts';
import { changedFiles } from './fix-checks.ts';
import { fixPerformance, perfType } from './perf-fix.ts';
import { candidateType } from './work-type.ts';
import type { Candidate } from './select.ts';

/** Fixes the candidate in the worktree at `path`, by its agent or by its rules' deterministic fixes. */
export async function fixCandidate(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
): Promise<FixOutcome> {
  return candidate.fixer === 'agent'
    ? fixWithAgent(path, candidate, context)
    : fixDeterministically(path, candidate, context);
}

async function fixWithAgent(path: string, candidate: Candidate, context: ApplyContext) {
  const { ctx, modules, forge, agent, isTest, run } = context;
  if (!agent) return { ok: false, outcome: 'unfixed', detail: 'no agent is available' } as const;
  const repository = slugOf(forge.repo);
  if (candidateType(candidate) === perfType)
    return fixPerformance(path, candidate, { ctx, agent, repository, isTest });
  return fixByAgent(path, candidate, {
    ctx,
    modules,
    agent,
    repository,
    test: ctx.config.repo?.revise?.test,
    isTest,
    run,
  });
}

async function fixDeterministically(
  path: string,
  candidate: Candidate,
  { ctx, modules, forge, isTest }: ApplyContext,
): Promise<FixOutcome> {
  const only = candidate.signals.map((signal) => signal.fingerprint);
  const fixed = await fixIn(path, { ...ctx, dryRun: false }, modules, { forge, only });
  const resolved = fixed.results
    .filter((result) => result.resolved)
    .map((result) => result.fingerprint);
  if (resolved.length === 0)
    return { ok: false, outcome: 'unfixed', detail: 'no signal was resolved by its fix' };
  const files = await changedFiles(path);
  const touched = files.filter(isTest);
  if (touched.length > 0)
    return {
      ok: false,
      outcome: 'refused',
      detail: `the fixes touch tests (${touched.join(', ')})`,
    };
  return { ok: true, resolved, files };
}
