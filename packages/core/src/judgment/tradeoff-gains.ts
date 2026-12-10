import { gainCounts, gainSummary, gainUnits, type GainsOutcome } from './gains.ts';
import { defaultLinesPerGain } from './tradeoff-normalize-policy.ts';
import type { SizeScoring } from './tradeoff-sizing.ts';

/**
 * An untyped pull request's sizing: size-like indicators may grow with the lines its measured
 * gains explain, `linesPerGain` for each entry point, behavior test, and claim it adds, up to the
 * lines it added; without a gain they keep their absolute deltas.
 */
export function explainedScoring(
  untyped: string,
  lines: { base: number; head: number },
  gains: GainsOutcome | undefined,
  linesPerGain = defaultLinesPerGain,
): SizeScoring {
  const added = lines.head - lines.base;
  const units = gainUnits(gains);
  if (added <= 0)
    return { relative: true, reason: `${untyped} did not grow`, growth: lines.head / lines.base };
  if (units === 0)
    return { relative: false, reason: `${untyped} adds no entry point, behavior test, or claim` };
  const explained = Math.min(added, units * linesPerGain);
  const summary = gainSummary(gainCounts(gains).filter((each) => each.added > 0));
  return {
    relative: true,
    reason: `${untyped} gains ${summary}, explaining ${explained} of ${added} added lines at ${linesPerGain} a gain`,
    growth: (lines.base + explained) / lines.base,
    explained: { lines: explained, of: added, gains: units },
  };
}
