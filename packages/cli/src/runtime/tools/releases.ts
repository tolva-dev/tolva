import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { PackageReleaseLookup, PackageReleases, ReleaseHistorySource } from '@tolva/core';
import type { Clock } from './cache.ts';

export interface ReleaseLookupOptions {
  dir: string;
  request?: typeof fetch;
  now?: Clock;
  /** Total time the registries may take from the first request on; later lookups use the cache. */
  budgetMs?: number;
}

/** How long a registry document is reused before it is asked again. */
export const releaseTtlMs = 24 * 60 * 60_000;

/** The default total time registry lookups may take per run (`tools.registryBudgetSeconds`). */
export const releaseBudgetMs = 60_000;

/** Where release dates are cached: `$XDG_CACHE_HOME/tolva/releases`, `~/.cache/...` by default. */
export function releaseCacheDir(env: Record<string, string | undefined>, home: string): string {
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'tolva', 'releases');
}

/**
 * Release dates from a day-old cache, else the registry while the budget lasts, else an older
 * cache entry; undefined when none answers, so tolva works offline with what it fetched before.
 * Never throws.
 */
export function packageReleaseLookup(options: ReleaseLookupOptions): PackageReleaseLookup {
  const { dir, request = fetch, now = Date.now } = options;
  const remaining = budget(now, options.budgetMs ?? releaseBudgetMs);
  const lookups = new Map<string, Promise<PackageReleases | undefined>>();
  const lookup = async (source: ReleaseHistorySource, name: string) => {
    const path = join(dir, source.registry, `${encodeURIComponent(name)}.json`);
    const cached = await readEntry(path);
    if (cached && now() - cached.writtenAt < releaseTtlMs) return cached.releases;
    const left = remaining();
    if (left <= 0) return cached?.releases;
    const fetched = await fetchReleases(source, name, request, left).catch(() => undefined);
    if (!fetched) return cached?.releases;
    await writeEntry(path, { writtenAt: now(), releases: fetched }).catch(() => undefined);
    return fetched;
  };
  return (source, name) => {
    const key = `${source.registry}\u0000${name}`;
    const known = lookups.get(key) ?? lookup(source, name);
    lookups.set(key, known);
    return known;
  };
}

interface Entry {
  writtenAt: number;
  releases: PackageReleases;
}

const timeoutMs = 15_000;
const userAgent = 'tolva (+https://github.com/tolva-dev/tolva)';

/** Milliseconds left of a budget that starts with the first request. */
function budget(now: Clock, totalMs: number): () => number {
  let deadline: number | undefined;
  return () => {
    deadline ??= now() + totalMs;
    return deadline - now();
  };
}

/** The registry's releases of `name`; a package it does not know (404) has none. */
async function fetchReleases(
  source: ReleaseHistorySource,
  name: string,
  request: typeof fetch,
  leftMs: number,
) {
  const url = source.url(name);
  if (!url.startsWith('https://')) throw new Error(`refusing to fetch ${url}: not https`);
  const headers = { 'user-agent': userAgent, ...source.headers };
  const signal = AbortSignal.timeout(Math.min(timeoutMs, leftMs));
  const response = await request(url, { headers, signal });
  if (response.status === 404) return { dates: {} };
  if (!response.ok) throw new Error(`GET ${url}: ${response.status}`);
  return source.read(await response.json());
}

async function readEntry(path: string): Promise<Entry | undefined> {
  const text = await readFile(path, 'utf8').catch(() => undefined);
  try {
    const entry = text === undefined ? undefined : (JSON.parse(text) as Partial<Entry>);
    return typeof entry?.writtenAt === 'number' && typeof entry.releases?.dates === 'object'
      ? (entry as Entry)
      : undefined;
  } catch {
    return undefined;
  }
}

async function writeEntry(path: string, entry: Entry): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(entry));
}
