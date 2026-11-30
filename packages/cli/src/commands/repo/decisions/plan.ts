import {
  builtInTopics,
  decisionFingerprint,
  readDecisionMark,
  readFingerprint,
  type DecisionComment,
  type DecisionMark,
  type Topic,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { Ask } from './asks.ts';
import { createStep, openStep, summaryOf, withdrawn, type DecisionStep } from './steps.ts';

export interface DecisionInputs {
  asks: readonly Ask[];
  /** Issues carrying the decision label, open and closed. */
  issues: readonly Issue[];
  /** Comments on the open decision issues, by issue number. */
  comments: ReadonlyMap<number, readonly DecisionComment[]>;
  /** People whose answers count: commenters with write access. */
  writers: ReadonlySet<string>;
  now: string;
  /** Topics plugins add; the built-in ones are always known. */
  topics?: readonly Topic[];
}

/** A decision issue tolva opened: its decision id and recorded state. */
export interface Tracked {
  issue: Issue;
  id: string;
  mark: DecisionMark;
}

/**
 * Decides, without I/O, the decision issue writes: resolve the open ones, then ask the new ones,
 * at most one new issue per day and none while another is open for the same subject.
 */
export function planDecisions(inputs: DecisionInputs): DecisionStep[] {
  const tracked = inputs.issues.flatMap(trackedOf);
  const open = tracked.filter(({ issue }) => issue.state === 'open');
  const asks = new Map(inputs.asks.map((ask) => [decisionFingerprint(ask.decision), ask]));
  const openSteps = open.map((each) => openStep(each, asks.get(each.id), inputs));
  const fresh = [...asks].filter(([id]) => !open.some((each) => each.id === id));
  return [...openSteps, ...newSteps(fresh, tracked, inputs)];
}

function newSteps(
  fresh: (readonly [string, Ask])[],
  tracked: readonly Tracked[],
  inputs: DecisionInputs,
): DecisionStep[] {
  const quota = askedWithinDay(tracked, inputs.now) ? 0 : 1;
  return fresh.reduce<DecisionStep[]>((steps, [id, ask]) => {
    const created = steps.filter((step) => step.outcome === 'created').length;
    if (settled(id, ask, tracked)) return [...steps, { ...summaryOf(id, ask), outcome: 'settled' }];
    const blocked = created >= quota || subjectOpen(ask, tracked, inputs.topics);
    if (blocked) return [...steps, { ...summaryOf(id, ask), outcome: 'deferred' }];
    return [...steps, createStep(id, ask, inputs)];
  }, []);
}

function trackedOf(issue: Issue): Tracked[] {
  const id = readFingerprint(issue.body);
  const mark = readDecisionMark(issue.body);
  return id && mark ? [{ issue, id, mark }] : [];
}

/** Already answered on this version, or closed by a person: asking again would be noise. */
function settled(id: string, ask: Ask, tracked: readonly Tracked[]): boolean {
  return tracked.some(
    ({ issue, mark, ...each }) =>
      each.id === id &&
      issue.state === 'closed' &&
      mark.resolved !== withdrawn &&
      mark.version === ask.decision.version,
  );
}

function subjectOpen(ask: Ask, tracked: readonly Tracked[], topics: readonly Topic[] = []) {
  const ids = new Set(
    [...topics, ...builtInTopics].map((topic) =>
      decisionFingerprint({ topic: topic.id, subject: ask.decision.subject }),
    ),
  );
  return tracked.some(({ issue, id }) => issue.state === 'open' && ids.has(id));
}

function askedWithinDay(tracked: readonly Tracked[], now: string): boolean {
  return tracked.some(({ mark }) => Date.parse(now) - Date.parse(mark.asked) < day);
}

const day = 86_400_000;
