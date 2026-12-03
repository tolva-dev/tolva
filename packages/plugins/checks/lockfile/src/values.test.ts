import { describe, expect, it } from 'vitest';
import { noTools, runCheck, type Ecosystem, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts } from '@tolva/core/testing';
import type { PackageReleaseLookup, ReleaseHistorySource } from '@tolva/plugin';
import { lockfile } from './index.ts';

const history: ReleaseHistorySource = {
  registry: 'toy',
  packageManagers: ['toypm'],
  url: (name) => `https://toy.example/${name}`,
  read: () => ({ dates: {} }),
};
const toy: Ecosystem = {
  id: 'toy',
  lockfiles: [
    {
      path: 'toy.lock',
      packageManager: 'toypm',
      parse: (text) => text.split('\n').filter(Boolean).map(locked),
      declared: (text) => ({
        direct: text
          .split('\n')
          .filter((line) => line.endsWith(' *'))
          .map(locked),
        workspace: ['self'],
      }),
    },
    { path: 'other.lock', packageManager: 'otherpm', parse: (text) => [locked(text)] },
  ],
  releaseHistories: [history],
};
const facts = { ...noFacts, packageManagers: ['toypm', 'otherpm'] };
const lock = 'a 1.0.0 *\nb 2.0.0 *\nb 1.0.0\nc 1.0.0\nc 1.0.0\nself 0.1.0\n';
const releases: Record<string, { latest?: string; dates: Record<string, string> }> = {
  a: {
    latest: '1.1.0',
    dates: { '1.0.0': '2024-01-01T00:00:00Z', '1.1.0': '2025-07-02T12:00:00Z' },
  },
  b: { latest: '2.0.0', dates: { '2.0.0': '2026-01-01T00:00:00Z' } },
};

function locked(line: string) {
  const [name = '', version = ''] = line.split(' ');
  return { name, version };
}

async function values(files: Record<string, string>, tools: ToolSource = noTools) {
  const run = { modules: [lockfile], fs: memoryFs(files), facts, ecosystems: [toy], tools };
  const indicators = (await runCheck(run)).aspects.flatMap((aspect) => aspect.indicators);
  return Object.fromEntries(
    indicators.filter((i) => i.id.startsWith('deps/')).map((i) => [i.id, [i.value, i.unit]]),
  );
}

const withReleases = (lookup: PackageReleaseLookup): ToolSource => ({
  ...noTools,
  releases: lookup,
});

describe('dependency raw values', () => {
  it('counts direct and transitive packages and sums the libyear of the direct ones', async () => {
    const tools = withReleases(async (_, name) => releases[name] ?? { dates: {} });
    expect(await values({ 'toy.lock': lock, 'other.lock': 'z 1.0.0' }, tools)).toEqual({
      'deps/direct': [2, 'packages'],
      'deps/transitive': [2, 'packages'],
      'deps/libyear': [1.5, 'years'],
    });
  });

  it('has no libyear when a lookup fails or without registry access', async () => {
    const failing = withReleases(async (_, name) => (name === 'a' ? undefined : releases[name]));
    expect(await values({ 'toy.lock': lock }, failing)).toEqual({
      'deps/direct': [2, 'packages'],
      'deps/transitive': [2, 'packages'],
    });
    expect(Object.keys(await values({ 'toy.lock': lock }))).toEqual([
      'deps/direct',
      'deps/transitive',
    ]);
  });

  it.each([
    [
      'the owner turned lookups off',
      { ...noTools, releasesOff: 'registry lookups are off' },
      'registry lookups are off',
    ],
    ['the runner has no registry access', noTools, 'no registry release lookups here'],
    [
      'a lookup finds no dates',
      withReleases(async (_, name) => (name === 'a' ? undefined : releases[name])),
      'failed: no release dates for 1 of 2 direct dependencies',
    ],
  ])('says why libyear is missing when %s', async (_, tools, reason) => {
    const run = {
      modules: [lockfile],
      fs: memoryFs({ 'toy.lock': lock }),
      facts,
      ecosystems: [toy],
      tools,
    };
    const [status] = (await runCheck(run)).modules;
    expect(status?.skippedProviders?.[0]?.id).toBe('package-ages');
    expect(status?.skippedProviders?.[0]?.reason).toContain(reason);
  });

  it('has no counts without a lockfile that records the declared packages', async () => {
    expect(await values({ 'other.lock': 'z 1.0.0' })).toEqual({});
  });
});
