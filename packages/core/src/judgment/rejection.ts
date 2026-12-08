import type { TradeoffDelta } from './tradeoff-deltas.ts';
import type { Judged } from './verdicts.ts';

/** How `tolva/verify` names a rejected head; what follows it says why. */
export const rejectTitle = 'tolva: reject';

/**
 * Why the head is rejected, in one line for its status: each rejecting finding's indicator before
 * and after when the trade-off measured it, else its message.
 */
export function rejectNote(findings: readonly Judged[], deltas: readonly TradeoffDelta[]): string {
  return findings
    .filter((finding) => finding.effect === 'reject')
    .map(
      (finding) => moveOf(deltas.find((delta) => delta.id === finding.subject)) ?? finding.message,
    )
    .join('; ');
}

/** The status title of a rejected head. */
export function rejectedTitle(note: string): string {
  return note ? `${rejectTitle}: ${note}` : rejectTitle;
}

/** Why a status rejected its head, `''` when it says no more; undefined when it did not reject. */
export function rejectionOf(note: string | undefined): string | undefined {
  if (!note?.startsWith(rejectTitle)) return undefined;
  return note.slice(rejectTitle.length).replace(/^:\s*/, '').trim();
}

function moveOf(delta: TradeoffDelta | undefined): string | undefined {
  if (!delta || delta.base === null) return undefined;
  return `\`${delta.id}\` before ${delta.base} ${delta.unit}, after ${delta.head} ${delta.unit}`;
}
