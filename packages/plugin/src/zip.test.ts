import { describe, expect, it } from 'vitest';
import { zipOf } from './testing/archives.ts';
import { unzip } from './zip.ts';

const centralSignature = 0x02014b50;

/** A one-entry stored zip with its central directory entry rewritten by `change`. */
function patchedZip(change: (view: DataView, central: number) => void): Uint8Array {
  const archive = zipOf({ 'a.txt': 'stored' }, 0);
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const central = Array.from({ length: archive.length - 3 }, (_, offset) => offset).find(
    (offset) => view.getUint32(offset, true) === centralSignature,
  );
  change(view, central ?? -1);
  return archive;
}

describe('unzip', () => {
  it.each([
    [
      'a broken central directory entry',
      (view: DataView, central: number) => view.setUint32(central, 0, true),
      'corrupt zip central directory',
    ],
    [
      'an unknown compression method',
      (view: DataView, central: number) => view.setUint16(central + 10, 12, true),
      'unsupported zip compression method 12',
    ],
  ])('rejects %s', (_case, change, message) => {
    expect(() => unzip(patchedZip(change))).toThrow(message);
  });
});
