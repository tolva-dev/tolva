import { recordedTools, tarGzOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { swiftLintBase, swiftLintResolved } from './updates.fixtures.ts';
import { swiftUpdates } from './updates.ts';

const update = {
  ecosystem: 'swift',
  name: 'github.com/jpsim/SourceKitten',
  from: '0.38.0',
  to: '0.39.0',
  path: 'Package.resolved',
};
const archive = (tag: string) =>
  `https://github.com/jpsim/SourceKitten/archive/refs/tags/${tag}.tar.gz`;
const source = (top: string, manifest: string, code: string) =>
  tarGzOf({ [`${top}/Package.swift`]: manifest, [`${top}/Source/File.swift`]: code });

describe('swiftUpdates.read', () => {
  it('pairs the pins of the whole files by repository', () => {
    const file = {
      path: 'Package.resolved',
      added: [],
      removed: [],
      base: swiftLintBase,
      head: swiftLintResolved.head,
    };
    expect(swiftUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['github.com/jpsim/SourceKitten', '0.38.0', '0.39.0'],
    ]);
    expect(swiftUpdates.read({ ...file, path: 'Package.swift' })).toEqual([]);
  });

  it('names a changed version line by the location before it in the hunk', () => {
    const hunks = [
      [
        '       "location" : "https://github.com/apple/swift-argument-parser.git",',
        '       "state" : {',
        '-        "revision" : "aaa",',
        '-        "version" : "1.8.1"',
        '+        "revision" : "bbb",',
        '+        "version" : "1.8.2"',
      ],
    ];
    const read = swiftUpdates.read({ path: 'App/Package.resolved', added: [], removed: [], hunks });
    expect(read.map(({ name, from, to }) => [name, from, to])).toEqual([
      ['github.com/apple/swift-argument-parser', '1.8.1', '1.8.2'],
    ]);
    expect(swiftUpdates.references('github.com/apple/swift-argument-parser')).toEqual([
      'import ArgumentParser',
    ]);
  });
});

describe('swiftUpdates.upstream', () => {
  it('diffs the tag archives, trying a v prefix, and flags a new plugin', async () => {
    const tools = recordedTools({
      [archive('0.38.0')]: source('SourceKitten-0.38.0', 'targets: []\n', 'let a = 1\n'),
      [archive('v0.39.0')]: source(
        'SourceKitten-0.39.0',
        'targets: [.plugin(name: "Gen", capability: .buildTool())]\n',
        'let a = 2\n',
      ),
    });
    const facts = await swiftUpdates.upstream(update, tools);
    expect(facts.diff).toContain('-let a = 1\n+let a = 2');
    expect(facts.findings.map(({ path, title }) => [path, title])).toEqual([
      ['upstream:github.com/jpsim/SourceKitten/Package.swift', 'Adds a package plugin'],
    ]);
  });

  it('compares only GitHub repositories and reports a failed download', async () => {
    const tools = recordedTools({});
    const gitlab = await swiftUpdates.upstream({ ...update, name: 'gitlab.com/a/b' }, tools);
    expect(gitlab.diff).toBe('only packages hosted on GitHub are compared');
    expect((await swiftUpdates.upstream(update, tools)).diff).toMatch(
      /^tag archive download failed: GET .*v0\.38\.0\.tar\.gz: 404$/,
    );
  });
});
