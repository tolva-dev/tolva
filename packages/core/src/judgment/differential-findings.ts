import { fingerprint } from '../signals/fingerprint.ts';
import { smokeConfigPath } from './smoke-findings.ts';
import type { Finding } from './verdicts.ts';

/** One differential check run on base and head for one input (none when it declares no inputs). */
export interface DifferentialResult {
  name: string;
  run: string;
  input?: string;
  status: 'same' | 'changed';
  /** For a change: one line, such as `exit 0 → 1; stdout differs`. */
  summary?: string;
  /** For a change: the compact diff, base lines `-` and head lines `+`. */
  diff: string[];
  /** For a change: what each side printed or wrote, capped, as filed with an unexplained difference. */
  outputs?: { base: string; head: string };
  /** Where the base's and the head's output were kept, relative to the recordings directory. */
  recordings?: string[];
}

export interface DifferentialOutcome {
  status: 'ran' | 'skipped';
  /** Why the differential checks did not run, shown in the report instead of skipping silently. */
  reason?: string;
  results: DifferentialResult[];
  /** What could not be used, such as an `inputs` glob matching no file. */
  notes: string[];
}

/** A differential check whose head output differs from the base's after normalizing both. */
export function differentialFindings(outcome: DifferentialOutcome | undefined): Finding[] {
  return (outcome?.results ?? [])
    .filter((result) => result.status === 'changed')
    .map(differentialFinding);
}

function differentialFinding(result: DifferentialResult): Finding {
  const on = result.input ? ` on \`${result.input}\`` : '';
  return {
    check: 'runtime',
    kind: 'runtime/behavior-changed',
    severity: 'medium',
    subject: result.input ? `${result.name}: ${result.input}` : result.name,
    message: `Differential check \`${result.name}\`${on} differs from the base (${result.summary ?? 'output differs'})`,
    evidence: { path: result.input ?? smokeConfigPath },
    fingerprint: differenceFingerprint(result),
  };
}

/** The fingerprint of the `runtime/behavior-changed` finding of `result`, which an accept names. */
export function differenceFingerprint(result: Pick<DifferentialResult, 'name' | 'input'>): string {
  return fingerprint('runtime/behavior-changed', result.name, result.input ?? '');
}
