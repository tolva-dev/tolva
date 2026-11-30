import { askedEvent, decisionFingerprint, topicOf, type EventDraft, type Topic } from '@tolva/core';
import type { Ask } from './asks.ts';
import type { DecisionResult } from './steps.ts';

/** `decision/asked` for each decision whose issue this run opened. */
export function askedEvents(
  repo: string,
  asks: readonly Ask[],
  results: readonly DecisionResult[],
  topics: readonly Topic[] = [],
): EventDraft[] {
  const byId = new Map(asks.map((ask) => [decisionFingerprint(ask.decision), ask]));
  return results
    .filter((result) => result.outcome === 'created' && result.number !== undefined)
    .flatMap((result) => {
      const ask = byId.get(result.id);
      const topic = ask && topicOf(ask.decision.topic, topics);
      if (!ask || !topic) return [];
      const asking = { question: ask.question, where: `issue/${result.number}` };
      return [askedEvent(repo, ask.decision, topic, asking)];
    });
}
