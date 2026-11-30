import { recordedTools, tarGzOf, tarOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import type { GemVersion } from './rubygems.ts';
import { bundlerUpdates } from './updates.ts';

/** `GET https://rubygems.org/api/v2/rubygems/rack/versions/<version>.json`, recorded 2026-11-30 and trimmed. */
const rack: Record<string, GemVersion> = {
  '3.1.7': {
    changelog_uri: 'https://github.com/rack/rack/blob/main/CHANGELOG.md',
    dependencies: { runtime: [] },
  },
  '3.1.8': {
    changelog_uri: 'https://github.com/rack/rack/blob/main/CHANGELOG.md',
    dependencies: { runtime: [] },
  },
};
const api = (version: string) =>
  `https://rubygems.org/api/v2/rubygems/rack/versions/${version}.json`;
const download = (version: string) => `https://rubygems.org/downloads/rack-${version}.gem`;
const gem = (files: Record<string, string>) =>
  tarOf({ 'metadata.gz': 'x', 'data.tar.gz': tarGzOf(files), 'checksums.yaml.gz': 'y' });
const update = {
  ecosystem: 'bundler',
  name: 'rack',
  from: '3.1.7',
  to: '3.1.8',
  path: 'Gemfile.lock',
};

describe('bundlerUpdates', () => {
  it('reads locked versions, not dependency constraints, and ignores platforms', () => {
    const file = {
      path: 'Gemfile.lock',
      removed: [
        '    rack (3.1.7)',
        '      rack (>= 3.0)',
        '    nokogiri (1.16.0-x86_64-linux)',
        '   2.5.3',
      ],
      added: [
        '    rack (3.1.8)',
        '      rack (>= 3.1)',
        '    nokogiri (1.16.1-x86_64-linux)',
        '   2.5.4',
      ],
    };
    expect(bundlerUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['rack', '3.1.7', '3.1.8'],
      ['nokogiri', '1.16.0', '1.16.1'],
    ]);
  });

  it('compares the specs of the whole lockfiles, not constraints or platforms', () => {
    const lock = (rack: string) =>
      [
        'GEM',
        '  specs:',
        '    nokogiri (1.16.0-x86_64-linux)',
        '      racc (~> 1.4)',
        '    nokogiri (1.16.0-arm64-darwin)',
        `    rack (${rack})`,
        '',
        'DEPENDENCIES',
        '  rack (>= 3.0)',
        '',
        'BUNDLED WITH',
        '   2.5.3',
      ].join('\r\n');
    const file = { path: 'Gemfile.lock', removed: [], added: [] };
    const updates = bundlerUpdates.read({ ...file, base: lock('3.1.7'), head: lock('3.1.8') });
    expect(updates.map(({ name, from, to }) => [name, from, to])).toEqual([
      ['rack', '3.1.7', '3.1.8'],
    ]);
  });

  it('searches requires by the gem name and its dashed path', () => {
    expect(bundlerUpdates.references('rack-test')).toEqual([
      "require 'rack-test'",
      'require "rack-test"',
      "require 'rack-test/",
      'require "rack-test/',
      "require 'rack/test'",
      'require "rack/test"',
      "require 'rack/test/",
      'require "rack/test/',
    ]);
  });

  it('diffs the files inside the gems and links the changelog', async () => {
    const tools = recordedTools({
      [api('3.1.7')]: rack['3.1.7'],
      [api('3.1.8')]: rack['3.1.8'],
      [download('3.1.7')]: gem({ 'lib/rack.rb': 'VERSION = "3.1.7"\n' }),
      [download('3.1.8')]: gem({ 'lib/rack.rb': 'VERSION = "3.1.8"\n' }),
    });
    const facts = await bundlerUpdates.upstream(update, tools);
    expect(facts.notes).toEqual(['changelog: https://github.com/rack/rack/blob/main/CHANGELOG.md']);
    expect(facts.diff).toContain(
      '--- a/lib/rack.rb\n+++ b/lib/rack.rb\n@@ -1,1 +1,1 @@\n-VERSION = "3.1.7"\n+VERSION = "3.1.8"',
    );
    expect(facts.findings).toEqual([]);
  });

  it('flags a new native extension and notes added runtime dependencies', async () => {
    const next = { ...rack['3.1.8'], dependencies: { runtime: [{ name: 'ffi' }] } };
    const tools = recordedTools({
      [api('3.1.7')]: rack['3.1.7'],
      [api('3.1.8')]: next,
      [download('3.1.7')]: gem({ 'lib/rack.rb': '' }),
      [download('3.1.8')]: gem({
        'lib/rack.rb': '',
        'ext/rack/extconf.rb': 'create_makefile("x")\n',
      }),
    });
    const facts = await bundlerUpdates.upstream(update, tools);
    expect(facts.notes).toContain('adds dependencies: ffi');
    expect(facts.findings.map((finding) => finding.path)).toEqual([
      'upstream:rack/ext/rack/extconf.rb',
    ]);
  });

  it('says the download failed when the gem has no data archive', async () => {
    const tools = recordedTools({ [download('3.1.7')]: tarOf({}), [download('3.1.8')]: tarOf({}) });
    const facts = await bundlerUpdates.upstream(update, tools);
    expect(facts.notes).toEqual(['RubyGems version lookup failed']);
    expect(facts.diff).toBe('gem download failed: no data.tar.gz in the gem');
  });
});
