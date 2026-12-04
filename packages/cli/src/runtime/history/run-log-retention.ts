import type { DatabaseSync } from 'node:sqlite';

/** How many days of full events the run log keeps by default (`runLog.retentionDays`). */
export const defaultRetentionDays = 90;

/** What one pruning pass shrank: `command/run` envelopes, snapshot sets, and the legacy table. */
export interface Pruned {
  envelopes: number;
  snapshots: number;
  legacyDropped: boolean;
}

/** `command/run` envelopes older than `before` become their counts, keeping the commit. */
const pruneEnvelopes = `update events set payload = json_set(payload, '$.envelope', json_object(
    'pruned', json('true'),
    'commit', json_extract(payload, '$.envelope.commit'),
    'effects', coalesce(json_array_length(payload, '$.envelope.effects'), 0),
    'errors', coalesce(json_array_length(payload, '$.envelope.errors'), 0)))
  where kind = 'command/run' and at < ?
    and coalesce(json_extract(payload, '$.envelope.pruned'), 0) != 1`;

/** Full `signal/snapshot` sets older than `before` are dropped; the digest and counts stay. */
const pruneSnapshots = `update events set payload = json_remove(payload, '$.signals')
  where kind = 'signal/snapshot' and at < ? and json_type(payload, '$.signals') is not null`;

/** Shrinks what is older than `before` to counts; drops the legacy `runs_v0` once all of it is. */
export function prune(db: DatabaseSync, before: string): Pruned {
  const envelopes = Number(db.prepare(pruneEnvelopes).run(before).changes);
  const snapshots = Number(db.prepare(pruneSnapshots).run(before).changes);
  return { envelopes, snapshots, legacyDropped: dropLegacy(db, before) };
}

/** `runs_v0` holds full envelopes copied into `events`; once retention passed them, it goes. */
function dropLegacy(db: DatabaseSync, before: string): boolean {
  const exists = db.prepare(
    "select 1 from sqlite_master where type = 'table' and name = 'runs_v0'",
  );
  if (!exists.get()) return false;
  const newest = db.prepare('select max(at) as at from runs_v0').get()?.at;
  if (typeof newest === 'string' && newest >= before) return false;
  db.exec('drop table runs_v0');
  return true;
}
