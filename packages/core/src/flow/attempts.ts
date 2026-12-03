/** How one attempt of an edit step did, as best-of-N compares them. */
export interface AttemptScore {
  index: number;
  /** The step's gate: its checks passed and it left the evidence it requires. */
  passed: boolean;
  /** Signals the attempt's head has that the base did not; undefined when it could not be measured. */
  newSignals: number | undefined;
  /** Product lines the attempt changed; tests, documentation, and generated files left out. */
  diffLines: number;
}

/**
 * Pure: the attempt best-of-N keeps: a passing gate first, then the fewest new signals (an attempt
 * whose signals could not be measured is unknown, so after every measured one), then the smallest
 * product diff, then the earliest. Undefined when nothing was attempted.
 */
export function pickAttempt(scores: readonly AttemptScore[]): AttemptScore | undefined {
  return [...scores].sort(compareAttempts)[0];
}

/** Pure: the order `pickAttempt` ranks attempts in, best first. */
export function compareAttempts(a: AttemptScore, b: AttemptScore): number {
  return (
    Number(b.passed) - Number(a.passed) ||
    compareSignals(a.newSignals, b.newSignals) ||
    a.diffLines - b.diffLines ||
    a.index - b.index
  );
}

function compareSignals(a: number | undefined, b: number | undefined): number {
  if (a === undefined || b === undefined) return Number(a === undefined) - Number(b === undefined);
  return a - b;
}
