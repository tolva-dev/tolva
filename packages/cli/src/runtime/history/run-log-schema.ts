import type { DatabaseSync } from 'node:sqlite';
import { envelopeCommit } from './events.ts';
import { ulid } from './ulid.ts';

const eventsTable = `create table events (
  seq integer primary key, id text not null unique, run text not null, at text not null,
  repo text not null, subject text not null, version text, kind text not null,
  v integer not null, payload text not null);
create index events_subject on events (repo, subject, at);
create index events_kind on events (kind, at)`;

export const insertEvent = `insert into events (id, run, at, repo, subject, version, kind, v, payload)
  values (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/** Each step moves the schema one `user_version` up; a step runs once, in a transaction. */
const migrations: ((db: DatabaseSync) => void)[] = [eventsFromRuns];

/**
 * Brings the schema up to date. Each step takes the write lock first (`begin immediate`) and reads
 * the version under it, so two processes opening a new log at once never run a step twice.
 */
export function migrate(db: DatabaseSync): void {
  if (versionOf(db) >= migrations.length) return;
  db.exec('begin immediate');
  try {
    const current = versionOf(db);
    migrations.slice(current).forEach((step, index) => {
      step(db);
      db.exec(`pragma user_version = ${current + index + 1}`);
    });
    db.exec('commit');
  } catch (error) {
    db.exec('rollback');
    throw error;
  }
}

function versionOf(db: DatabaseSync): number {
  return Number(db.prepare('pragma user_version').get()?.user_version ?? 0);
}

/** Version 1: the typed `events` table; rows of the old `runs` table become `command/run`. */
function eventsFromRuns(db: DatabaseSync): void {
  db.exec(eventsTable);
  const old = db.prepare("select 1 from sqlite_master where type = 'table' and name = 'runs'");
  if (!old.get()) return;
  const insert = db.prepare(insertEvent);
  const rows = db.prepare('select * from runs order by id').all() as Record<string, unknown>[];
  rows.forEach((row) => insert.run(...commandRunOf(row)));
  db.exec('alter table runs rename to runs_v0');
}

function commandRunOf(row: Record<string, unknown>): (string | number | null)[] {
  const at = String(row.at);
  const envelope: unknown = JSON.parse(String(row.envelope));
  const id = ulid(Date.parse(at) || 0);
  const subject = row.pull === null ? 'repository' : `pull/${Number(row.pull)}`;
  const payload = { command: String(row.command), args: [], code: Number(row.code), envelope };
  return [
    id,
    id,
    at,
    String(row.repo),
    subject,
    envelopeCommit(envelope),
    'command/run',
    1,
    JSON.stringify(payload),
  ];
}
