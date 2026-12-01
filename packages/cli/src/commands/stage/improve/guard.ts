import type { DifferentialOutcome, DifferentialResult } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { verifyDifferential } from '../verify/runtime/differential.ts';

export type Guarded = { ok: true; note?: string } | { ok: false; detail: string };

/**
 * Improve's behavior guard: the base branch's differential checks run on `base` and the fixed
 * `head` before a pull request opens; any changed output keeps it from opening.
 */
export async function guardBehavior(
  ctx: CommandContext,
  base: string,
  head: string,
): Promise<Guarded> {
  const outcome = await verifyDifferential(ctx, { policy: base, base, head }, 'improve');
  return guarded(outcome);
}

export function guarded(outcome: DifferentialOutcome | undefined): Guarded {
  if (!outcome) return { ok: true };
  if (outcome.status === 'skipped')
    return {
      ok: true,
      note: `**Behavior guard**: differential checks skipped: ${outcome.reason}.`,
    };
  const changed = outcome.results.filter((result) => result.status === 'changed');
  if (changed.length > 0)
    return { ok: false, detail: `the fix changes behavior: ${changed.map(described).join('; ')}` };
  const runs = outcome.results.length;
  return { ok: true, note: `**Behavior guard**: ${runs} differential run(s) same as the base.` };
}

function described(result: DifferentialResult): string {
  const on = result.input ? ` on \`${result.input}\`` : '';
  return `\`${result.name}\`${on} (${result.summary ?? 'output differs'})`;
}
