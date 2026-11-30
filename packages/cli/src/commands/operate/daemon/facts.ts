import { estimateCost, subjectText, type WorkFacts, type WorkItem } from '@tolva/core';
import type { OpenPullRequest } from '@tolva/forge';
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
}

/**
 * Pure: the item with the facts its priority reads, and its `cost` from the run log median: review
 * `risk`, `blocks` (pull requests queued behind it in the merge train), `waiting: person` (a
 * `/tolva` command written since its command last ran on the subject), a decision `deadline`, and
 * the score of revise (others' changes before tolva's own) and Improve (its own score).
 */
export function withFacts(item: WorkItem, inputs: FactInputs): WorkItem {
  const facts: WorkFacts = {
    ...item.facts,
    ...pullFacts(item, inputs),
    ...kindFacts(item, inputs),
    ...(waiting(item, inputs) && { waiting: 'person' as const }),
  };
  const cost = estimateCost({ command: commandOf(item), stage: item.kind }, inputs.history.events);
  return { ...item, facts, ...(cost && { cost }) };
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
    return { score: inputs.history.improveScore };
  if (item.kind !== 'revise' || item.subject.kind !== 'pull') return {};
  const { number } = item.subject;
  const pull = inputs.pulls.find((each) => each.number === number);
  return { score: pull && isOwn(pull) ? 0 : 1 };
}

/** tolva's own pull requests come from its branches; everyone else's are external. */
function isOwn(pull: OpenPullRequest): boolean {
  return pull.headRef.startsWith('tolva/');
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
