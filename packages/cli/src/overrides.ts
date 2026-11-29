import { bindOverrides, overrideCandidates, type Override } from '@tolva/core';
import type { Forge } from '@tolva/forge';

/** `/tolva accept` and `/tolva reject` comments given on this head by people with write access. */
export async function readOverrides(forge: Forge, number: number, head: string) {
  const [comments, since] = await Promise.all([
    forge.issueComments(number),
    forge.commitDate(head),
  ]);
  const candidates = overrideCandidates(comments, since);
  return bindOverrides(candidates, head, await writersAmong(forge, candidates));
}

/** One line per override for reports. */
export function describeOverride(override: Override): string {
  const what =
    override.action === 'reject'
      ? `rejected${override.reason ? `: ${override.reason}` : ''}`
      : `accepted ${override.fingerprint ? `\`${override.fingerprint}\`` : 'all findings'}`;
  return `${what} (by @${override.by})`;
}

async function writersAmong(forge: Forge, candidates: readonly { author: string }[]) {
  const authors = [...new Set(candidates.map((candidate) => candidate.author))];
  const allowed = await Promise.all(authors.map((author) => forge.canWrite(author)));
  return new Set(authors.filter((_, index) => allowed[index]));
}
