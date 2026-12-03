import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runProcess, type RunProcess } from '@tolva/agents';
import {
  detectFacts,
  type Ecosystem,
  type PackOutcome,
  type PackSmoke,
  type PackStep,
} from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../../runtime/git/git-filesystem.ts';
import { withWorktree } from '../../../../runtime/git/worktree.ts';
import { runOptions, trustReason } from '../runtime/options.ts';

/** How long one pack, install, or load step may take. */
export const packStepSeconds = 600;

/**
 * Every applicable ecosystem's pack → install → load smoke of the candidate head, each in a fresh
 * worktree and an empty scratch directory. Skipped where pull request code may not run.
 */
export async function packSmokes(
  ctx: CommandContext,
  head: string,
  ecosystems: readonly Ecosystem[],
  run: RunProcess = runProcess,
): Promise<PackOutcome[]> {
  const fs = await gitFileSystem(ctx.cwd, head);
  const facts = await detectFacts(fs, { ecosystems });
  const smokes = ecosystems.flatMap((ecosystem) => ecosystem.release?.pack ?? []);
  const applicable = await Promise.all(smokes.map((smoke) => smoke.applies(facts, fs)));
  const chosen = smokes.filter((_, index) => applicable[index]);
  const reason = trustReason(ctx);
  if (reason) return chosen.map((smoke) => ({ id: smoke.id, status: 'skipped', reason }));
  const steps = (smoke: PackSmoke, scratch: string) => smoke.steps(scratch, fs, facts);
  return chosen.reduce(
    async (done, smoke) => [
      ...(await done),
      await packOne(ctx, head, smoke, (s) => steps(smoke, s), run),
    ],
    Promise.resolve<PackOutcome[]>([]),
  );
}

async function packOne(
  ctx: CommandContext,
  head: string,
  smoke: PackSmoke,
  steps: (scratch: string) => Promise<PackStep[]>,
  run: RunProcess,
): Promise<PackOutcome> {
  const scratch = await mkdtemp(join(tmpdir(), 'tolva-pack-'));
  try {
    const planned = await steps(scratch);
    const first = planned[0]?.command;
    if (first && !ctx.system.commandExists(first))
      return { id: smoke.id, status: 'skipped', reason: `\`${first}\` is not installed` };
    const env = runOptions(ctx).env;
    const failed = await withWorktree(ctx.cwd, head, (tree) =>
      firstFailure(planned, { tree, scratch, env }, run),
    );
    return failed
      ? { id: smoke.id, status: 'fail', reason: failed }
      : { id: smoke.id, status: 'pass' };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

interface Where {
  tree: string;
  scratch: string;
  env: Record<string, string>;
}

/** Runs the steps in order and returns why the first one failed; undefined when all passed. */
async function firstFailure(steps: readonly PackStep[], where: Where, run: RunProcess) {
  return steps.reduce<Promise<string | undefined>>(async (failed, step) => {
    const earlier = await failed;
    if (earlier) return earlier;
    const output = await run({
      ...{ command: step.command, args: step.args, stdin: '', env: where.env, group: true },
      cwd: step.cwd === 'root' ? where.tree : where.scratch,
      timeoutMs: packStepSeconds * 1000,
    });
    return output.exitCode === 0 && !output.timedOut ? undefined : failure(step, output);
  }, Promise.resolve(undefined));
}

function failure(
  step: PackStep,
  output: { stderr: string; exitCode: number | null; timedOut: boolean },
) {
  const how = output.timedOut
    ? `timed out after ${packStepSeconds}s`
    : `exited with ${output.exitCode}`;
  const tail = output.stderr.trim().split('\n').slice(-3).join(' ').slice(0, 300);
  return `\`${[step.command, ...step.args].join(' ')}\` ${how}${tail ? `: ${tail}` : ''}`;
}
