import { order, type WorkItem } from '@tolva/core';
import type { ChangeTrigger } from '@tolva/forge';
import type { Release } from '../../../runtime/locks/subject.ts';
import type { Admit } from './admit.ts';
import { casesChecked } from './cases-due.ts';
import { withFacts } from './facts.ts';
import { readHistory } from './history.ts';
import { claimsOf, defaultLimits } from './limits.ts';
import { propose, worthRunning, type Loop } from './propose.ts';
import { runQueue } from './queue.ts';
import type { QueueWatch, Reservations } from './running.ts';
import { commandTimes, scopeOf, triggerOf } from './scope.ts';
import { runItem } from './run-item.ts';
import type { Settled } from './settled.ts';
import { sweep, type SweepDependencies, type SweptRepository } from './sweep.ts';

export type { Loop } from './propose.ts';

export interface PassDependencies extends SweepDependencies {
  loops: Loop[];
  /** Worktrees in use at once, and repositories swept at once; forge-only items are not limited. */
  jobs: number;
  dryRun: boolean;
  /** The agent runners `pickAgents` uses, reviewer first, to limit calls per runner. */
  agentRunners: string[];
  runCommand(argv: string[], cwd: string): Promise<Ran>;
  /** Budgets, write rates, and the hold; every item is admitted without it. */
  admit?: Admit;
  /** The comments the watch saw per repository, for `waiting: person`. */
  comments?(slug: string): readonly ChangeTrigger[];
  /** Deadlines of running items, their stuck reports, and the daemon's status. */
  queueWatch?: QueueWatch;
  /** Subjects and resources unsettled items of earlier passes still hold. */
  reserved?: Reservations;
  /** Holds a subject's lock (`holdSubject`) while its item runs; items run unlocked without it. */
  holdSubject?(key: string): Promise<Release>;
  /** Pull request items a sweep can leave while their head and base stay put; none without it. */
  settled?: Settled;
}

export interface Ran {
  code: number;
  output: string;
  /** The run id the command's events carry. */
  run?: string;
  durationMs?: number;
}

/** The repositories a triggered pass reads, each with the triggers that named it. */
export type Triggered = ReadonlyMap<string, readonly ChangeTrigger[]>;

/**
 * One pass: sweep every repository (or, triggered, only those with triggers), let the loops
 * propose, keep what the triggers name, fill in the facts, order the items, and run them.
 */
export async function runPass(
  deps: PassDependencies,
  triggered?: Triggered,
): Promise<{ slug: string; path: string }[]> {
  const swept = await sweep(deps, triggered && new Set(triggered.keys()));
  const policies = Object.fromEntries(swept.map(({ slug, policy }) => [slug, policy]));
  const items = swept.flatMap((each) => itemsOf(each, deps, triggered?.get(each.slug)));
  const repos = new Map(swept.map((each) => [each.slug, each]));
  const { admit } = deps;
  await runQueue(
    order(items, policies, new Date()).map(({ item }) => item),
    {
      limits: { ...defaultLimits, worktrees: Math.max(1, deps.jobs) },
      claims: (item) => claimsOf(item, deps.agentRunners),
      run: (item) => runItem(item, repos.get(item.repo) ?? { path: '' }, deps),
      stopping: deps.stopping,
      ...(deps.queueWatch && { watch: deps.queueWatch }),
      ...(deps.reserved && { reserved: deps.reserved }),
      ...(admit && { admit: (item: WorkItem) => admit(item, admissionOf(repos.get(item.repo))) }),
    },
  );
  return swept.map(({ slug, path }) => ({ slug, path }));
}

function itemsOf(
  swept: SweptRepository,
  deps: PassDependencies,
  triggers: readonly ChangeTrigger[] | undefined,
): WorkItem[] {
  const history = readHistory(deps.read, swept.slug);
  const seen = [...(deps.comments?.(swept.slug) ?? []), ...(triggers ?? [])];
  const inputs = {
    history,
    pulls: swept.pulls,
    commands: new Map(
      commandTimes(seen, swept.pulls).toSorted(([, a], [, b]) => a.localeCompare(b)),
    ),
    deadline: swept.deadline,
    recordRuntime: swept.recordRuntime,
  };
  const proposed = propose(swept, deps.loops)
    .map((item) => withFacts(item, inputs))
    .filter((item) => worthRunning(item, swept) && !casesChecked(item, history.events));
  if (!triggers) return unsettled(proposed, swept, deps);
  const scope = scopeOf(triggers, swept.pulls, history);
  return proposed.flatMap((item) => {
    const trigger = triggerOf(item, scope);
    return trigger ? [{ ...item, source: { trigger } }] : [];
  });
}

/** A sweep's items without those settled on the head and base they would run on. */
function unsettled(items: WorkItem[], swept: SweptRepository, deps: PassDependencies): WorkItem[] {
  const kept = items.filter((item) => !deps.settled?.holds(item, swept.base));
  const left = items.length - kept.length;
  if (left > 0) deps.log({ event: 'settled', repo: swept.slug, items: left });
  return kept;
}

function admissionOf(swept: SweptRepository | undefined) {
  return { ...swept?.limits, held: swept?.held, quota: swept?.quota?.(), policy: swept?.policy };
}
