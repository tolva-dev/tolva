import type { Baseline } from '../base-bundle.ts';

const artifacts = "The base's tests, coverage, SARIF, and SBOM indicators";

/** Which source the base's artifact indicators came from, under the indicator table. */
export function baselineNote(baseline: Baseline | undefined): string[] {
  return baseline ? ['', `${artifacts} ${sourceOf(baseline)}`] : [];
}

function sourceOf(baseline: Baseline): string {
  if (baseline.source === 'bundle')
    return `come from the \`tolva-measure\` bundle its CI recorded${afterWait(baseline.waited)}.`;
  if (baseline.reason === 'no-bundle-option')
    return "are unmeasured: without `--bundle`, the base's CI artifacts are not read.";
  if (baseline.reason === 'timed-out')
    return `are unmeasured: its CI run did not finish within ${duration(baseline.waited)}; re-run Verify once it has.`;
  return 'are unmeasured: its CI recorded no `tolva-measure` bundle.';
}

function afterWait(seconds: number): string {
  return seconds > 0 ? `, after waiting ${duration(seconds)} for its run to finish` : '';
}

function duration(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}
