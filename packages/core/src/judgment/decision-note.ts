import type { Judged } from './verdicts.ts';

/** How `tolva/verify` names a head that needs a decision; what follows it says which findings. */
export const decisionTitle = 'tolva: needs a decision';

/** One finding a status asks a decision on, as its title names it. */
export interface AskedDecision {
  kind: string;
  message: string;
}

/**
 * The status title of a head that needs a decision: each deciding finding's kind and message, so
 * Land can settle tolva's own change by policy without reading the report.
 */
export function decidedTitle(findings: readonly Judged[]): string {
  const note = findings
    .filter((finding) => finding.effect === 'decide')
    .map((finding) => `${finding.kind}: ${finding.message.replace(/\s+/g, ' ').trim()}`)
    .join('; ');
  return note ? `${decisionTitle}: ${note}` : decisionTitle;
}

/** The findings a status asks a decision on; empty when it names none, as before kinds were named. */
export function decisionsOf(note: string | undefined): AskedDecision[] {
  if (!note?.startsWith(decisionTitle)) return [];
  return note
    .slice(decisionTitle.length)
    .replace(/^:\s*/, '')
    .split('; ')
    .flatMap((part) => {
      const match = /^([a-z][a-z0-9-]*\/[a-z0-9-]+): (.*)$/.exec(part);
      return match ? [{ kind: match[1] ?? '', message: match[2] ?? '' }] : [];
    });
}
