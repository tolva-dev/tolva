import { declaredChecks, type RuntimeResults } from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../../runtime/git/git-filesystem.ts';
import { readClaimCases } from './cases.ts';
import { runOptions } from './options.ts';
import { runtimeResults } from './results.ts';
import { runOnRevision } from './runs.ts';

/**
 * The claim cases declared at `revision` and the configured smoke checks, whatever their origins,
 * run there alone.
 */
export async function runtimeAt(ctx: CommandContext, revision: string): Promise<RuntimeResults> {
  const planned = await readClaimCases(await gitFileSystem(ctx.cwd, revision));
  const smoke = declaredChecks(ctx.config.repo?.verify?.runtime?.smoke);
  const declared = { cases: planned.cases, smoke, differential: [] };
  return runtimeResults(await runOnRevision(ctx.cwd, revision, declared, runOptions(ctx)));
}
