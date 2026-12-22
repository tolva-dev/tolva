import { pendingDecisions, type RunEvent } from '@tolva/core';
import type { LogView } from '../../log/index.ts';
import { ofKind, type EventOf } from './pull-model.ts';
import { readCommand, type Reader } from './read.ts';

/** One repository the run log names, with what the selector shows about it at a glance. */
export interface RepoEntry {
  repo: string;
  /** The org, user, or group path: everything before the last segment. */
  owner: string;
  name: string;
  /** Pull requests run on in the last two weeks with no outcome recorded. */
  open: number;
  /** Decisions asked and not resolved since. */
  decisions: number;
  lastRun: { command: string; code: number; at: string };
  lastVerdict: { verdict: string; at: string } | undefined;
}

/** The repositories grouped under their owners, both in name order. */
export interface OwnerGroup {
  owner: string;
  repos: RepoEntry[];
}

const kinds = ['command/run', 'verdict', 'pull/outcome', 'decision/asked', 'decision/resolved'];

/** How far back a pull request counts as open work without an outcome. */
const openWindowMs = 14 * 86_400_000;

/** Every repository the run log names, read from the log alone: no forge is asked. */
export async function readCatalog(ctx: Reader, now = new Date()): Promise<RepoEntry[]> {
  const reads = await Promise.all(
    kinds.map((kind) =>
      readCommand<LogView>(ctx, ['operate:log', '--kind', kind, '--limit', '1000']),
    ),
  );
  return catalogOf(
    reads.flatMap((read) => (read.ok ? read.result.events : [])),
    now,
  );
}

/** The catalog from run log events, newest first per kind as the log lists them. */
export function catalogOf(events: readonly RunEvent[], now: Date): RepoEntry[] {
  const runs = ofKind(events, 'command/run');
  const repos = [...new Set(runs.map((event) => event.repo))].toSorted();
  const pending = pendingDecisions(events);
  return repos.map((repo) => {
    const own = events.filter((event) => event.repo === repo);
    const [run] = ofKind(own, 'command/run') as [EventOf<'command/run'>];
    const verdict = ofKind(own, 'verdict')[0];
    return {
      ...splitRepo(repo),
      open: openPulls(own, now),
      decisions: pending.filter((decision) => decision.repo === repo).length,
      lastRun: { command: run.payload.command, code: run.payload.code, at: run.at },
      lastVerdict: verdict && { verdict: verdict.payload.verdict, at: verdict.at },
    };
  });
}

export function byOwner(entries: readonly RepoEntry[]): OwnerGroup[] {
  const groups = Map.groupBy(entries, (entry) => entry.owner);
  return [...groups.keys()].toSorted().map((owner) => ({ owner, repos: groups.get(owner) ?? [] }));
}

export function splitRepo(repo: string): { repo: string; owner: string; name: string } {
  const cut = repo.lastIndexOf('/');
  return { repo, owner: repo.slice(0, cut), name: repo.slice(cut + 1) };
}

function openPulls(events: readonly RunEvent[], now: Date): number {
  const pulls = (list: readonly RunEvent[]) =>
    new Set(list.flatMap((event) => (event.subject.kind === 'pull' ? [event.subject.number] : [])));
  const since = new Date(now.getTime() - openWindowMs).toISOString();
  const active = pulls(ofKind(events, 'command/run').filter((event) => event.at >= since));
  const settled = pulls(ofKind(events, 'pull/outcome'));
  return [...active].filter((number) => !settled.has(number)).length;
}
