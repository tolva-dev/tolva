import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface RunEntry {
  at: string;
  repo: string;
  pull?: number | undefined;
  command: string;
  code: number;
  envelope: unknown;
}

export interface RunFilter {
  repo?: string | undefined;
  since?: string | undefined;
  command?: string | undefined;
  pull?: number | undefined;
  limit?: number | undefined;
}

export interface RunLog {
  append(entry: RunEntry): void;
  query(filter: RunFilter): RunEntry[];
  close(): void;
}

export type RunLogOpener = (env: Record<string, string | undefined>, home: string) => RunLog;

const schema = `create table if not exists runs (
  id integer primary key, at text not null, repo text not null, pull integer,
  command text not null, code integer not null, envelope text not null)`;

export function runLogPath(env: Record<string, string | undefined>, home: string): string {
  return (
    env.TOLVA_RUN_LOG ??
    join(env.XDG_STATE_HOME ?? join(home, '.local', 'state'), 'tolva', 'runs.sqlite')
  );
}

export const openDefaultRunLog: RunLogOpener = (env, home) => openRunLog(runLogPath(env, home));

export function openRunLog(path: string): RunLog {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(schema);
  const insert = db.prepare(
    'insert into runs (at, repo, pull, command, code, envelope) values (?, ?, ?, ?, ?, ?)',
  );
  return {
    append: (e) =>
      void insert.run(e.at, e.repo, e.pull ?? null, e.command, e.code, JSON.stringify(e.envelope)),
    query: (filter) => select(db, filter),
    close: () => db.close(),
  };
}

function select(db: DatabaseSync, filter: RunFilter): RunEntry[] {
  const clauses = [
    filter.repo !== undefined && (['repo = ?', filter.repo] as const),
    filter.since !== undefined && (['at >= ?', filter.since] as const),
    filter.command !== undefined && (['command = ?', filter.command] as const),
    filter.pull !== undefined && (['pull = ?', filter.pull] as const),
  ].filter((clause) => clause !== false);
  const where = clauses.length > 0 ? `where ${clauses.map(([sql]) => sql).join(' and ')}` : '';
  const rows = db
    .prepare(
      `select at, repo, pull, command, code, envelope from runs ${where} order by id desc limit ?`,
    )
    .all(...clauses.map(([, value]) => value), filter.limit ?? 100) as Record<
    string,
    string | number | null
  >[];
  return rows.map((row) => ({
    at: String(row.at),
    repo: String(row.repo),
    ...(row.pull !== null && { pull: Number(row.pull) }),
    command: String(row.command),
    code: Number(row.code),
    envelope: JSON.parse(String(row.envelope)),
  }));
}
