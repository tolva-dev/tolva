import { describe, expect, it } from 'vitest';
import { tarGzOf, tarOf, zipOf } from './testing/archives.ts';
import { untar, untarGz, withoutTopDirectory } from './tar.ts';
import { unzip } from './zip.ts';

const decoded = (files: Map<string, Uint8Array>) =>
  Object.fromEntries([...files].map(([path, data]) => [path, new TextDecoder().decode(data)]));

describe('archives', () => {
  const long = `pkg-1.0/${'deep/'.repeat(30)}file.txt`;

  it('reads the files of tar, gzipped tar, and zip archives', () => {
    const files = { 'pkg-1.0/a.txt': 'a\n', 'pkg-1.0/empty': '', [long]: 'long' };
    expect(decoded(untar(tarOf(files)))).toEqual(files);
    expect(decoded(untarGz(tarGzOf(files)))).toEqual(files);
    expect(decoded(unzip(zipOf(files)))).toEqual(files);
  });

  it('reads stored zip entries and rejects data that is not a zip archive', () => {
    expect(decoded(unzip(zipOf({ 'a.txt': 'stored' }, 0)))).toEqual({ 'a.txt': 'stored' });
    expect(() => unzip(new Uint8Array(40))).toThrow('not a zip archive');
  });

  it.each([
    [{ 'pkg-1.0/a': '1', 'pkg-1.0/b/c': '2' }, ['a', 'b/c']],
    [{ 'pkg/a': '1', 'pkg-1.0.dist-info/RECORD': '2' }, ['pkg/a', 'pkg-1.0.dist-info/RECORD']],
    [{ 'pkg/a': '1', 'setup.py': '2' }, ['pkg/a', 'setup.py']],
  ])('removes the one top directory of %j', (files, paths) => {
    expect([...withoutTopDirectory(untar(tarOf(files))).keys()]).toEqual(paths);
  });
});
