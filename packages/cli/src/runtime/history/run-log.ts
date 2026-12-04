import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  parseRunEvent,
  type EventKindSpec,
  type PluginRunEvent,
  parseSubject,
  repositorySubject,
  subjectText,
  type EventQuery,
  type RunEvent,
} from '@tolva/core';
import { prune, type Pruned } from './run-log-retention.ts';
import { insertEvent, migrate } from './run-log-schema.ts';

export interface EventFilter extends EventQuery {
  /** Only `command/run` events of this command. */
  command?: string | undefined;
}

export interface RunLog {
  /** Validates the event with the schema of its kind, built in or registered by a plugin. */
  append(event: RunEvent | PluginRunEvent): void;
  /** Newest first. */
  query(filter: EventFilter): RunEvent[];
  /** Shrinks command envelopes and snapshot sets recorded before this ISO time to counts. */
  prune(before: string): Pruned;
  close(): void;
}

export type RunLogOpener = (
  env: Record<string, string | undefined>,
  home: string,
  plugins?: readonly EventKindSpec[],
) => RunLog;

export function runLogPath(env: Record<string, string | undefined>, home: string): string {
  return (
    env.TOLVA_RUN_LOG ??
    join(env.XDG_STATE_HOME ?? join(home, '.local', 'state'), 'tolva', 'runs.sqlite')
  );
}

export const openDefaultRunLog: RunLogOpener = (env, home, plugins) =>
  openRunLog(runLogPath(env, home), plugins);

export function openRunLog(path: string, plugins: readonly EventKindSpec[] = []): RunLog {
  const db = openDatabase(path);
  migrate(db);
  const insert = db.prepare(insertEvent);
  return {
    append: (event) => void insert.run(...columnsOf(parseRunEvent(event, plugins))),
    query: (filter) => select(db, filter),
    prune: (before) => prune(db, before),
    close: () => db.close(),
  };
}

/** How long a write waits for another process's write to the run log before failing. */
export const busyTimeoutMs = 10_000;

/**
 * Opens the log for several processes at once (the daemon, the commands it runs, a person's
 * commands): writers wait for each other instead of failing at once, and the write-ahead log lets
 * readers read while one writes.
 */
function openDatabase(path: string): DatabaseSync {
  if (path === ':memory:') return new DatabaseSync(path);
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: busyTimeoutMs });
  chmodSync(path, 0o600);
  retryBusy(() => db.exec('pragma journal_mode = wal'), Date.now() + busyTimeoutMs);
  db.exec('pragma synchronous = normal');
  return db;
}

/**
 * Switching a new log to WAL can report busy without waiting, while another process opens it at
 * the same moment; the switch is retried until the deadline.
 */
function retryBusy(step: () => void, deadline: number): void {
  try {
    step();
  } catch (error) {
    if (!/database is locked/.test(String(error)) || Date.now() > deadline) throw error;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    retryBusy(step, deadline);
  }
}

function columnsOf(event: RunEvent | PluginRunEvent): (string | number | null)[] {
  const { id, run, at, repo, subject, version, kind, v, payload } = event;
  return [id, run, at, repo, subjectText(subject), version, kind, v, JSON.stringify(payload)];
}

function select(db: DatabaseSync, filter: EventFilter): RunEvent[] {
  const clauses = [
    filter.repo !== undefined && (['repo = ?', filter.repo] as const),
    filter.since !== undefined && (['at >= ?', filter.since] as const),
    filter.kind !== undefined && (['kind = ?', filter.kind] as const),
    filter.subject !== undefined && (['subject = ?', filter.subject] as const),
    filter.run !== undefined && (['run = ?', filter.run] as const),
    filter.command !== undefined &&
      ([
        `kind = 'command/run' and json_extract(payload, '$.command') = ?`,
        filter.command,
      ] as const),
  ].filter((clause) => clause !== false);
  const where = clauses.length > 0 ? `where ${clauses.map(([sql]) => sql).join(' and ')}` : '';
  const rows = db
    .prepare(`select * from events ${where} order by seq desc limit ?`)
    .all(...clauses.map(([, value]) => value), filter.limit ?? 100);
  return rows.map((row) => eventOf(row as Record<string, string | number | null>));
}

function eventOf(row: Record<string, string | number | null>): RunEvent {
  return {
    id: String(row.id),
    run: String(row.run),
    at: String(row.at),
    repo: String(row.repo),
    subject: parseSubject(String(row.subject)) ?? repositorySubject,
    version: row.version === null ? null : String(row.version),
    kind: String(row.kind),
    v: Number(row.v),
    payload: JSON.parse(String(row.payload)),
  } as RunEvent;
}
