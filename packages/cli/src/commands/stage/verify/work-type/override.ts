import {
  decisionEvents,
  isOwn,
  workTypeAnswers,
  workTypeDecision,
  workTypeTopic,
  type Answers,
  type EventDraft,
} from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';
import { authorsWhoWrite } from '../../../../runtime/stage/answers.ts';

/**
 * The latest `/tolva type <work-type>` answer on the pull request; the decision events of its
 * `/tolva type` answers are recorded when there are any.
 */
export async function overrideOnPull(
  forge: ForgeView,
  number: number,
  known: readonly string[],
  record: (event: EventDraft) => unknown,
) {
  const comments = await forge.issueComments(number, 'pull');
  const people = comments.filter((comment) => !isOwn(comment.body));
  const writers = await authorsWhoWrite(forge, people);
  const decision = workTypeDecision(number, 'pull');
  const { override, answers } = workTypeAnswers(decision, comments, { writers, known });
  const resolution = override
    ? { state: 'answered' as const, answers: [override] }
    : { state: 'open' as const };
  const own = { ...answers, ignored: answers.ignored.filter(isTypeAnswer) };
  if (own.valid.length + own.ignored.length > 0)
    decisionEvents(slugOf(forge.repo), decision, own, resolution).forEach(record);
  return override && { workType: override.argument, by: override.by };
}

/** The answers the verdict ignored, less the `/tolva type` answers the work-type decision reads. */
export function countedIgnored(ignored: Answers['ignored']): Answers['ignored'] {
  return ignored.filter((answer) => answer.because !== 'not-an-option' || !isTypeVerb(answer));
}

/** Answers to the work-type decision, not the `/tolva accept` or `reject` on the same comments. */
function isTypeAnswer(answer: Answers['ignored'][number]): boolean {
  return answer.because !== 'not-an-option';
}

function isTypeVerb({ verb }: { verb: string }): boolean {
  return workTypeTopic.options.some((option) => option.verb === verb);
}
