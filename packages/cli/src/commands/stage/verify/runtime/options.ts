import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { toolEnv } from '../../../../runtime/tools/env.ts';
import type { RunOptions } from './run.ts';

export const defaultCaseTimeoutSeconds = 60;

/** The setup, the timeout, and the environment of the cases, from the repository config. */
export function runOptions(ctx: CommandContext): RunOptions {
  const runtime = ctx.config.repo?.verify?.runtime;
  return {
    env: toolEnv(ctx.env, [ctx.cwd]),
    ...(runtime?.setup && { setup: runtime.setup }),
    timeoutSeconds: runtime?.timeoutSeconds ?? defaultCaseTimeoutSeconds,
  };
}

/** Why pull request code may not run here: only under `--ci` or with the owner's local opt-in. */
export function trustReason(ctx: CommandContext): string | undefined {
  if (ctx.values.ci === true || ctx.config.owner?.runtime?.local === true) return undefined;
  return 'running pull request code on this machine needs `runtime.local: true` in the owner config';
}
