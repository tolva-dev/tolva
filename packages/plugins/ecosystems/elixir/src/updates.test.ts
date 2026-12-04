import { sha256 } from '@tolva/plugin';
import { recordedTools, tarGzOf, tarOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { castoreReleases, phoenixLock } from './hex.fixtures.ts';
import { mixUpdates, moduleReferences } from './updates.ts';

const update = {
  ecosystem: 'mix',
  name: 'castore',
  from: '1.0.19',
  to: '1.0.20',
  path: 'mix.lock',
};
const api = (version: string) => `https://hex.pm/api/packages/castore/releases/${version}`;
const tarball = (version: string) => `https://repo.hex.pm/tarballs/castore-${version}.tar`;
const hexTarball = (files: Record<string, string>) =>
  tarOf({ VERSION: '3', 'metadata.config': '', 'contents.tar.gz': tarGzOf(files) });
const tarballs = {
  '1.0.19': hexTarball({ 'lib/castore.ex': '# 1\n' }),
  '1.0.20': hexTarball({ 'lib/castore.ex': '# 2\n', Makefile: 'all:\n' }),
};
const release = (version: '1.0.19' | '1.0.20') => ({
  ...castoreReleases[version],
  checksum: sha256(tarballs[version]),
});

describe('mixUpdates.read', () => {
  it('pairs the hex.pm entries of the whole lockfiles by package name', () => {
    const head = phoenixLock.replace(
      '"castore": {:hex, :castore, "1.0.20"',
      '"castore": {:hex, :castore, "1.0.21"',
    );
    const private_ =
      '  "secret": {:hex, :secret, "2.0.0", "aa", [:mix], [], "hexpm:acme", "bb"},\n';
    const file = {
      path: 'mix.lock',
      added: [],
      removed: [],
      base: `${phoenixLock}${private_}`,
      head: `${head}${private_.replace('2.0.0', '2.1.0')}`,
    };
    expect(mixUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['castore', '1.0.20', '1.0.21'],
    ]);
    expect(mixUpdates.read({ ...file, path: 'mix.exs' })).toEqual([]);
  });

  it('guesses Elixir modules and the Erlang application', () => {
    expect(moduleReferences('phoenix_live_view')).toEqual([
      'PhoenixLiveView.',
      'Phoenix.LiveView',
      ':phoenix_live_view',
    ]);
    expect(moduleReferences('jason')).toEqual(['Jason.', ':jason']);
  });
});

describe('mixUpdates.upstream', () => {
  it('diffs the tarball contents and flags a new native build', async () => {
    const tools = recordedTools({
      [api('1.0.19')]: release('1.0.19'),
      [api('1.0.20')]: {
        ...release('1.0.20'),
        meta: { elixir: '~> 1.14', build_tools: ['mix', 'make'] },
      },
      [tarball('1.0.19')]: tarballs['1.0.19'],
      [tarball('1.0.20')]: tarballs['1.0.20'],
    });
    const facts = await mixUpdates.upstream(update, tools);
    expect(facts.diff).toContain('-# 1\n+# 2');
    expect(facts.notes).toEqual(['builds with: make', 'Elixir requirement: ~> 1.0 -> ~> 1.14']);
    expect(facts.findings.map(({ path, title }) => [path, title])).toEqual([
      ['upstream:castore/Makefile', 'Adds a native build'],
    ]);
  });

  it('flags a tarball whose checksum differs from the one hex.pm lists, and a retirement', async () => {
    const tools = recordedTools({
      [api('1.0.19')]: release('1.0.19'),
      [api('1.0.20')]: { ...castoreReleases['1.0.20'], retirement: { reason: 'security' } },
      [tarball('1.0.19')]: tarballs['1.0.19'],
      [tarball('1.0.20')]: hexTarball({ 'lib/castore.ex': '# 2\n' }),
    });
    const facts = await mixUpdates.upstream(update, tools);
    expect(facts.notes).toEqual(['the new version is retired: security']);
    expect(facts.findings.map(({ title }) => title)).toEqual(['Archive digest does not match']);
  });
});
