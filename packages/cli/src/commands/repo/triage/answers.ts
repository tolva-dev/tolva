import {
  answersTo,
  continues,
  asksIdeaDecision,
  decisionEvents,
  ideaDecision,
  ideaTopic,
  resolve,
  writeEffect,
  type Answer,
  type DecisionComment,
  type Effect,
  type EventDraft,
} from '@tolva/core';
import { slugOf, type ForgeView, type Issue } from '@tolva/forge';
import { writersAmong } from '../../../runtime/stage/answers.ts';
import { throwFailure, type Writer } from '../../../runtime/writer/writer.ts';
import { ideaAnswerWrites, ideaOutcomes, type IdeaVerb } from './answer-writes.ts';

export interface IdeaAnswer {
  number: number;
  verb: IdeaVerb;
  by: string;
  /** What became of the idea, or `deferred` when a write did not go through (`reason`). */
  outcome: (typeof ideaOutcomes)[IdeaVerb] | 'deferred';
  reason?: string;
}

interface Chosen {
  idea: Issue;
  answer: Answer & { verb: IdeaVerb };
  events: EventDraft[];
}

/**
 * Applies the owners' answers on triaged ideas: `discuss`, `park`, or `drop`, the first valid one
 * unless a `drop` stops it. Only answered ideas are recorded and written; the rest keep waiting.
 */
export async function applyIdeaAnswers(
  forge: ForgeView,
  writer: Writer,
  ideas: readonly Issue[],
  record: (event: EventDraft) => void,
): Promise<{ answers: IdeaAnswer[]; effects: Effect[] }> {
  const asking = ideas.filter((idea) => idea.state === 'open' && asksIdeaDecision(idea.labels));
  const comments = await Promise.all(
    asking.map((idea) => forge.issueComments(idea.number, 'issue')),
  );
  const writers = await writersAmong(forge, comments.flat());
  const now = new Date().toISOString();
  const repo = slugOf(forge.repo);
  const chosen = asking.flatMap((idea, index) =>
    chosenOn(idea, comments[index] ?? [], { writers, now, repo }),
  );
  chosen.forEach((each) => each.events.forEach(record));
  return applyEach(writer, chosen);
}

/** Pure: the answer chosen on one idea, with its run log events; none while it is open. */
export function chosenOn(
  idea: Issue,
  comments: readonly DecisionComment[],
  { writers, now, repo }: { writers: ReadonlySet<string>; now: string; repo: string },
): Chosen[] {
  const decision = ideaDecision(idea.number, comments);
  const answers = answersTo(ideaTopic, decision, comments, writers);
  const resolution = resolve(ideaTopic, decision, answers.valid, { now });
  if (resolution.state !== 'answered') return [];
  const [answer] = resolution.answers;
  if (!answer || !isIdeaVerb(answer.verb)) return [];
  const events = decisionEvents(repo, decision, answers, resolution);
  return [{ idea, answer: { ...answer, verb: answer.verb }, events }];
}

async function applyEach(writer: Writer, chosen: readonly Chosen[]) {
  const applied = await chosen.reduce<Promise<{ answer: IdeaAnswer; effects: Effect[] }[]>>(
    async (pending, each) => [...(await pending), await applyOne(writer, each)],
    Promise.resolve([]),
  );
  return {
    answers: applied.map((each) => each.answer),
    effects: applied.flatMap((each) => each.effects),
  };
}

async function applyOne(writer: Writer, { idea, answer }: Chosen) {
  const records = await writer.write(ideaAnswerWrites(idea, answer.verb, answer));
  throwFailure(records);
  const { verb, by } = answer;
  const stopped = records.find((record) => !continues(record.outcome));
  const outcome = stopped
    ? { outcome: 'deferred' as const, reason: `${stopped.outcome}: ${stopped.reason ?? ''}` }
    : { outcome: ideaOutcomes[verb] };
  return {
    answer: { number: idea.number, verb, by, ...outcome },
    effects: records.map(writeEffect),
  };
}

function isIdeaVerb(verb: string): verb is IdeaVerb {
  return Object.hasOwn(ideaOutcomes, verb);
}
