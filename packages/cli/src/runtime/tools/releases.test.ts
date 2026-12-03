import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ReleaseHistorySource } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { packageReleaseLookup, releaseTtlMs } from './releases.ts';

const source: ReleaseHistorySource = {
  registry: 'toy',
  packageManagers: ['toypm'],
  url: (name) => `https://toy.example/${name}`,
  read: (body) => body as { latest: string; dates: Record<string, string> },
};
const releases = { latest: '1.0.0', dates: { '1.0.0': '2026-01-01T00:00:00Z' } };

function registry(responses: (Response | Error)[]) {
  const urls: string[] = [];
  const request = (async (url: string) => {
    urls.push(url);
    const next = responses.shift() ?? new Error('offline');
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  return { request, urls };
}

const lookupIn = async (request: typeof fetch, now: () => number) =>
  packageReleaseLookup({ dir: await mkdtemp(join(tmpdir(), 'tolva-releases-')), request, now });

describe('packageReleaseLookup', () => {
  it('fetches once, then answers from the cache within a day and once per run', async () => {
    const { request, urls } = registry([Response.json(releases)]);
    const lookup = await lookupIn(request, () => 0);
    expect(await lookup(source, 'a')).toEqual(releases);
    expect(await lookup(source, 'a')).toEqual(releases);
    expect(urls).toEqual(['https://toy.example/a']);
  });

  it('reads a package the registry does not know as one without dates', async () => {
    const { request } = registry([new Response('', { status: 404 })]);
    expect(await (await lookupIn(request, () => 0))(source, 'private')).toEqual({ dates: {} });
  });

  it('falls back to an expired entry offline, and has nothing without one', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tolva-releases-'));
    const online = registry([Response.json(releases)]);
    await packageReleaseLookup({ dir, request: online.request, now: () => 0 })(source, 'a');
    const offline = registry([new Error('offline'), new Response('', { status: 500 })]);
    const later = packageReleaseLookup({ dir, request: offline.request, now: () => releaseTtlMs });
    expect(await later(source, 'a')).toEqual(releases);
    expect(await later(source, 'b')).toBeUndefined();
    expect(offline.urls).toEqual(['https://toy.example/a', 'https://toy.example/b']);
  });

  it('stops asking the registries once the run budget is spent, keeping what it cached', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tolva-releases-'));
    const setup = registry([Response.json(releases)]);
    await packageReleaseLookup({ dir, request: setup.request, now: () => 0 })(source, 'stale');
    const clock = { now: releaseTtlMs * 2 };
    const { request, urls } = registry([Response.json(releases), Response.json(releases)]);
    const lookup = packageReleaseLookup({ dir, request, now: () => clock.now, budgetMs: 1_000 });
    expect(await lookup(source, 'a')).toEqual(releases);
    clock.now += 1_000;
    expect(await lookup(source, 'b')).toBeUndefined();
    expect(await lookup(source, 'stale')).toEqual(releases);
    expect(urls).toEqual(['https://toy.example/a']);
  });

  it('never fetches anything but https', async () => {
    const { request, urls } = registry([Response.json(releases)]);
    const plain = { ...source, url: (name: string) => `http://toy.example/${name}` };
    expect(await (await lookupIn(request, () => 0))(plain, 'a')).toBeUndefined();
    expect(urls).toEqual([]);
  });
});
