import { lowered } from '@tolva/core';
import type { Config } from '../../../../runtime/config/config.ts';

/** The `judge-case` calls one `stage:verify` run makes when no config sets a cap. */
export const defaultJudgeCalls = 10;

/** The run's cap: the owner's `runtime.judgeCalls` lowered by the repository's. */
export function judgeCallCap(config: Config): number {
  const owner = config.owner?.runtime?.judgeCalls;
  return lowered(owner, config.repo?.verify?.runtime?.judgeCalls) ?? defaultJudgeCalls;
}

/** Takes one call from the run's cap, or says why none is left. */
export type CallAllowance = () => string | undefined;

export function callAllowance(cap: number): CallAllowance {
  const made = { count: 0 };
  return () => {
    if (made.count >= cap) return `the run already made its ${cap} judge-case calls (judgeCalls)`;
    made.count += 1;
    return undefined;
  };
}
