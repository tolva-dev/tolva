import { describe, expect, it } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { run } from '../../../runtime/cli/run.ts';
import { logCommand } from './index.ts';

function seeded() {
  const log = openRunLog(':memory:');
  const envelope = { schema: 'tolva.stage.land/v1' };
  log.append({
    at: '2026-11-01T00:00:00.000Z',
    repo: 'o/a',
    pull: 1,
    command: 'stage:land',
    code: 0,
    envelope,
  });
  log.append({
    at: '2026-11-20T00:00:00.000Z',
    repo: 'o/a',
    command: 'quality:record',
    code: 0,
    envelope,
  });
  log.append({
    at: '2026-11-21T00:00:00.000Z',
    repo: 'o/b',
    pull: 2,
    command: 'stage:review',
    code: 1,
    envelope,
  });
  return { ...log, close: () => undefined };
}

async function logOf(...argv: string[]) {
  const io = fakeIo();
  const code = await run(['operate:log', ...argv], [logCommand(() => seeded())] as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('operate:log', () => {
  it('lists runs newest first', async () => {
    const { out } = await logOf();
    expect(out.split('\n')).toEqual([
      '2026-11-21T00:00:00.000Z  1 stage:review    o/b#2',
      '2026-11-20T00:00:00.000Z  0 quality:record  o/a',
      '2026-11-01T00:00:00.000Z  0 stage:land      o/a#1',
    ]);
  });

  it('filters by repository, date, command, and pull request', async () => {
    const rows = async (...argv: string[]) =>
      JSON.parse((await logOf('--json', ...argv)).out).result.entries;
    expect(await rows('--repo', 'o/a', '--since', '2026-11-10')).toMatchObject([
      { command: 'quality:record' },
    ]);
    expect(await rows('--command', 'stage:land')).toMatchObject([
      { pull: 1, envelope: { schema: 'tolva.stage.land/v1' } },
    ]);
    expect(await rows('--pr', '2', '--limit', '5')).toHaveLength(1);
  });

  it('rejects bad options and says when nothing is recorded', async () => {
    expect((await logOf('--since', 'soon')).code).toBe(2);
    expect((await logOf('--pr', '0')).code).toBe(2);
    const io = fakeIo();
    await run(['operate:log'], [logCommand(() => openRunLog(':memory:'))] as never, io);
    expect(io.out).toEqual(['No runs recorded.']);
  });
});

describe('openRunLog', () => {
  it('creates the database file and its directory', async () => {
    const { mkdtemp } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { runLogPath } = await import('../../../runtime/history/run-log.ts');
    const root = await mkdtemp(join(tmpdir(), 'tolva-log-'));
    const path = runLogPath({ XDG_STATE_HOME: root }, '/home/u');
    expect(path).toBe(join(root, 'tolva', 'runs.sqlite'));
    const log = openRunLog(path);
    log.append({ at: 'a', repo: 'o/r', command: 'c', code: 0, envelope: {} });
    log.close();
    expect(openRunLog(path).query({})).toHaveLength(1);
    expect(runLogPath({}, '/home/u')).toBe('/home/u/.local/state/tolva/runs.sqlite');
  });
});
