import { gunzipSync } from 'node:zlib';

const block = 512;
const maxSize = 256 * 1024 * 1024;

/** The regular files of a gzipped tar archive by path, such as a published source archive. */
export function untarGz(archive: Uint8Array): Map<string, Uint8Array> {
  return untar(new Uint8Array(gunzipSync(archive, { maxOutputLength: maxSize })));
}

/** The regular files of a tar archive by path; long names from GNU and pax headers are honored. */
export function untar(archive: Uint8Array): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  let offset = 0;
  let longName: string | undefined;
  while (offset + block <= archive.length && archive[offset] !== 0) {
    const header = headerAt(archive, offset);
    const data = archive.subarray(offset + block, offset + block + header.size);
    offset += block + Math.ceil(header.size / block) * block;
    if (header.type === 'L' || header.type === 'x') {
      longName = header.type === 'L' ? text(data) : paxPath(data);
      continue;
    }
    if (header.type === '0' || header.type === '\0') files.set(longName ?? header.name, data);
    longName = undefined;
  }
  return files;
}

/** The files with the one directory every path starts with removed, as `pkg-1.0/` in an sdist. */
export function withoutTopDirectory(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  const tops = new Set([...files.keys()].map((path) => path.split('/')[0]));
  const nested = [...files.keys()].every((path) => path.includes('/'));
  if (tops.size !== 1 || !nested) return files;
  return new Map([...files].map(([path, data]) => [path.slice(path.indexOf('/') + 1), data]));
}

function headerAt(archive: Uint8Array, offset: number) {
  const field = (start: number, length: number) =>
    text(archive.subarray(offset + start, offset + start + length));
  const prefix = field(345, 155);
  const name = field(0, 100);
  return {
    name: prefix ? `${prefix}/${name}` : name,
    size: Number.parseInt(field(124, 12).trim() || '0', 8),
    type: String.fromCharCode(archive[offset + 156] ?? 0),
  };
}

function text(bytes: Uint8Array): string {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end === -1 ? bytes : bytes.subarray(0, end));
}

function paxPath(data: Uint8Array): string | undefined {
  return /(?:^|\n)\d+ path=([^\n]*)\n/.exec(text(data))?.[1];
}
