import { parseCommands, type WorkItem, type WorkKind } from '@tolva/core';
import type { ChangeTrigger, OpenPullRequest } from '@tolva/forge';
import type { RepoHistory } from './history.ts';

/** What triggers name in one repository: pull requests and repository kinds, each with why. */
export interface Scope {
  pulls: ReadonlyMap<number, string>;
  repository: ReadonlyMap<WorkKind, string>;
}

/**
 * Pure: the subjects a repository's triggers mark to re-read. An updated pull request or finished
 * checks queue that pull request; a `/tolva` command queues its pull request, or the decisions
 * and triage (which applies idea answers) when it was written on an issue; any comment on an
 * issue queues a Build round, which runs only for a discussion due one; a merge to the default
 * branch queues `record`, `promote`, Build's implementation, and the train's next heads, the pull requests whose latest
 * Land run was queued.
 */
export function scopeOf(
  triggers: readonly ChangeTrigger[],
  pulls: readonly OpenPullRequest[],
  history: RepoHistory,
): Scope {
  const open = new Set(pulls.map((pull) => pull.number));
  const commands = triggers.filter((t) => t.kind === 'comment' && isCommand(t.body));
  const moved = triggers.some((trigger) => trigger.kind === 'base-moved');
  const queued = [...history.behind.values()].flat();
  const named = [
    ...triggers.flatMap(pullTrigger),
    ...commands.flatMap((t) => (open.has(numberOf(t)) ? [[numberOf(t), 'command'] as const] : [])),
    ...(moved ? queued.map((number) => [number, 'base-merged'] as const) : []),
  ];
  const onIssues = commands.some((trigger) => !open.has(numberOf(trigger)));
  const discussed = triggers.some((t) => t.kind === 'comment' && !open.has(numberOf(t)));
  const repository = [
    ...(moved ? baseMerged.map((kind) => [kind, 'base-merged'] as const) : []),
    ...(onIssues ? [['decision', 'command'] as const, ['triage', 'command'] as const] : []),
    ...(discussed ? [['build-round', 'comment'] as const] : []),
  ];
  return { pulls: new Map(named.toReversed()), repository: new Map(repository) };
}

const baseMerged = ['record', 'promote', 'build-implement', 'release'] as const;

/** Why the item is in scope, or undefined when no trigger names it. */
export function triggerOf(item: WorkItem, scope: Scope): string | undefined {
  if (item.subject.kind === 'pull') return scope.pulls.get(item.subject.number);
  if (item.subject.kind === 'repository') return scope.repository.get(item.kind);
  return undefined;
}

/** `/tolva` command times per subject text, from the comments the triggers carry. */
export function commandTimes(
  triggers: readonly ChangeTrigger[],
  pulls: readonly OpenPullRequest[],
): [string, string][] {
  const open = new Set(pulls.map((pull) => pull.number));
  return triggers.flatMap((trigger) =>
    trigger.kind === 'comment' && isCommand(trigger.body)
      ? [[open.has(trigger.number) ? `pull/${trigger.number}` : 'repository', trigger.at]]
      : [],
  );
}

function pullTrigger(trigger: ChangeTrigger): (readonly [number, string])[] {
  if (trigger.kind === 'pull-updated')
    return [[trigger.number, trigger.head ? 'new-head' : 'pull-updated']];
  if (trigger.kind === 'checks-completed') return [[trigger.number, 'check-completed']];
  return [];
}

function isCommand(body: string): boolean {
  return parseCommands(body).length > 0;
}

function numberOf(trigger: ChangeTrigger): number {
  return 'number' in trigger ? trigger.number : 0;
}
