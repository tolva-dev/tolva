import { describe, expect, it } from 'vitest';
import { tarGzOf } from './testing/archives.ts';
import { archiveDiff, checksumFinding, sha256 } from './upstream.ts';
import { untarGz } from './tar.ts';

describe('archiveDiff', () => {
  it('diffs two downloaded archives and lists added and changed paths', () => {
    const archives = {
      from: tarGzOf({ 'a.txt': '1\n' }),
      to: tarGzOf({ 'a.txt': '2\n', 'b.txt': 'new\n' }),
    };
    const { diff, added, changed } = archiveDiff(archives, untarGz);
    expect(diff).toContain('-1\n+2');
    expect(added).toEqual(['b.txt']);
    expect(changed).toEqual(['a.txt']);
  });
});

describe('sha256', () => {
  it('digests bytes in lowercase hex and names the archive in a mismatch finding', () => {
    expect(sha256(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(checksumFinding('fmt', 'fmt-1.0.zip', 'aa')).toMatchObject({
      path: 'upstream:fmt/fmt-1.0.zip',
      severity: 'high',
    });
  });
});
