import { inflateRawSync } from 'node:zlib';

const endOfCentralDirectory = 0x06054b50;
const centralEntry = 0x02014b50;
const maxEntry = 64 * 1024 * 1024;

/** The files of a zip archive by path, with each entry's inflated size capped. */
export function unzip(archive: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const end = findEnd(view);
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const files = new Map<string, Uint8Array>();
  for (let index = 0; index < count; index++) {
    if (view.getUint32(offset, true) !== centralEntry)
      throw new Error('corrupt zip central directory');
    const entry = readEntry(archive, view, offset);
    if (!entry.name.endsWith('/')) files.set(entry.name, entry.data);
    offset = entry.next;
  }
  return files;
}

function findEnd(view: DataView): number {
  for (
    let offset = view.byteLength - 22;
    offset >= Math.max(0, view.byteLength - 65_557);
    offset--
  ) {
    if (view.getUint32(offset, true) === endOfCentralDirectory) return offset;
  }
  throw new Error('not a zip archive');
}

function readEntry(archive: Uint8Array, view: DataView, offset: number) {
  const method = view.getUint16(offset + 10, true);
  const compressedSize = view.getUint32(offset + 20, true);
  const nameLength = view.getUint16(offset + 28, true);
  const extraLength = view.getUint16(offset + 30, true);
  const commentLength = view.getUint16(offset + 32, true);
  const localHeader = view.getUint32(offset + 42, true);
  const name = new TextDecoder().decode(archive.subarray(offset + 46, offset + 46 + nameLength));
  const dataStart =
    localHeader +
    30 +
    view.getUint16(localHeader + 26, true) +
    view.getUint16(localHeader + 28, true);
  const raw = archive.subarray(dataStart, dataStart + compressedSize);
  const data =
    method === 0
      ? raw
      : method === 8
        ? new Uint8Array(inflateRawSync(raw, { maxOutputLength: maxEntry }))
        : unsupported(method);
  return { name, data, next: offset + 46 + nameLength + extraLength + commentLength };
}

function unsupported(method: number): never {
  throw new Error(`unsupported zip compression method ${method}`);
}
