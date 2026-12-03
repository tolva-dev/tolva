import { revisionOf, specTopic, type Write, type WriteOf } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { questionList, runningSummary } from './summary.ts';
import type { RoundResult } from './verdict.ts';

/** One round as it is written: its number, the decisions so far, the result, the spec revision. */
export interface RoundWrite {
  round: number;
  decisions: readonly string[];
  result: RoundResult;
  spec?: string | undefined;
}

/**
 * Pure: the running summary in the idea's body, guarded by the body and labels tolva read, then
 * the round comment. The summary goes first: a body edited meanwhile stops the batch, and the
 * comment, which later rounds count from, waits for a round that can record its state.
 */
export function roundWrites(idea: Issue, round: RoundWrite): Write[] {
  const subject = { kind: 'issue' as const, number: idea.number };
  const summary: WriteOf<'discussion-summary'> = {
    subject,
    expected: { labels: idea.labels, revision: revisionOf(idea.body) },
    ...tolva,
    kind: 'discussion-summary',
    payload: {
      body: runningSummary(round.round, round.decisions, round.result, round.spec),
      round: round.round,
      ...(round.spec && { spec: round.spec }),
    },
  };
  const comment: WriteOf<'comment'> = {
    subject,
    expected: {},
    ...tolva,
    kind: 'comment',
    payload: { body: roundComment(round) },
  };
  return [summary, comment];
}

/** Pure: the comment that asks the round's questions and says how the owners answer. */
export function roundComment({ round, result, spec }: RoundWrite): string {
  const recorded = result.decisionsRecorded.map((line) => `- ${line}`);
  return [
    `**Build round ${round}**`,
    result.summary,
    ...(recorded.length > 0 ? [['Recorded as decided:', '', ...recorded].join('\n')] : []),
    ...(result.questions.length > 0 ? ['**Questions**', questionList(result.questions, true)] : []),
    'Reply in your own words; the next round reads every comment written after this one.',
    answerLines(spec),
  ].join('\n\n');
}

function answerLines(spec: string | undefined): string {
  const verbs = spec ? ['approve', 'park', 'drop'] : ['park', 'drop'];
  const options = specTopic.options.filter((option) => verbs.includes(option.verb));
  const intro = spec
    ? `The spec draft (revision \`${spec}\`) is at the top of this issue. Owners answer with:`
    : 'There is no spec draft yet. Owners can also answer with:';
  return [intro, ...options.map((option) => `- \`/tolva ${option.verb}\`: ${option.summary}`)].join(
    '\n',
  );
}

const tolva = { as: 'tolva', source: { command: 'stage:build', action: 'round' } } as const;
