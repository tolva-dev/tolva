import {
  answersTo,
  decisionEvents,
  resolve,
  specDecision,
  specTopic,
  type Answer,
  type DecisionComment,
  type EventDraft,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { SpecVerb } from './answer-writes.ts';

/** The owners' answers on one discussed idea since the last round, with their run log events. */
export interface SpecAnswers {
  /** The answer that ends the round, if one does: `drop`, else `park`, else `approve`. */
  ending?: Answer & { verb: SpecVerb };
  /** The spec revision the answers are bound to, when there is a draft. */
  spec?: string;
  events: EventDraft[];
}

/** The order in which ending answers win: stopping is always safe, approving needs a draft. */
const precedence: readonly SpecVerb[] = ['drop', 'park', 'approve'];

/**
 * Pure: the `spec` decision's answers on an idea. Only valid answers written since tolva's last
 * comment count; `approve` counts only while the body records a spec draft.
 */
export function specAnswers(
  idea: Issue,
  comments: readonly DecisionComment[],
  { writers, now, repo }: { writers: ReadonlySet<string>; now: string; repo: string },
): SpecAnswers {
  const decision = specDecision(idea.number, idea.body, comments);
  const answers = answersTo(specTopic, decision, comments, writers);
  const version = decision.version;
  const resolution = resolve(specTopic, decision, answers.valid, {
    now,
    ...(version && { version }),
  });
  const events = decisionEvents(repo, decision, answers, resolution);
  const valid = resolution.state === 'answered' ? resolution.answers : [];
  const ending = precedence
    .filter((verb) => verb !== 'approve' || version !== undefined)
    .flatMap((verb) => valid.filter((answer) => answer.verb === verb))
    .at(0);
  return {
    ...(ending && { ending: { ...ending, verb: ending.verb as SpecVerb } }),
    ...(version && { spec: version }),
    events,
  };
}
