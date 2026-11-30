import type { ChangeTrigger } from '@tolva/forge';
import type { Conditional } from './conditional.ts';

export interface PullSeen {
  updated: string;
  head: string;
  draft: boolean;
}

/** What a watched read looked like last time: its ETag and a summary of what matters in it. */
export interface Watched {
  etag?: string | undefined;
  summary: string;
}

export interface PullsState {
  etag?: string | undefined;
  seen: Record<string, PullSeen>;
  /** Per head SHA and gate source (`status`, `suites`). */
  heads: Record<string, Watched>;
}

interface PullListing {
  number: number;
  updated_at: string;
  draft: boolean;
  head: { sha: string };
}

const listing = '/pulls?state=open&sort=updated&direction=desc&per_page=100';

/** Open pull requests updated since last time, from one conditional list read. */
export async function pullChanges(read: Conditional, state: PullsState | undefined) {
  const response = await read<PullListing[]>(listing, state?.etag);
  if (!response.changed) return { etag: state?.etag, seen: state?.seen ?? {}, triggers: [] };
  const seen = Object.fromEntries(
    response.body.map((pull) => [
      String(pull.number),
      { updated: pull.updated_at, head: pull.head.sha, draft: pull.draft },
    ]),
  );
  const triggers = state ? updatedPulls(state.seen, seen) : [];
  return { etag: response.etag, seen, triggers };
}

function updatedPulls(
  before: Record<string, PullSeen>,
  after: Record<string, PullSeen>,
): ChangeTrigger[] {
  return Object.entries(after)
    .filter(([number, pull]) => before[number]?.updated !== pull.updated)
    .map(([number, pull]) => ({
      kind: 'pull-updated',
      number: Number(number),
      head: before[number]?.head !== pull.head,
    }));
}

/** Gates that finished on the heads of the open, non-draft pull requests since last time. */
export async function checkChanges(
  read: Conditional,
  seen: Record<string, PullSeen>,
  heads: Record<string, Watched> = {},
) {
  const watched = Object.entries(seen).filter(([, pull]) => !pull.draft);
  const results = await Promise.all(
    watched.map(async ([number, pull]) => {
      const sources = await Promise.all(
        gateSources.map((source) => watchGates(read, pull.head, source, heads)),
      );
      const changed = sources.some((each) => each.changed);
      return { number: Number(number), sources, changed };
    }),
  );
  return {
    heads: Object.fromEntries(results.flatMap((each) => each.sources.map((s) => s.entry))),
    triggers: results
      .filter((each) => each.changed)
      .map(({ number }): ChangeTrigger => ({ kind: 'checks-completed', number })),
  };
}

interface GateSource {
  name: string;
  path(sha: string): string;
  summary(body: unknown): string;
}

const gateSources: GateSource[] = [
  {
    name: 'status',
    path: (sha) => `/commits/${sha}/status`,
    summary: (body) =>
      ((body as { statuses?: { context: string; state: string }[] }).statuses ?? [])
        .filter((status) => status.state !== 'pending')
        .map((status) => `${status.context}=${status.state}`)
        .toSorted()
        .join(','),
  },
  {
    name: 'suites',
    path: (sha) => `/commits/${sha}/check-suites`,
    summary: (body) =>
      (
        (body as { check_suites?: { id: number; status: string; conclusion: string | null }[] })
          .check_suites ?? []
      )
        .filter((suite) => suite.status === 'completed')
        .map((suite) => `${suite.id}=${suite.conclusion ?? ''}`)
        .toSorted()
        .join(','),
  },
];

async function watchGates(
  read: Conditional,
  sha: string,
  source: GateSource,
  heads: Record<string, Watched>,
) {
  const key = `${sha} ${source.name}`;
  const before = heads[key];
  const response = await read<unknown>(source.path(sha), before?.etag);
  const entry: [string, Watched] = response.changed
    ? [key, { etag: response.etag, summary: source.summary(response.body) }]
    : [key, before ?? { summary: '' }];
  const changed = before !== undefined && entry[1].summary !== before.summary;
  return { entry, changed };
}
