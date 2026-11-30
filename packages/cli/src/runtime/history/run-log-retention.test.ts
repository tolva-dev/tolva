import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { commandRun } from './run-log.fixtures.ts';
import { openRunLog } from './run-log.ts';

const old = '2026-01-01T00:00:00.000Z';
const recent = '2026-11-29T00:00:00.000Z';
const cutoff = '2026-09-01T00:00:00.000Z';

function snapshot(at: string): RunEvent {
  const id = `snap-${at}`;
  return {
    ...{ id, run: id, at, repo: 'o/r', subject: { kind: 'repository' }, version: 'c1' },
    kind: 'signal/snapshot',
    v: 1,
    payload: {
      digest: 'd',
      counts: { r: 1 },
      signals: [{ rule: 'r', fingerprint: 'f', severity: 'low' }],
    },
  };
}

const envelope = { schema: 's', commit: 'c1', result: { big: true }, effects: [{}], errors: [] };

describe('prune', () => {
  it('shrinks old command envelopes and snapshot sets to counts, once', () => {
    const log = openRunLog(':memory:');
    [old, recent].forEach((at) => {
      log.append(commandRun({ at, repo: 'o/r', command: 'c', code: 0, envelope }));
      log.append(snapshot(at));
    });
    expect(log.prune(cutoff)).toEqual({ envelopes: 1, snapshots: 1, legacyDropped: false });
    expect(log.prune(cutoff)).toEqual({ envelopes: 0, snapshots: 0, legacyDropped: false });
    const payloads = log.query({}).map((event) => [event.at, event.payload]);
    expect(payloads).toEqual([
      [recent, snapshot(recent).payload],
      [recent, expect.objectContaining({ envelope })],
      [old, { digest: 'd', counts: { r: 1 } }],
      [
        old,
        expect.objectContaining({
          envelope: { pruned: true, commit: 'c1', effects: 1, errors: 0 },
        }),
      ],
    ]);
  });

  it('drops the legacy runs table once retention passed all of it', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'tolva-log-')), 'runs.sqlite');
    const db = new DatabaseSync(path);
    db.exec(`create table runs (id integer primary key, at text not null, repo text not null,
      pull integer, command text not null, code integer not null, envelope text not null)`);
    db.prepare('insert into runs (at, repo, command, code, envelope) values (?, ?, ?, ?, ?)').run(
      old,
      'o/r',
      'c',
      0,
      '{}',
    );
    db.close();
    const log = openRunLog(path);
    expect(log.prune('2025-01-01T00:00:00.000Z').legacyDropped).toBe(false);
    expect(log.prune(cutoff).legacyDropped).toBe(true);
    expect(log.prune(cutoff).legacyDropped).toBe(false);
  });
});
