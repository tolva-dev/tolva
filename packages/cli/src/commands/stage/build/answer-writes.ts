import {
  discussingLabel,
  parkedLabel,
  specApprovedLabel,
  type Answer,
  type Write,
  type WriteOf,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';

/** The `spec` answers that end a round of discussion; `choose` feeds the next round instead. */
export type SpecVerb = 'approve' | 'park' | 'drop';

/** What became of a discussed idea once its answer applied. */
export const specOutcomes = { approve: 'approved', park: 'parked', drop: 'dropped' } as const;

/**
 * Pure: the answer's effect, then the comment saying who chose it. The effect goes first, so a
 * stale idea keeps the answer for the next run: the comment is what later answers count from.
 */
export function specAnswerWrites(idea: Issue, answer: Answer & { verb: SpecVerb }, spec?: string) {
  const subject = { kind: 'issue' as const, number: idea.number };
  const common = { subject, expected: { labels: idea.labels }, ...tolva };
  const comment: WriteOf<'comment'> = {
    ...common,
    expected: {},
    kind: 'comment',
    payload: { body: specAnswerComment(answer, spec) },
  };
  return [effectOf(answer.verb, common), comment];
}

/** Pure: what tolva says on the idea when it applies an owner's `spec` answer. */
export function specAnswerComment({ verb, by, reason }: Answer, spec?: string): string {
  const said = verb === 'approve' ? approved(spec) : (others[verb] ?? '');
  return [`@${by} chose \`${verb}\`: ${said}`, ...(reason ? [`Reason: ${reason}`] : [])].join(
    '\n\n',
  );
}

function approved(spec: string | undefined): string {
  return (
    `the spec draft${spec ? ` (revision \`${spec}\`)` : ''} is approved, and this idea is now ` +
    `\`${specApprovedLabel}\`. The discussion stops here; planning the spec into issues and ` +
    'proposing its features as `goal` come next and are not built yet.'
  );
}

const others: Readonly<Record<string, string>> = {
  park:
    `the discussion stops for now and this idea stays open as \`${parkedLabel}\`. ` +
    '`/tolva discuss` resumes it from the summary above, `/tolva drop` closes it.',
  drop: 'tolva closed this idea without building it.',
};

type Common = Pick<Write, 'subject' | 'expected' | 'as' | 'source'>;

function effectOf(verb: SpecVerb, common: Common): Write {
  if (verb === 'drop') return { ...common, kind: 'issue-close', payload: {} };
  const payload =
    verb === 'park'
      ? { add: [parkedLabel], remove: [discussingLabel] }
      : { add: [specApprovedLabel], remove: [] };
  return { ...common, kind: 'label', payload };
}

const tolva = { as: 'tolva', source: { command: 'stage:build', action: 'spec' } } as const;
