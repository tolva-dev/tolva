import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { concurrently } from '../locks/processes.fixtures.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { openRunLog } from './run-log.ts';

describe('run log across processes', () => {
  it('keeps every event several processes append at once to a new log', async () => {
    const path = join(await temporaryDirectory('tolva-log-'), 'runs.sqlite');
    const module = new URL('./run-log-writers.fixtures.ts', import.meta.url);
    const startAt = Date.now() + 1_500;
    const exits = await concurrently(6, module, 'appendEvents', [path, 200, startAt]);
    expect(exits.filter((each) => each.code !== 0).map((each) => each.stderr)).toEqual([]);
    const log = openRunLog(path);
    expect(log.query({ limit: 10_000 })).toHaveLength(6 * 200);
    log.close();
    const db = new DatabaseSync(path);
    expect(db.prepare('pragma journal_mode').get()).toEqual({ journal_mode: 'wal' });
    db.close();
  }, 30_000);
});
