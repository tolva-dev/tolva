import { sha256 } from '@tolva/plugin';
import { recordedTools, tarGzOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { galleryLock, httpVersions } from './pub.fixtures.ts';
import { hostedEntries, pubUpdates } from './updates.ts';

const update = { ecosystem: 'pub', name: 'http', from: '1.1.0', to: '1.1.2', path: 'pubspec.lock' };
const api = (version: string) => `https://pub.dev/api/packages/http/versions/${version}`;
const archives = {
  '1.1.0': tarGzOf({ 'lib/http.dart': '// 1\n' }),
  '1.1.2': tarGzOf({ 'lib/http.dart': '// 2\n', 'hook/build.dart': 'void main() {}\n' }),
};
const withDigests = (version: '1.1.0' | '1.1.2', digest = sha256(archives[version])) => ({
  ...httpVersions[version],
  archive_sha256: digest,
});

describe('pubUpdates.read', () => {
  it('reads hosted packages of the whole lockfiles, skipping SDK packages', () => {
    expect(hostedEntries(galleryLock)).toEqual([
      ['http', '1.1.0'],
      ['file', '7.0.0'],
    ]);
    const head = galleryLock.replace('version: "1.1.0"', 'version: "1.1.2"');
    const file = { path: 'app/pubspec.lock', added: [], removed: [], base: galleryLock, head };
    expect(pubUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['http', '1.1.0', '1.1.2'],
    ]);
    expect(pubUpdates.read({ ...file, path: 'pubspec.yaml' })).toEqual([]);
    expect(pubUpdates.references('http')).toEqual(['package:http/']);
  });

  it('names a changed version by the name line before it in the hunk', () => {
    const hunks = [
      [
        '       name: http',
        '-      sha256: "aaa"',
        '+      sha256: "bbb"',
        '       url: "https://pub.dev"',
        '     source: hosted',
        '-    version: "1.1.0"',
        '+    version: "1.1.2"',
      ],
    ];
    const read = pubUpdates.read({ path: 'pubspec.lock', added: [], removed: [], hunks });
    expect(read.map(({ name, to }) => [name, to])).toEqual([['http', '1.1.2']]);
  });
});

describe('pubUpdates.upstream', () => {
  it('diffs the archives and notes the SDK constraint, new dependencies, and a build hook', async () => {
    const tools = recordedTools({
      [api('1.1.0')]: withDigests('1.1.0'),
      [api('1.1.2')]: withDigests('1.1.2'),
      [httpVersions['1.1.0'].archive_url]: archives['1.1.0'],
      [httpVersions['1.1.2'].archive_url]: archives['1.1.2'],
    });
    const facts = await pubUpdates.upstream(update, tools);
    expect(facts.diff).toContain('-// 1\n+// 2');
    expect(facts.notes).toEqual([
      'Dart SDK constraint: ^3.0.0 -> ^3.2.0',
      'adds dependencies: web',
    ]);
    expect(facts.findings.map(({ path, title }) => [path, title])).toEqual([
      ['upstream:http/hook/build.dart', 'Adds a build hook'],
    ]);
  });

  it('flags an archive whose digest differs from the one pub.dev lists', async () => {
    const tools = recordedTools({
      [api('1.1.0')]: withDigests('1.1.0'),
      [api('1.1.2')]: { ...httpVersions['1.1.2'], retracted: true },
      [httpVersions['1.1.0'].archive_url]: archives['1.1.0'],
      [httpVersions['1.1.2'].archive_url]: archives['1.1.2'],
    });
    const facts = await pubUpdates.upstream(update, tools);
    expect(facts.notes[0]).toBe('the new version is retracted');
    expect(facts.findings.map(({ title }) => title)).toEqual([
      'Archive digest does not match',
      'Adds a build hook',
    ]);
  });

  it('reports a failed lookup', async () => {
    const facts = await pubUpdates.upstream(update, recordedTools({}));
    expect(facts.diff).toMatch(/^pub\.dev lookup failed: GET .*: 404$/);
  });
});
