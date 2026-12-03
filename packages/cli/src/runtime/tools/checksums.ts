/**
 * The SHA-256 of each engine package's file, by version and then package name, embedded in a
 * release build of tolva from the engine release's `SHA256SUMS` (`scripts/engine-checksums.ts`).
 */
export type EmbeddedChecksums = Readonly<Record<string, Readonly<Record<string, string>>>>;

/**
 * What the file of package `name` at `version` must hash to: the embedded SHA-256 when this build
 * embeds the version (an empty string, which no file matches, when the version lacks the package),
 * or undefined in a development build, which checks the SHA-256 the package declares instead.
 */
export function embeddedSha256(
  checksums: EmbeddedChecksums,
  name: string,
  version: string,
): string | undefined {
  const sums = checksums[version.replace(/^v/, '')];
  return sums === undefined ? undefined : (sums[name] ?? '');
}

/** Whether this build embeds the checksums of `version`'s packages. */
export function embedsVersion(checksums: EmbeddedChecksums, version: string): boolean {
  return checksums[version.replace(/^v/, '')] !== undefined;
}
