import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  parseRunEvent,
  parseSubject,
  repositorySubject,
  subjectText,
  type EventKind,
  type RunEvent,
} from '@tolva/core';
import { insertEvent, migrate } from './run-log-schema.ts';

export interface EventFilter {
  repo?: string | undefined;
  since?: string | undefined;
  kind?: EventKind | undefined;
  /** As text: `pull/154`, `issue/9`, or `repository`. */
  subject?: string | undefined;
  /** Only `command/run` events of this command. */
  command?: string | undefined;
  limit?: number | undefined;
}

export interface RunLog {
  /** Validates the event with the schema of its kind, then appends it. */
  append(event: RunEvent): void;
  /** Newest first. */
  query(filter: EventFilter): RunEvent[];
  close(): void;
}

export type RunLogOpener = (env: Record<string, string | undefined>, home: string) => RunLog;

export function runLogPath(env: Record<string, string | undefined>, home: string): string {
  return (
    env.TOLVA_RUN_LOG ??
    join(env.XDG_STATE_HOME ?? join(home, '.local', 'state'), 'tolva', 'runs.sqlite')
  );
}

export const openDefaultRunLog: RunLogOpener = (env, home) => openRunLog(runLogPath(env, home));

export function openRunLog(path: string): RunLog {
  const db = openDatabase(path);
  migrate(db);
  const insert = db.prepare(insertEvent);
  return {
    append: (event) => void insert.run(...columnsOf(parseRunEvent(event))),
    query: (filter) => select(db, filter),
    close: () => db.close(),
  };
}

function openDatabase(path: string): DatabaseSync {
  if (path === ':memory:') return new DatabaseSync(path);
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  chmodSync(path, 0o600);
  return db;
}

function columnsOf(event: RunEvent): (string | number | null)[] {
  const { id, run, at, repo, subject, version, kind, v, payload } = event;
  return [id, run, at, repo, subjectText(subject), version, kind, v, JSON.stringify(payload)];
}

function select(db: DatabaseSync, filter: EventFilter): RunEvent[] {
  const clauses = [
    filter.repo !== undefined && (['repo = ?', filter.repo] as const),
    filter.since !== undefined && (['at >= ?', filter.since] as const),
    filter.kind !== undefined && (['kind = ?', filter.kind] as const),
    filter.subject !== undefined && (['subject = ?', filter.subject] as const),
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
