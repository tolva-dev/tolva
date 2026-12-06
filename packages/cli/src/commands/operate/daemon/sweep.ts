import {
  asksIdeaDecision,
  ideaLabel,
  quotaReason,
  type SchedulerPolicy,
  type Topic,
} from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { RepoLimits } from './admission.ts';
import { buildCounts, type BuildSources } from './build-counts.ts';
import { decisionDeadline } from './deadline.ts';
import { pausedUntil, type QuotaReader } from './quota.ts';
import type { IdeaCounts, Swept } from './propose.ts';
import { untriagedIdeas } from '../../repo/triage/ideas.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';

export interface SweptRepository extends Swept {
  policy: SchedulerPolicy;
  limits: RepoLimits;
  /** Why writes are stopped for the repository (`tolva:hold`), when they are. */
  held?: string | undefined;
  /** The earliest default deadline of its open decisions, when the decisions loop runs. */
  deadline?: string | undefined;
  /** What its forge credential has left of the rate limit, read live. */
  quota?: QuotaReader | undefined;
}

export interface SweepDependencies extends BuildSources {
  repositories: string[];
  jobs: number;
  clone(slug: string): Promise<string>;
  forgeFor(path: string): Promise<Forge>;
  /** Removes refs and branches in the clone no open pull request needs; returns what went. */
  pruneRefs?(path: string, open: readonly number[]): Promise<string[]>;
  /** The repository's `scheduler` policy, read from the default branch in its clone. */
  readPolicy(path: string): Promise<SchedulerPolicy>;
  /** The repository's own budgets and write limits, read the same way; none without it. */
  readLimits?(path: string): Promise<RepoLimits>;
  /** Whether the record item runs the runtime checks, read the same way; never without it. */
  readRecordRuntime?(path: string): Promise<boolean>;
  /** Whether to read the open decisions' deadlines, which only the decisions loop uses. */
  decisions?: boolean;
  /** Whether to count the open ideas, which only the triage loop uses. */
  triage?: boolean;
  /** Whether to count discussions due a round and issues ready to implement (the build loop). */
  build?: boolean;
  /** Features with uncovered claims on the clone's default branch, read when the cases loop runs. */
  readUncovered?(path: string): Promise<number>;
  /** Whether the default branch opts in to proposed claims (`features.propose`), read the same way. */
  readProposeClaims?(path: string): Promise<boolean>;
  /** Whether the release loop has work in the clone, read when the release loop runs. */
  readRelease?(path: string, forge: Forge): Promise<boolean>;
  /** The decision topics plugins registered, so their deadlines count too. */
  topics?: readonly Topic[];
  log(event: Record<string, unknown>): void;
  stopping(): boolean;
  now?(): Date;
}

/**
 * Reads every repository once (or only those named): refreshes its clone, lists its open non-draft
 * pull requests, and reads its scheduler policy and hold, `jobs` repositories at a time. A
 * repository that fails is logged and left out of this pass, and so is one whose forge quota is
 * exhausted, until it resets.
 */
export async function sweep(
  deps: SweepDependencies,
  only?: ReadonlySet<string>,
): Promise<SweptRepository[]> {
  const repositories = deps.repositories.filter((slug) => !only || only.has(slug));
  const queue = [...repositories];
  const swept: SweptRepository[] = [];
  const worker = async (): Promise<void> => {
    const slug = queue.shift();
    if (slug === undefined || deps.stopping()) return;
    await sweepOne(slug, deps)
      .then((each) => each && swept.push(each))
      .catch((error: unknown) =>
        deps.log({ event: 'error', repo: slug, message: messageOf(error) }),
      );
    return worker();
  };
  await Promise.all(Array.from({ length: Math.max(1, deps.jobs) }, worker));
  return repositories.flatMap((slug) => swept.filter((each) => each.slug === slug));
}

async function sweepOne(
  slug: string,
  deps: SweepDependencies,
): Promise<SweptRepository | undefined> {
  const path = await deps.clone(slug);
  const forge = await deps.forgeFor(path);
  const quota = forge.quota && (() => forge.quota?.());
  const until = pausedUntil(quota, deps.now?.() ?? new Date());
  if (until) return void deps.log({ event: 'limited', repo: slug, reason: quotaReason, until });
  const open = await forge.openPullRequests();
  await pruneRefs(slug, path, open, deps);
  const pulls = open.filter((pull) => !pull.draft);
  const policy = await deps.readPolicy(path);
  const limits = (await deps.readLimits?.(path)) ?? {};
  const recordRuntime = (await deps.readRecordRuntime?.(path)) ?? false;
  const held = await heldBy(forge);
  const deadline = deps.decisions ? await decisionDeadline(forge, deps.topics) : undefined;
  const ideas = deps.triage ? await ideaCounts(forge) : undefined;
  const wip = limits.buildWip;
  const build = deps.build ? await buildCounts({ slug, path, wip }, forge, deps) : {};
  const uncovered = await deps.readUncovered?.(path);
  const proposeClaims = (await deps.readProposeClaims?.(path)) ?? false;
  const release = await deps.readRelease?.(path, forge);
  const base = await deps.readHead?.(path).catch(() => undefined);
  deps.log({ event: 'pass', repo: slug, pulls: pulls.map((pull) => pull.number) });
  const counts = { ideas, ...build, recordRuntime, uncovered, proposeClaims, release };
  return { slug, path, base, pulls, policy, limits, held, deadline, quota, ...counts };
}

async function pruneRefs(
  slug: string,
  path: string,
  open: readonly { number: number }[],
  deps: SweepDependencies,
): Promise<void> {
  const removed =
    (await deps.pruneRefs?.(
      path,
      open.map((pull) => pull.number),
    )) ?? [];
  if (removed.length > 0) deps.log({ event: 'pruned', repo: slug, refs: removed });
}

async function ideaCounts(forge: Forge): Promise<IdeaCounts> {
  const open = await forge.openIssues(ideaLabel);
  const asking = open.filter((idea) => idea.state === 'open' && asksIdeaDecision(idea.labels));
  return { untriaged: untriagedIdeas(open).length, asking: asking.length };
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
