import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Command } from '../../../runtime/cli/command.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { file, machine, now } from '../../../runtime/storage/storage.fixtures.ts';
import { pruneCommand } from './index.ts';

async function pruneWith(args: string[]) {
  const made = await machine();
  const old = await file(join(made.env.XDG_CACHE_HOME, 'tolva', 'tools', 't', 'old.json'), 40, 60);
  const log = openRunLog(':memory:');
  const kept = { ...log, close: () => undefined };
  const command = pruneCommand({ openLog: () => kept, now: () => now, alive: () => true });
  const io = fakeIo({}, { env: made.env, home: made.home });
  const code = await run(['operate:prune', ...args], [command as Command], io);
  return { code, out: io.out.join('\n'), old, events: log.query({ kind: 'storage/pruned' }) };
}

describe('operate:prune', () => {
  it('lists what would go on a dry run, removing and recording nothing', async () => {
    const { code, out, old, events } = await pruneWith(['--dry-run', '--json']);
    expect(code).toBe(0);
    const { result } = JSON.parse(out);
    expect(result.dryRun).toBe(true);
    expect(result.stores[0]).toEqual({ store: 'tools', removed: [old], bytes: 40 });
    expect(existsSync(old)).toBe(true);
    expect(events).toEqual([]);
  });

  it('removes what is over budget and records storage/pruned', async () => {
    const { out, old, events } = await pruneWith([]);
    expect(out).toBe('Removed 40 B:\n  tools: 1 (40 B)');
    expect(existsSync(old)).toBe(false);
    expect(events.map((event) => event.payload)).toEqual([
      {
        by: 'command',
        stores: [
          { store: 'tools', removed: 1, bytes: 40 },
          { store: 'releases', removed: 0, bytes: 0 },
          { store: 'recordings', removed: 0, bytes: 0 },
          { store: 'clones', removed: 0, bytes: 0 },
          { store: 'temp', removed: 0, bytes: 0 },
        ],
      },
    ]);
  });

  it('says when there is nothing to prune', async () => {
    const made = await machine();
    const command = pruneCommand({ openLog: () => openRunLog(':memory:'), now: () => now });
    const io = fakeIo({}, { env: made.env, home: made.home });
    await run(['operate:prune'], [command as Command], io);
    expect(io.out.join('')).toBe('Nothing to prune');
  });
});
