import {
  answersTo,
  decisionEvents,
  overridesOf,
  parseCommands,
  resolve,
  verdictDecision,
  verdictTopic,
  type Answers,
  type DecisionComment,
  type EventDraft,
  type Override,
} from '@tolva/core';
import { slugOf, type Forge } from '@tolva/forge';

export interface VerdictAnswers {
  overrides: Override[];
  /** Commands that did not count, with why, for the run log. */
  ignored: Answers['ignored'];
  /** Every answer, valid or ignored, and the resolution, as run log events. */
  events: EventDraft[];
}

/** `/tolva accept` and `/tolva reject` answers given on this head by people with write access. */
export async function readVerdictAnswers(
  forge: Forge,
  number: number,
  head: string,
): Promise<VerdictAnswers> {
  const [comments, since] = await Promise.all([
    forge.issueComments(number),
    forge.commitDate(head),
  ]);
  const decision = verdictDecision(number, head, since);
  const answers = answersTo(verdictTopic, decision, comments, await writersAmong(forge, comments));
  const resolution = resolve(verdictTopic, decision, answers.valid, {
    now: new Date().toISOString(),
    version: head,
  });
  return {
    overrides: overridesOf(resolution, head),
    ignored: answers.ignored,
    events: decisionEvents(slugOf(forge.repo), decision, answers, resolution),
  };
}

export async function readOverrides(forge: Forge, number: number, head: string) {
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

async function writersAmong(forge: Forge, comments: readonly DecisionComment[]) {
  const authors = [
    ...new Set(
      comments
        .filter((comment) => parseCommands(comment.body).length > 0)
        .map((comment) => comment.author),
    ),
  ];
  const allowed = await Promise.all(authors.map((author) => forge.canWrite(author)));
  return new Set(authors.filter((_, index) => allowed[index]));
}
