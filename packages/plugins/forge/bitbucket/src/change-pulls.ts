import type { ChangeTrigger, Conditional } from '@tolva/forge';

/** An open pull request at the last look, with the finished statuses of its head then. */
export interface OpenPull {
  updated: string;
  head: string;
  draft: boolean;
  statuses?: { etag?: string | undefined; finished: string };
}

export interface PullsState {
  etag?: string | undefined;
  open: Record<string, OpenPull>;
}

interface Listed {
  id: number;
  updated_on: string;
  draft?: boolean;
  source: { commit: { hash: string } | null };
}

interface Status {
  key: string;
  state: string;
}

const listing = '/pullrequests?state=OPEN&sort=-updated_on&pagelen=50';
const done = new Set(['SUCCESSFUL', 'FAILED', 'STOPPED']);

/**
 * Open pull requests updated since last time, from one conditional list read, and the ones whose
 * head, when not a draft, finished a status since; each head's statuses read with its own ETag.
 */
export async function pullChanges(read: Conditional, last: PullsState | undefined) {
  const listed = await read<{ values: Listed[] }>(listing, last?.etag);
  const before = last?.open ?? {};
  const open = listed.changed ? fromListing(listed.body.values, before) : before;
  const looked = await Promise.all(
    Object.entries(open).map(([number, pull]) => withStatuses(read, Number(number), pull)),
  );
  const updates = listed.changed && last ? updatesOf(before, open) : [];
  const state: PullsState = {
    etag: listed.changed ? listed.etag : last?.etag,
    open: Object.fromEntries(looked.map(({ number, pull }) => [String(number), pull])),
  };
  return { state, triggers: [...updates, ...looked.flatMap((each) => each.triggers)] };
}

function fromListing(values: Listed[], before: Record<string, OpenPull>) {
  return Object.fromEntries(
    values.map(({ id, updated_on: updated, draft, source }) => {
      const head = source.commit?.hash ?? '';
      const kept = before[String(id)]?.head === head ? before[String(id)]?.statuses : undefined;
      return [
        String(id),
        { updated, head, draft: Boolean(draft), ...(kept && { statuses: kept }) },
      ];
    }),
  );
}

function updatesOf(before: Record<string, OpenPull>, after: Record<string, OpenPull>) {
  const changed = Object.entries(after).filter(
    ([id, pull]) => before[id]?.updated !== pull.updated,
  );
  return changed.map(([id, pull]): ChangeTrigger => {
    const head = before[id]?.head !== pull.head;
    return { kind: 'pull-updated', number: Number(id), head };
  });
}

async function withStatuses(read: Conditional, number: number, pull: OpenPull) {
  if (pull.draft || !pull.head) return { number, pull, triggers: [] };
  const path = `/commit/${pull.head}/statuses?pagelen=100`;
  const answer = await read<{ values: Status[] }>(path, pull.statuses?.etag);
  if (!answer.changed) return { number, pull, triggers: [] };
  const statuses = { etag: answer.etag, finished: finished(answer.body.values) };
  const completed = pull.statuses !== undefined && pull.statuses.finished !== statuses.finished;
  const triggers: ChangeTrigger[] = completed ? [{ kind: 'checks-completed', number }] : [];
  return { number, pull: { ...pull, statuses }, triggers };
}

function finished(statuses: Status[]): string {
  const ended = statuses.filter(({ state }) => done.has(state));
  return ended
    .map(({ key, state }) => `${key}=${state}`)
    .toSorted()
    .join(',');
}
