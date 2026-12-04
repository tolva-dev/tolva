import { join } from 'node:path';
import { runLogPath } from '../history/run-log.ts';
import { recordingsPath } from '../recordings/location.ts';
import { toolCacheDir } from '../tools/cache.ts';
import { releaseCacheDir } from '../tools/releases.ts';
import { tempBase } from './temp.ts';

/** Every store tolva keeps on this machine, in the order reports list them. */
export const storeNames = ['tools', 'releases', 'recordings', 'clones', 'runLog', 'temp'] as const;

export type StoreName = (typeof storeNames)[number];

type Env = Record<string, string | undefined>;

/** Where each store lives for this environment and home. */
export function storePaths(env: Env, home: string): Record<StoreName, string> {
  return {
    tools: toolCacheDir(env, home),
    releases: releaseCacheDir(env, home),
    recordings: recordingsPath(env, home),
    clones: clonesPath(env, home),
    runLog: runLogPath(env, home),
    temp: tempBase(env),
  };
}

/** In each clone's git directory, the daemon using it, so a prune never removes it from under it. */
export const cloneOwnerFile = 'tolva-owner.json';

/** The daemon's clones: `$XDG_CACHE_HOME/tolva/clones`, `~/.cache/tolva/clones` by default. */
export function clonesPath(env: Env, home: string): string {
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'tolva', 'clones');
}
