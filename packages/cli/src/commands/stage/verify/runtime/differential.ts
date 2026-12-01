import type { DifferentialOutcome, Origin } from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../../runtime/git/git-filesystem.ts';
import { planDifferential, withScratch } from './differential-plan.ts';
import { runOptions, trustReason } from './options.ts';
import { differentialOutcome } from './outcomes.ts';
import { runOnHeadAndBase, type RuntimeRevisions } from './runs.ts';
import { selectMethod } from './selection.ts';

/**
 * The differential checks declared on the base branch alone, run on head and base for a change of
 * `origin`; `undefined` when the base branch declares none.
 */
export async function verifyDifferential(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
  origin: Origin,
): Promise<DifferentialOutcome | undefined> {
  const policy = await gitFileSystem(ctx.cwd, revisions.policy);
  const checks = selectMethod(
    'differential',
    { origin },
    ctx.config.repo?.verify?.runtime?.differential,
  );
  if (checks.declared.length === 0) return undefined;
  const planned = await planDifferential(policy, checks.run);
  const skipped = checks.skipped ?? trustReason(ctx);
  if (skipped) return differentialOutcome({ status: 'skipped', reason: skipped }, planned);
  const declared = { cases: [], smoke: [], differential: planned.runs };
  const runs = await withScratch(policy, planned.runs, (scratch) =>
    runOnHeadAndBase(ctx.cwd, revisions, declared, { ...runOptions(ctx), scratch }),
  );
  return differentialOutcome(runs, planned);
}
