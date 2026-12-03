import { readFileSync, writeFileSync } from 'node:fs';
import { assetName, crateVersion, enginePackages } from './engine-packages.ts';

/** Where a release build of `@tolva/cli` reads the checksums of the engine packages from. */
export const checksumsModule = 'packages/cli/src/runtime/tools/embedded-checksums.ts';

/**
 * The SHA-256 of every engine package at `version`, by package name, from the `SHA256SUMS` of the
 * engine's GitHub release; every package must be listed.
 */
export function checksumsOf(sums: string, version: string): Record<string, string> {
  const byAsset = new Map(
    sums
      .split('\n')
      .map((line) => line.trim().split(/\s+\*?/))
      .filter((fields): fields is [string, string] => fields.length === 2)
      .map(([sha256, asset]) => [asset, sha256]),
  );
  return Object.fromEntries(
    enginePackages().map((engine) => {
      const sha256 = byAsset.get(assetName(engine, version));
      if (sha256 === undefined || !/^[0-9a-f]{64}$/.test(sha256))
        throw new Error(`SHA256SUMS has no SHA-256 for ${assetName(engine, version)}`);
      return [engine.name, sha256];
    }),
  );
}

/** The generated module embedding the checksums of `version`'s packages. */
export function checksumsSource(version: string, checksums: Record<string, string>): string {
  const entries = Object.entries(checksums).map(([name, sha]) => `    '${name}': '${sha}',\n`);
  return [
    '// Generated at release by `node scripts/engine-checksums.ts`; a development build embeds none.\n',
    "import type { EmbeddedChecksums } from './checksums.ts';\n\n",
    'export const embeddedChecksums: EmbeddedChecksums = {\n',
    `  '${version}': {\n${entries.join('')}  },\n`,
    '};\n',
  ].join('');
}

if (import.meta.main) {
  const [sums] = process.argv.slice(2);
  if (sums === undefined) throw new Error('usage: engine-checksums.ts <SHA256SUMS>');
  const version = crateVersion(readFileSync('crates/tolva-metrics/Cargo.toml', 'utf8'));
  const checksums = checksumsOf(readFileSync(sums, 'utf8'), version);
  writeFileSync(checksumsModule, checksumsSource(version, checksums));
}
