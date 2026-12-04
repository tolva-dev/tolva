import type { ChangeTrigger } from '@tolva/forge';
import type { Conditional } from '@tolva/forge';

export interface MergeSeen {
  updated: string;
  head: string;
  draft: boolean;
}

/** What a watched read looked like last time: its ETag and a summary of what matters in it. */
export interface Watched {
  etag?: string | undefined;
  summary: string;
}

export interface MergesState {
  etag?: string | undefined;
  seen: Record<string, MergeSeen>;
  /** Per head SHA. */
  heads: Record<string, Watched>;
}

interface MergeListing {
  iid: number;
  updated_at: string;
  draft?: boolean;
  sha: string;
}

const listing = '/merge_requests?state=opened&order_by=updated_at&sort=desc&per_page=100';

/** Open merge requests updated since last time, from one conditional list read. */
export async function mergeChanges(read: Conditional, state: MergesState | undefined) {
  const response = await read<MergeListing[]>(listing, state?.etag);
  if (!response.changed) return { etag: state?.etag, seen: state?.seen ?? {}, triggers: [] };
  const seen = Object.fromEntries(
    response.body.map((mr) => [
      String(mr.iid),
      { updated: mr.updated_at, head: mr.sha, draft: Boolean(mr.draft) },
    ]),
  );
  return { etag: response.etag, seen, triggers: state ? updated(state.seen, seen) : [] };
}

/** Statuses that finished on the heads of the open, non-draft merge requests since last time. */
export async function statusChanges(
  read: Conditional,
  seen: Record<string, MergeSeen>,
  heads: Record<string, Watched> = {},
) {
  const watched = Object.entries(seen).filter(([, mr]) => !mr.draft);
  const results = await Promise.all(
    watched.map(async ([number, mr]) => ({
      number: Number(number),
      ...(await watch(read, mr.head, heads)),
    })),
  );
  return {
    heads: Object.fromEntries(results.map((each) => each.entry)),
    triggers: results
      .filter((each) => each.changed)
      .map(({ number }): ChangeTrigger => ({ kind: 'checks-completed', number })),
  };
}

function updated(before: Record<string, MergeSeen>, after: Record<string, MergeSeen>) {
  return Object.entries(after)
    .filter(([number, mr]) => before[number]?.updated !== mr.updated)
    .map(([number, mr]): ChangeTrigger => ({
      kind: 'pull-updated',
      number: Number(number),
      head: before[number]?.head !== mr.head,
    }));
}

async function watch(read: Conditional, sha: string, heads: Record<string, Watched>) {
  const before = heads[sha];
  const path = `/repository/commits/${sha}/statuses?per_page=100`;
  const response = await read<{ name: string; status: string }[]>(path, before?.etag);
  const entry: [string, Watched] = response.changed
    ? [sha, { etag: response.etag, summary: finished(response.body) }]
    : [sha, before ?? { summary: '' }];
  return { entry, changed: before !== undefined && entry[1].summary !== before.summary };
}

function finished(statuses: { name: string; status: string }[]): string {
  return statuses
    .filter((status) => ['success', 'failed', 'canceled', 'skipped'].includes(status.status))
    .map((status) => `${status.name}=${status.status}`)
    .toSorted()
    .join(',');
}
