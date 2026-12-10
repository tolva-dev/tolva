import { statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { commandRun } from './run-log.fixtures.ts';
import { openDefaultRunLog, openRunLog, runLogPath } from './run-log.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

const at = '2026-11-20T00:00:00.000Z';

async function databasePath() {
  return join(await temporaryDirectory('tolva-log-'), 'runs.sqlite');
}

function seedRunsTable(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`create table runs (
    id integer primary key, at text not null, repo text not null, pull integer,
    command text not null, code integer not null, envelope text not null)`);
  const insert = db.prepare(
    'insert into runs (at, repo, pull, command, code, envelope) values (?, ?, ?, ?, ?, ?)',
  );
  insert.run(at, 'o/r', 7, 'stage:land', 1, JSON.stringify({ schema: 's', commit: 'c1' }));
  insert.run(at, 'o/r', null, 'quality:record', 0, JSON.stringify('raw output'));
  db.close();
}

describe('openDefaultRunLog', () => {
  it('opens the log TOLVA_RUN_LOG names', async () => {
    const path = await databasePath();
    const log = openDefaultRunLog({ TOLVA_RUN_LOG: path }, '/home/u');
    log.append(commandRun({ at, repo: 'o/r', command: 'c', code: 0 }));
    log.close();
    const reopened = openRunLog(path);
    expect(reopened.query({})).toHaveLength(1);
    reopened.close();
  });
});

describe('openRunLog', () => {
  it('creates the database file, private to the user, and its directory', async () => {
    const root = await temporaryDirectory('tolva-log-');
    const path = runLogPath({ XDG_STATE_HOME: root }, '/home/u');
    expect(path).toBe(join(root, 'tolva', 'runs.sqlite'));
    const log = openRunLog(path);
    log.append(commandRun({ at, repo: 'o/r', command: 'c', code: 0 }));
    log.close();
    expect(openRunLog(path).query({})).toHaveLength(1);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(runLogPath({}, '/home/u')).toBe('/home/u/.local/state/tolva/runs.sqlite');
  });

  it('filters by the run, for counters within one command run', () => {
    const log = openRunLog(':memory:');
    const first = commandRun({ at, repo: 'o/r', command: 'a', code: 0 });
    log.append(first);
    log.append(commandRun({ at, repo: 'o/r', command: 'b', code: 0 }));
    expect(log.query({ run: first.run }).map((event) => event.payload)).toMatchObject([
      { command: 'a' },
    ]);
  });

  it('validates events before appending them', () => {
    const log = openRunLog(':memory:');
    const event = commandRun({ at, repo: 'o/r', command: 'c', code: 0 });
    expect(() => log.append({ ...event, payload: { code: 'zero' } } as never)).toThrow();
    expect(() => log.append({ ...event, at: 'yesterday' })).toThrow();
    expect(log.query({})).toEqual([]);
  });

  it('appends a plugin kind only when a plugin registered its schema', () => {
    const payload = { parse: (value: unknown) => value as object };
    const log = openRunLog(':memory:', [{ id: 'p:deploy', payload }]);
    const event = { ...commandRun({ at, repo: 'o/r', command: 'c', code: 0 }), payload: {} };
    log.append({ ...event, kind: 'p:deploy' });
    expect(() => log.append({ ...event, id: 'other', kind: 'q:deploy' })).toThrow();
    expect(log.query({ kind: 'p:deploy' })).toHaveLength(1);
  });

  it('migrates the runs table once: each row becomes a command/run event', async () => {
    const path = await databasePath();
    seedRunsTable(path);
    const log = openRunLog(path);
    expect(log.query({})).toMatchObject([
      { repo: 'o/r', subject: { kind: 'repository' }, version: null, kind: 'command/run', v: 1 },
      {
        at,
        subject: { kind: 'pull', number: 7 },
        version: 'c1',
        payload: {
          command: 'stage:land',
          args: [],
          code: 1,
          envelope: { schema: 's', commit: 'c1' },
        },
      },
    ]);
    log.close();
    openRunLog(path).close();
    const db = new DatabaseSync(path);
    expect(db.prepare("select name from sqlite_master where name like 'runs%'").all()).toEqual([
      { name: 'runs_v0' },
    ]);
    expect(db.prepare('select count(*) as n from events').get()).toEqual({ n: 2 });
    expect(db.prepare('pragma user_version').get()).toEqual({ user_version: 1 });
  });
});
