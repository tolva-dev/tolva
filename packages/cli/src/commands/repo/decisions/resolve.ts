import { answersTo, resolve, type Decision, type Topic } from '@tolva/core';
import { holdLabel } from '@tolva/forge';
import type { Ask } from './asks.ts';
import { resolutionComment } from './body.ts';
import { effectWrites, type Chosen } from './effects.ts';
import type { DecisionInputs, Tracked } from './plan.ts';
import type { DecisionStep } from './steps.ts';
import { refreshWrites, resolutionWrites, versionOf } from './writes.ts';

/** Options whose effect is holding tolva; every other option closes the issue. */
const holdingOptions = new Set(['breach:hold']);

/** Reads the answers on an open issue and refreshes it, or applies the chosen option. */
export function resolveOpen(
  tracked: Tracked,
  ask: Ask,
  topic: Topic,
  inputs: DecisionInputs,
): DecisionStep {
  const { issue, id, mark } = tracked;
  const decision = askedDecision(tracked, ask);
  const comments = inputs.comments.get(issue.number) ?? [];
  const answers = answersTo(topic, decision, comments, inputs.writers).valid;
  const current = versionOf(ask);
  const resolution = resolve(topic, decision, answers, { now: inputs.now, ...current });
  const base = { id, topic: topic.id, number: issue.number };
  if (resolution.state === 'answered') {
    const [first] = resolution.answers;
    return { ...base, ...apply(tracked, ask, topic, first ?? { verb: '' }) };
  }
  if (resolution.state === 'defaulted')
    return { ...base, ...apply(tracked, ask, topic, { verb: resolution.verb }) };
  const next =
    resolution.state === 'superseded' ? { since: inputs.now, asked: mark.asked, ...current } : mark;
  const writes = refreshWrites(tracked, ask, topic, { ...next, topic: topic.id });
  return { ...base, outcome: writes.length > 0 ? 'updated' : 'unchanged', writes };
}

/** The decision as it was asked in the issue: its version and when that was. */
function askedDecision({ mark }: Tracked, ask: Ask): Decision {
  return {
    topic: ask.decision.topic,
    subject: ask.decision.subject,
    ...(mark.version !== undefined && { version: mark.version }),
    since: mark.since,
    askedAt: mark.since,
  };
}

function apply(tracked: Tracked, ask: Ask, topic: Topic, chosen: Chosen) {
  const { verb, by } = chosen;
  const hold = holdingOptions.has(`${topic.id}:${verb}`) ? holdLabel : undefined;
  const recorded = ask.asker !== undefined && !ask.asker.apply;
  const comment = resolutionComment(topic, verb, by, recorded);
  const effects = effectWrites(tracked, ask, chosen);
  return {
    outcome: hold ? ('held' as const) : ('closed' as const),
    applied: { verb, ...(by && { by }) },
    writes: resolutionWrites(tracked, verb, comment, { hold, effects }),
  };
}
