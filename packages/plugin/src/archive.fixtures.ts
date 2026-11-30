import { deflateRawSync, gzipSync } from 'node:zlib';

/** A zip archive of text files, stored or deflated. */
export function zipOf(files: Record<string, string>, method: 0 | 8 = 8): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content);
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const nameBytes = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end]));
}

/** A gzipped tar archive of text files, as registries publish source archives. */
export function tarGzOf(files: Record<string, string>): Uint8Array {
  return new Uint8Array(gzipSync(tarOf(files)));
}

/** A ustar archive of text files; names over 100 bytes get a GNU long-name entry. */
export function tarOf(files: Record<string, string | Uint8Array>): Uint8Array {
  const entries = Object.entries(files).flatMap(([name, content]) => {
    const data = typeof content === 'string' ? Buffer.from(content) : Buffer.from(content);
    const long = Buffer.byteLength(name) > 100;
    const own = [tarHeader(long ? name.slice(0, 100) : name, data.length, '0'), padded(data)];
    return long
      ? [
          tarHeader('././@LongLink', Buffer.byteLength(name), 'L'),
          padded(Buffer.from(name)),
          ...own,
        ]
      : own;
  });
  return new Uint8Array(Buffer.concat([...entries, Buffer.alloc(1024)]));
}

function tarHeader(name: string, size: number, type: string): Buffer {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100);
  header.write(size.toString(8).padStart(11, '0'), 124);
  header.write(type, 156);
  header.write('ustar', 257);
  return header;
}

function padded(data: Buffer): Buffer {
  return Buffer.concat([data, Buffer.alloc((512 - (data.length % 512)) % 512)]);
}
