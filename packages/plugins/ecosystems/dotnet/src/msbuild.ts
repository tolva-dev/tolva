import {
  blobUpdates,
  pairedUpdates,
  type ChangedLines,
  type DependencyUpdate,
  type Entry,
} from '@tolva/plugin';

const packageElement =
  /<Package(?:Reference|Version)\s+(?:Include|Update)="([^"$]+)"\s+Version="\[?(\d[^"\],]*)\]?"/i;
const packageElements =
  /<Package(?:Reference|Version)\s+(?:Include|Update)="([^"$]+)"\s+Version="([^"]+)"/gi;
const propertyElement = /<([A-Za-z_][\w.-]*)>([^<$]*)<\/\1>/g;
const propertyReference = /\$\(([\w.-]+)\)/g;
const pinnedVersion = /^\[?(\d[^\],]*)\]?$/;

/**
 * `PackageReference` and `PackageVersion` versions of the whole project or `.props` files, with
 * `$(Prop)` resolved from the properties the same file sets; without both files, the changed lines
 * with literal versions.
 */
export function msbuildUpdates(file: ChangedLines): DependencyUpdate[] {
  return blobUpdates(file, 'nuget', packageEntries) ?? pairedUpdates(file, packageElement, 'nuget');
}

function packageEntries(text: string): Entry[] {
  const properties = new Map(
    [...text.matchAll(propertyElement)].map((match) => [match[1] ?? '', match[2] ?? '']),
  );
  return [...text.matchAll(packageElements)].flatMap(([, name = '', version = '']) => {
    const resolved = version.replace(
      propertyReference,
      (_, key: string) => properties.get(key) ?? '$',
    );
    const pinned = pinnedVersion.exec(resolved)?.[1];
    return pinned && !pinned.includes('$') ? [[name, pinned] as const] : [];
  });
}
