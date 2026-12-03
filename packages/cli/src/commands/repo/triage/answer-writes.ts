import { discussingLabel, parkedLabel, type Answer, type Write, type WriteOf } from '@tolva/core';
import type { Issue } from '@tolva/forge';

export type IdeaVerb = 'discuss' | 'park' | 'drop';

/** What became of an idea once its answer applied. */
export const ideaOutcomes = { discuss: 'discussing', park: 'parked', drop: 'dropped' } as const;

/**
 * Pure: the answer's effect, then the comment saying who chose it. The effect goes first, so a
 * stale idea keeps the answer for the next run: the comment is what later answers count from.
 */
export function ideaAnswerWrites(idea: Issue, verb: IdeaVerb, answer: Answer): Write[] {
  const subject = { kind: 'issue' as const, number: idea.number };
  const common = { subject, expected: { labels: idea.labels }, ...tolva };
  const comment: WriteOf<'comment'> = {
    ...common,
    expected: {},
    kind: 'comment',
    payload: { body: ideaAnswerComment(verb, answer) },
  };
  return [effectOf(idea, verb, common), comment];
}

/** Pure: what tolva says on the idea when it applies an owner's answer. */
export function ideaAnswerComment(verb: IdeaVerb, { by, reason }: Answer): string {
  return [`@${by} chose \`${verb}\`: ${said[verb]}`, ...(reason ? [`Reason: ${reason}`] : [])].join(
    '\n\n',
  );
}

const said: Readonly<Record<IdeaVerb, string>> = {
  discuss: `this idea is now \`${discussingLabel}\`, and its Build discussion happens here.`,
  park:
    `this idea stays open as \`${parkedLabel}\` without discussion. ` +
    '`/tolva discuss` or `/tolva drop` moves it on later.',
  drop: 'tolva closed this idea without building it.',
};

type Common = Pick<Write, 'subject' | 'expected' | 'as' | 'source'>;

function effectOf(idea: Issue, verb: IdeaVerb, common: Common): Write {
  if (verb === 'drop') return { ...common, kind: 'issue-close', payload: {} };
  const parked = idea.labels.includes(parkedLabel) ? [parkedLabel] : [];
  const payload =
    verb === 'discuss'
      ? { add: [discussingLabel], remove: parked }
      : { add: [parkedLabel], remove: [] };
  return { ...common, kind: 'label', payload };
}

const tolva = { as: 'tolva', source: { command: 'repo:triage', action: 'idea' } } as const;
