import type { Ecosystem, FileSystem, VersionBump } from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';

/** The manifests the ecosystems know that declare a version, with their text at the base. */
export async function versionedManifests(fs: FileSystem, ecosystems: readonly Ecosystem[]) {
  const bumps = ecosystems.flatMap((ecosystem) => ecosystem.release?.bump ?? []);
  const texts = await Promise.all(bumps.map((bump) => fs.read(bump.file)));
  return bumps.flatMap((bump, index) => {
    const text = texts[index];
    return text !== undefined && bump.version(text) !== undefined ? [{ bump, text }] : [];
  });
}

export type VersionedManifest = { bump: VersionBump; text: string };

/** The version the first manifest declares, for a first release. */
export function declaredVersion(manifests: readonly VersionedManifest[]): string | undefined {
  const [first] = manifests;
  return first && first.bump.version(first.text);
}

/** Each manifest with the next version written in, as files to commit. */
export function bumpedManifests(manifests: readonly VersionedManifest[], version: string) {
  return manifests.flatMap(({ bump, text }): FileChange[] => {
    const content = bump.bump(text, version);
    return content === undefined ? [] : [{ path: bump.file, content }];
  });
}
