import {
  estimateCost,
  subjectText,
  type RunEvent,
  type WorkFacts,
  type WorkItem,
} from '@tolva/core';
import { fromRepository, type OpenPullRequest } from '@tolva/forge';
import { recordedRuntime } from '@tolva/ci/commands/quality/record/runtime.ts';
import { recordsRuntime } from './args.ts';
import { runKey, type RepoHistory } from './history.ts';
import { commands } from './propose.ts';

/** What one repository's items take their facts from, besides what the loops proposed. */
export interface FactInputs {
  history: RepoHistory;
  pulls: readonly OpenPullRequest[];
  /** When a person last wrote a `/tolva` command, per subject text (`pull/154`, `repository`). */
  commands: ReadonlyMap<string, string>;
  /** The earliest default deadline of the repository's open decisions. */
  deadline?: string | undefined;
  /** Whether the record item runs the runtime checks, so its cost is that of runs that did. */
  recordRuntime?: boolean | undefined;
}

/**
 * Pure: the item with the facts its priority reads, and its `cost` from the run log median: review
 * `risk`, `blocks` (pull requests queued behind it in the merge train), `waiting: person` (a
 * `/tolva` command written since its command last ran on the subject), a decision `deadline`, and
 * the score of revise (others' changes before tolva's own) and Improve (its own score). A record
 * item that runs the runtime checks costs what earlier records with runtime results took.
 */
export function withFacts(item: WorkItem, inputs: FactInputs): WorkItem {
  const facts: WorkFacts = {
    ...item.facts,
    ...pullFacts(item, inputs),
    ...kindFacts(item, inputs),
    ...(waiting(item, inputs) && { waiting: 'person' as const }),
  };
  const cost = estimateCost(
    { command: commandOf(item), stage: item.kind },
    costEvents(item, inputs),
  );
  return { ...item, facts, ...(cost && { cost }) };
}

/** The events the estimate reads: for a runtime record, its earlier runtime runs when any. */
function costEvents(item: WorkItem, inputs: FactInputs): readonly RunEvent[] {
  const { events } = inputs.history;
  if (!recordsRuntime(item, inputs)) return events;
  const runtime = events.filter((event) => !isRecordRun(event) || recordedRuntime(event));
  return runtime.some(recordedRuntime) ? runtime : events;
}

function isRecordRun(event: RunEvent): boolean {
  return event.kind === 'command/run' && event.payload.command === commands.record;
}

function pullFacts(item: WorkItem, { history }: FactInputs): WorkFacts {
  if (item.subject.kind !== 'pull') return {};
  const risk = history.risk.get(item.subject.number);
  const blocks = history.behind.get(item.subject.number)?.length ?? 0;
  return { ...(risk && { risk }), ...(blocks > 0 && { blocks }) };
}

function kindFacts(item: WorkItem, inputs: FactInputs): WorkFacts {
  if (item.kind === 'decision' && inputs.deadline) return { deadline: inputs.deadline };
  if (item.kind === 'improve' && inputs.history.improveScore !== undefined)
    return improveFacts(inputs.history.improveScore, inputs.history.improveHotspot);
  if (item.kind !== 'revise' || item.subject.kind !== 'pull') return {};
  const { number } = item.subject;
  const pull = inputs.pulls.find((each) => each.number === number);
  return { score: pull && isOwn(pull, item.repo) ? 0 : 1 };
}

function improveFacts(score: number, hotspot: number | undefined): WorkFacts {
  return { score, ...(hotspot !== undefined && { hotspot }) };
}

/** tolva's own pull requests come from its branches in the repository; everyone else's, forks' too, are external. */
function isOwn(pull: OpenPullRequest, repo: string): boolean {
  return fromRepository(pull, repo) && pull.headRef.startsWith('tolva/');
}

function waiting(item: WorkItem, inputs: FactInputs): boolean {
  const subject = subjectText(item.subject);
  const asked = inputs.commands.get(subject);
  if (asked === undefined) return false;
  const ran = inputs.history.lastRun.get(runKey(commandOf(item), subject));
  return ran === undefined || ran < asked;
}

function commandOf(item: WorkItem): string {
  return commands[item.kind] ?? item.kind;
}
