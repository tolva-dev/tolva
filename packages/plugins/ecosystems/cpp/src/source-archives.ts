import { untarGz, unzip, withoutTopDirectory } from '@tolva/plugin';

type Unpack = (archive: Uint8Array) => Map<string, Uint8Array>;

const unpackers: [RegExp, Unpack][] = [
  [/\.(tar\.gz|tgz)$/, untarGz],
  [/\.zip$/, unzip],
];

/** How a source archive is unpacked, by its URL, without the top directory; none for formats not read (`.tar.xz`). */
export function unpackerFor(url: string): Unpack | undefined {
  const path = url.split(/[?#]/)[0] ?? url;
  const found = unpackers.find(([pattern]) => pattern.test(path))?.[1];
  return found && ((archive) => withoutTopDirectory(found(archive)));
}
