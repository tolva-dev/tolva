import { continues, writeEffect, type Effect } from '@tolva/core';
import type { ForgeView, Issue } from '@tolva/forge';
import type { Registry } from '../../../runtime/registry.ts';
import { throwFailure } from '../../../runtime/writer/writer.ts';
import { specAnswerWrites, specOutcomes, type SpecVerb } from './answer-writes.ts';
import { specAnswers, type SpecAnswers } from './answers.ts';
import { roundContext, type readModel } from './context.ts';
import { discussionOf } from './due.ts';
import { roundDue } from './ideas.ts';
import { stoppedReason, takeRound, type RoundRun } from './round.ts';

/** What one run did with one discussed idea. */
export interface IdeaRound {
  number: number;
  outcome:
    | 'round'
    | (typeof specOutcomes)[SpecVerb]
    | 'features-proposed'
    | 'features-merged'
    | 'plan-opened'
    | 'plan-partial'
    | 'planned'
    | 'waiting'
    | 'skipped'
    | 'failed'
    | 'deferred';
  round?: number;
  questions?: number;
  /** The spec revision the round drafted, or the one an answer was bound to. */
  spec?: string;
  by?: string;
  /** The feature pull request of an approved idea. */
  pull?: number;
  /** The planned issues of a goal idea that are open so far, in plan order. */
  issues?: number[];
  reason?: string;
}

export interface IdeaRun extends RoundRun {
  forge: ForgeView;
  model(): Promise<Awaited<ReturnType<typeof readModel>>>;
  /** The registry loaded for the repository: its work types, recipes, and ecosystems. */
  registry(): Promise<Registry>;
}

/**
 * One idea: an owner's ending `spec` answer applies first; otherwise a round is taken when it is
 * due, and the idea waits for the owners when it is not.
 */
export async function buildIdea(
  idea: Issue,
  run: IdeaRun,
): Promise<{ idea: IdeaRound; effects: Effect[] }> {
  const { comments, writers } = await discussionOf(run.forge, idea);
  const answers = specAnswers(idea, comments, {
    writers,
    now: new Date().toISOString(),
    repo: run.repo,
  });
  if (answers.ending) return applyAnswer(idea, answers, run);
  if (!roundDue(idea, comments, writers))
    return { idea: { number: idea.number, outcome: 'waiting' }, effects: [] };
  const context = await roundContext(await run.model(), idea, comments, writers);
  const { effects, ...taken } = await takeRound(context, run, answers.events);
  return { idea: { number: idea.number, ...taken }, effects };
}

async function applyAnswer(idea: Issue, answers: SpecAnswers, run: IdeaRun) {
  const ending = answers.ending as NonNullable<SpecAnswers['ending']>;
  answers.events.forEach(run.ctx.events.record);
  const records = await run.writer.write(specAnswerWrites(idea, ending, answers.spec));
  throwFailure(records);
  const stopped = records.find((record) => !continues(record.outcome));
  const { verb, by } = ending;
  const outcome = stopped
    ? { outcome: 'deferred' as const, reason: stoppedReason(stopped) }
    : { outcome: specOutcomes[verb] };
  const spec = answers.spec ? { spec: answers.spec } : {};
  return {
    idea: { number: idea.number, by, ...spec, ...outcome },
    effects: records.map(writeEffect),
  };
}
