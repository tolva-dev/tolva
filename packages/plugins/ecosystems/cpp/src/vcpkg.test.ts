import { recordedTools } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { manifestPorts } from './vcpkg-manifest.ts';
import { vcpkgUpdates } from './vcpkg-updates.ts';
import { baselineCommits, baselines, forgottenServerManifest } from './vcpkg.fixtures.ts';

const raw = 'https://raw.githubusercontent.com/microsoft/vcpkg';
const head = forgottenServerManifest.replace(
  '07f4812200df3d3c931c0c8a6081d3b21fe2bf9f',
  baselineCommits.to,
);
const base = forgottenServerManifest.replace(
  '07f4812200df3d3c931c0c8a6081d3b21fe2bf9f',
  baselineCommits.from,
);
const update = {
  ecosystem: 'vcpkg',
  name: 'builtin-baseline',
  ...baselineCommits,
  path: 'vcpkg.json',
};
const text = (value: string) => new TextEncoder().encode(value);

describe('vcpkgUpdates.read', () => {
  it('reads the builtin-baseline of the whole manifests, else the hunks', () => {
    const file = { path: 'vcpkg.json', added: [], removed: [], base, head };
    expect(vcpkgUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['builtin-baseline', baselineCommits.from, baselineCommits.to],
    ]);
    const hunks = {
      path: 'vcpkg.json',
      removed: [`  "builtin-baseline": "${baselineCommits.from}"`],
      added: [`  "builtin-baseline": "${baselineCommits.to}"`],
    };
    expect(vcpkgUpdates.read(hunks)).toHaveLength(1);
    expect(vcpkgUpdates.read({ ...file, path: 'vcpkg-configuration.json' })).toEqual([]);
  });

  it('lists the ports of dependencies, features, and overrides', () => {
    expect(manifestPorts(forgottenServerManifest)).toEqual([
      'boost-asio',
      'fmt',
      'libiconv',
      'zlib',
      'lua',
    ]);
    expect(manifestPorts('not json')).toEqual([]);
  });
});

describe('vcpkgUpdates.upstream', () => {
  it("notes the manifest's ports the baseline moves and diffs their port files", async () => {
    const tools = {
      ...recordedTools({
        [`${raw}/${baselineCommits.from}/versions/baseline.json`]: baselines.from,
        [`${raw}/${baselineCommits.to}/versions/baseline.json`]: baselines.to,
        [`${raw}/${baselineCommits.from}/ports/zlib/portfile.cmake`]: text('REF v${VERSION}\n'),
        [`${raw}/${baselineCommits.to}/ports/zlib/portfile.cmake`]: text(
          'REF v${VERSION}\nPATCHES x.patch\n',
        ),
      }),
      read: async (path: string) => (path === 'vcpkg.json' ? head : undefined),
    };
    const facts = await vcpkgUpdates.upstream(update, tools);
    expect(facts.notes).toEqual(['fmt: 11.0.2#1 -> 12.2.0#1', 'zlib: 1.3.1 -> 1.3.2#2']);
    expect(facts.diff).toContain('+++ b/zlib/portfile.cmake');
    expect(facts.diff).toContain('+PATCHES x.patch');
  });

  it('says so when the manifest cannot be read', async () => {
    const tools = recordedTools({
      [`${raw}/${baselineCommits.from}/versions/baseline.json`]: baselines.from,
      [`${raw}/${baselineCommits.to}/versions/baseline.json`]: baselines.to,
    });
    expect((await vcpkgUpdates.upstream(update, tools)).notes).toEqual([
      'no ports read from the manifest',
    ]);
  });
});
