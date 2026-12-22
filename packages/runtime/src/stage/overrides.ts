import {
  overridesOf,
  verdictDecision,
  verdictTopic,
  type Answers,
  type EventDraft,
  type Override,
} from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { resolveAnswers, type DecisionState } from './answers.ts';

export interface VerdictAnswers {
  overrides: Override[];
  /** Commands that did not count, with why, for the run log. */
  ignored: Answers['ignored'];
  /** Every answer, valid or ignored, and the resolution, as run log events. */
  events: EventDraft[];
}

/** `/tolva accept` and `/tolva reject` answers given on this head by people with write access. */
export async function readVerdictAnswers(
  forge: ForgeView,
  number: number,
  head: string,
): Promise<VerdictAnswers> {
  const { answers, resolution, events } = await readVerdict(forge, number, head);
  return { overrides: overridesOf(resolution, head), ignored: answers.ignored, events };
}

/** The verdict decision on this head: its answers and resolution. */
export async function readVerdict(
  forge: ForgeView,
  number: number,
  head: string,
): Promise<DecisionState> {
  const [comments, since] = await Promise.all([
    forge.issueComments(number, 'pull'),
    forge.commitDate(head),
  ]);
  return resolveAnswers(forge, verdictTopic, verdictDecision(number, head, since), comments);
}

export async function readOverrides(forge: ForgeView, number: number, head: string) {
  return (await readVerdictAnswers(forge, number, head)).overrides;
}

/** One line per override for reports. */
export function describeOverride(override: Override): string {
  const what =
    override.action === 'reject'
      ? `rejected${override.reason ? `: ${override.reason}` : ''}`
      : `accepted ${override.fingerprint ? `\`${override.fingerprint}\`` : 'all findings'}`;
  return `${what} (by @${override.by})`;
}
