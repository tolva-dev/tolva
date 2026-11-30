import { decisionMarker, type DecisionMark, type Topic } from '@tolva/core';
import type { IssueDraft } from '../../../runtime/issues/issues.ts';
import type { Ask } from './asks.ts';

export const decisionLabel = 'tolva:decision';

/** The issue a decision is asked in: question, facts, answer commands, and the stated default. */
export function decisionDraft(id: string, ask: Ask, topic: Topic, mark: DecisionMark): IssueDraft {
  return {
    fingerprint: id,
    title: ask.title,
    body: [ask.question, ask.context.join('\n'), answerLines(topic), defaultLine(topic, mark)]
      .filter(Boolean)
      .join('\n\n'),
    labels: [decisionLabel],
    markers: [decisionMarker(mark)],
  };
}

/** What tolva says when it applies an option, and whether the effect is only recorded. */
export function resolutionComment(
  topic: Topic,
  verb: string,
  by: string | undefined,
  recorded = false,
): string {
  const who = by ? `@${by} chose` : 'Nobody answered in time, so tolva applied the default';
  const summary = topic.options.find((option) => option.verb === verb)?.summary ?? verb;
  const note = recordedOnly[`${topic.id}:${verb}`] ?? (recorded ? recordedAnswer : undefined);
  return [`${who} \`${verb}\`: tolva will ${summary}.`, note].filter(Boolean).join('\n\n');
}

const recordedAnswer =
  'No plugin acts on this option; the answer is recorded here and in the run log.';

export const withdrawnComment =
  'tolva no longer needs this decision: the condition behind it is gone. It will ask again if it ' +
  'comes back.';

const recordedOnly: Record<string, string> = {
  'breach:accept':
    'The tolerance in the configuration is not changed automatically yet; the answer is recorded ' +
    'here and in the run log, and tolva will not ask again while the value stays the same.',
  'suppression:accept':
    'tolva does not apply suppressions from decision issues yet; the answer is recorded here and ' +
    'in the run log.',
};

function answerLines({ options }: Topic): string {
  return [
    'Answer with one of these commands on its own line in a comment; only people with write ' +
      'access count:',
    '',
    ...options.map(
      (option) => `- \`/tolva ${option.verb} [reason]\`: ${option.summary ?? option.verb}`,
    ),
  ].join('\n');
}

function defaultLine({ default: fallback, options }: Topic, { since }: DecisionMark): string {
  if (fallback.verb === 'wait' || fallback.afterDays === undefined)
    return 'Without an answer, tolva waits: nothing changes and this issue stays open.';
  const deadline = new Date(Date.parse(since) + fallback.afterDays * day).toISOString();
  const summary = options.find((option) => option.verb === fallback.verb)?.summary;
  return (
    `Without an answer by ${deadline.slice(0, 10)}, tolva applies \`${fallback.verb}\`` +
    `${summary ? `: it will ${summary}` : ''}.`
  );
}

const day = 86_400_000;
