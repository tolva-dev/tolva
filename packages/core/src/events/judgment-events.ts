import type { Origin } from '../flow/change.ts';
import type { Judged } from '../judgment/verdicts.ts';
import type { EventPayload } from './event-payloads.ts';
import type { EventDraft } from './run-event.ts';

export interface JudgmentScope {
  repo: string;
  pull: number;
  head: string;
  /** The status the verdict is posted as: `tolva/verify` or `tolva/review`. */
  status: string;
  /** Who sent the pull request, so trust rates can group its verdict and overrides. */
  origin?: Origin;
}

type VerdictValue = EventPayload<'verdict'>['verdict'];

/** One `finding` event per judged finding, then the `verdict` that lists their fingerprints. */
export function judgmentEvents(
  scope: JudgmentScope,
  verdict: VerdictValue,
  findings: readonly Judged[],
): EventDraft[] {
  const base = {
    repo: scope.repo,
    subject: { kind: 'pull' as const, number: scope.pull },
    version: scope.head,
  };
  const { status, origin } = scope;
  return [
    ...findings.map((finding) => ({
      ...base,
      kind: 'finding' as const,
      payload: { status, finding },
    })),
    {
      ...base,
      kind: 'verdict',
      payload: { status, ...(origin && { origin }), verdict, findings: byEffect(findings) },
    },
  ];
}

function byEffect(findings: readonly Judged[]): EventPayload<'verdict'>['findings'] {
  const groups = Object.groupBy(findings, (finding) => finding.effect);
  return Object.fromEntries(
    Object.entries(groups).map(([effect, group]) => [
      effect,
      (group ?? []).map((finding) => finding.fingerprint),
    ]),
  );
}
