import { fingerprint } from '../signals/fingerprint.ts';
import type { DiffReport } from '../signals/diff.ts';
import { noEffectKind } from './tradeoff-requirements.ts';
import type { Finding } from './verdicts.ts';

/** The rule and signals an Improve pull request says it fixes, from its marker. */
export interface ClaimedFix {
  rule: string;
  fingerprints: readonly string[];
}

/**
 * A `tradeoff/no-effect` finding when every signal the change claims to fix is still on the head;
 * nothing when it claims none or fixed at least one.
 */
export function claimFindings(quality: DiffReport, claimed: ClaimedFix | undefined): Finding[] {
  if (!claimed || claimed.fingerprints.length === 0) return [];
  const present = new Set(headFingerprints(quality));
  if (!claimed.fingerprints.every((each) => present.has(each))) return [];
  const count = claimed.fingerprints.length;
  return [
    {
      ...{ check: 'tradeoff', kind: noEffectKind, severity: 'medium' },
      subject: claimed.rule,
      message: `The change claims to fix ${count} \`${claimed.rule}\` signal(s), and all ${count} remain on the head`,
      fingerprint: fingerprint(noEffectKind, 'claimed', claimed.rule),
    },
  ];
}

function headFingerprints(quality: DiffReport): string[] {
  return quality.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals.map((each) => each.fingerprint)),
  );
}
