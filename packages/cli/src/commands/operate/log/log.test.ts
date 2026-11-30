import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { commandRun } from '../../../runtime/history/run-log.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { logCommand } from './index.ts';

const verdict: RunEvent = {
  ...commandRun({ at: '2026-11-21T00:00:01.000Z', repo: 'o/b', pull: 2, command: '', code: 0 }),
  kind: 'verdict',
  version: 'h1',
  payload: { status: 'tolva/review', verdict: 'fail', findings: { block: ['fp1'] } },
};

function seeded() {
  const log = openRunLog(':memory:');
  const envelope = { schema: 'tolva.stage.land/v1' };
  [
    commandRun({
      at: '2026-11-01T00:00:00.000Z',
      repo: 'o/a',
      pull: 1,
      command: 'stage:land',
      code: 0,
      envelope,
    }),
    commandRun({
      at: '2026-11-20T00:00:00.000Z',
      repo: 'o/a',
      command: 'quality:record',
      code: 0,
      envelope,
    }),
    commandRun({
      at: '2026-11-21T00:00:00.000Z',
      repo: 'o/b',
      pull: 2,
      command: 'stage:review',
      code: 1,
      envelope,
    }),
    verdict,
  ].forEach((event) => log.append(event));
  return { ...log, close: () => undefined };
}

async function logOf(...argv: string[]) {
  const io = fakeIo();
  const code = await run(['operate:log', ...argv], [logCommand(() => seeded())] as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

const rows = async (...argv: string[]) =>
  JSON.parse((await logOf('--json', ...argv)).out).result.events;

describe('operate:log', () => {
  it('lists events newest first', async () => {
    const { out } = await logOf();
    expect(out.split('\n')).toEqual([
      '2026-11-21T00:00:01.000Z  verdict           o/b pull/2              tolva/review fail',
      '2026-11-21T00:00:00.000Z  command/run       o/b pull/2              stage:review exited 1',
      '2026-11-20T00:00:00.000Z  command/run       o/a                     quality:record exited 0',
      '2026-11-01T00:00:00.000Z  command/run       o/a pull/1              stage:land exited 0',
    ]);
  });

  it('filters by repository, date, command, and pull request', async () => {
    expect(await rows('--repo', 'o/a', '--since', '2026-11-10')).toMatchObject([
      { payload: { command: 'quality:record' } },
    ]);
    expect(await rows('--command', 'stage:land')).toMatchObject([
      {
        subject: { kind: 'pull', number: 1 },
        payload: { envelope: { schema: 'tolva.stage.land/v1' } },
      },
    ]);
    expect(await rows('--pr', '2', '--limit', '5')).toHaveLength(2);
  });

  it('filters by kind and subject', async () => {
    expect(await rows('--kind', 'verdict')).toEqual([verdict]);
    expect(await rows('--subject', 'pull/2', '--kind', 'command/run')).toMatchObject([
      { payload: { command: 'stage:review' } },
    ]);
    expect(await rows('--subject', 'repository')).toHaveLength(1);
  });

  it('rejects bad options and says when nothing is recorded', async () => {
    expect((await logOf('--since', 'soon')).code).toBe(2);
    expect((await logOf('--pr', '0')).code).toBe(2);
    expect((await logOf('--kind', 'nope')).err).toContain('unknown --kind nope');
    expect((await logOf('--subject', 'pull/x')).code).toBe(2);
    const io = fakeIo();
    await run(['operate:log'], [logCommand(() => openRunLog(':memory:'))] as never, io);
    expect(io.out).toEqual(['Nothing recorded.']);
  });
});
