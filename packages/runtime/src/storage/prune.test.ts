import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { OwnerConfig } from '../config/config.ts';
import { prunedEvent, pruneStorage } from './prune.ts';
import { age, file, machine, now } from './storage.fixtures.ts';

async function stocked() {
  const made = await machine();
  const cache = join(made.env.XDG_CACHE_HOME, 'tolva');
  const recordings = join(made.env.XDG_STATE_HOME, 'tolva', 'recordings');
  const paths = {
    freshTool: await file(join(cache, 'tools', 't', '1', 'a.json'), 100, 1),
    oldTool: await file(join(cache, 'tools', 't', '1', 'b.json'), 100, 40),
    release: await file(join(cache, 'releases', 'npm', 'x.json'), 10, 1),
    oldRecording: join(recordings, 'o', 'r', 'pull-1', 'aaa'),
    freshRecording: join(recordings, 'o', 'r', 'pull-2', 'bbb'),
    listedClone: join(cache, 'clones', 'o', 'r'),
    unlistedClone: join(cache, 'clones', 'gone', 'x'),
    deadRun: join(made.env.TOLVA_TMP, 'run-10'),
  };
  await file(join(paths.oldRecording, 'stdout.txt'), 50, 100);
  await age(paths.oldRecording, 100);
  await file(join(paths.freshRecording, 'stdout.txt'), 50, 1);
  await file(join(paths.listedClone, '.git', 'HEAD'), 20);
  await file(join(paths.unlistedClone, '.git', 'HEAD'), 20);
  await file(join(paths.deadRun, 'review-a', 'x'), 5);
  return { ...made, paths };
}

const owner: OwnerConfig = { repositories: ['O/R'] };

function prune(
  made: Awaited<ReturnType<typeof stocked>>,
  more: Partial<Parameters<typeof pruneStorage>[0]> = {},
) {
  const sources = { env: made.env, home: made.home, owner, now, dryRun: false };
  return pruneStorage({ ...sources, alive: (pid) => pid !== 10, ...more });
}

describe('pruneStorage', () => {
  it('lists what would go on a dry run and removes nothing', async () => {
    const made = await stocked();
    const pruned = await prune(made, { dryRun: true });
    expect(pruned).toEqual([
      { store: 'tools', removed: [made.paths.oldTool], bytes: 100 },
      { store: 'releases', removed: [], bytes: 0 },
      { store: 'recordings', removed: [made.paths.oldRecording], bytes: 50 },
      { store: 'clones', removed: [made.paths.unlistedClone], bytes: 20 },
      { store: 'temp', removed: [made.paths.deadRun], bytes: 5 },
    ]);
    expect(Object.values(made.paths).every((path) => existsSync(path))).toBe(true);
  });

  it('removes expired entries, unlisted clones, and dead run directories', async () => {
    const made = await stocked();
    await prune(made);
    const { freshTool, release, freshRecording, listedClone, ...gone } = made.paths;
    expect(
      [freshTool, release, freshRecording, listedClone].every((path) => existsSync(path)),
    ).toBe(true);
    expect(Object.values(gone).some((path) => existsSync(path))).toBe(false);
  });

  it('evicts the least recently written entries over a size limit', async () => {
    const made = await stocked();
    const limited = {
      ...owner,
      storage: { tools: { maxSizeMb: 150 / 1024 / 1024, maxAgeDays: 365 } },
    };
    const [tools] = await prune(made, { owner: limited, dryRun: true });
    expect(tools).toEqual({ store: 'tools', removed: [made.paths.oldTool], bytes: 100 });
  });

  it('keeps an unlisted clone another live daemon uses, and takes one a gone daemon used', async () => {
    const made = await stocked();
    const ownerFile = join(made.paths.unlistedClone, '.git', 'tolva-owner.json');
    await writeFile(ownerFile, JSON.stringify({ pid: 20, start: null }));
    const used = await prune(made, { dryRun: true, only: ['clones'] });
    expect(used).toEqual([{ store: 'clones', removed: [], bytes: 0 }]);
    await writeFile(ownerFile, JSON.stringify({ pid: 10, start: null }));
    const [left] = await prune(made, { dryRun: true, only: ['clones'] });
    expect(left?.removed).toEqual([made.paths.unlistedClone]);
  });

  it('keeps the nested clone a remote URL entry names', async () => {
    const made = await stocked();
    const nested = join(made.env.XDG_CACHE_HOME, 'tolva', 'clones', 'g', 'sub', 'p');
    await file(join(nested, '.git', 'HEAD'), 20);
    const listed = { repositories: ['O/R', 'git@gitlab.com:g/sub/p.git'] };
    const [clones] = await prune(made, { owner: listed, dryRun: true, only: ['clones'] });
    expect(clones?.removed).toEqual([made.paths.unlistedClone]);
  });

  it('removes fresh outputs of a tool version older than the pinned one', async () => {
    const made = await stocked();
    const pinned = new Map([['t', new Set(['2'])]]);
    const [tools] = await prune(made, { pinned, dryRun: true, only: ['tools'] });
    expect(tools?.removed.toSorted()).toEqual(
      [made.paths.freshTool, made.paths.oldTool].toSorted(),
    );
  });

  it('keeps clones without configured repositories or with keepUnlisted', async () => {
    const made = await stocked();
    const kept = { ...owner, storage: { clones: { keepUnlisted: true } } };
    for (const config of [undefined, kept]) {
      const pruned = await prune(made, { owner: config, dryRun: true, only: ['clones'] });
      expect(pruned).toEqual([{ store: 'clones', removed: [], bytes: 0 }]);
    }
  });

  it('prunes only the stores asked for', async () => {
    const made = await stocked();
    const pruned = await prune(made, { only: ['temp'] });
    expect(pruned.map((each) => each.store)).toEqual(['temp']);
    expect(existsSync(made.paths.oldTool)).toBe(true);
  });
});

describe('prunedEvent', () => {
  it('records the counts and bytes per store, and nothing when nothing went', () => {
    const pruned = [
      { store: 'tools' as const, removed: ['/a', '/b'], bytes: 30 },
      { store: 'temp' as const, removed: [], bytes: 0 },
    ];
    expect(prunedEvent(pruned, 'command')).toEqual({
      repo: '*',
      subject: { kind: 'repository' },
      version: null,
      kind: 'storage/pruned',
      payload: {
        by: 'command',
        stores: [
          { store: 'tools', removed: 2, bytes: 30 },
          { store: 'temp', removed: 0, bytes: 0 },
        ],
      },
    });
    expect(prunedEvent(pruned.slice(1), 'daemon')).toBeUndefined();
  });
});
