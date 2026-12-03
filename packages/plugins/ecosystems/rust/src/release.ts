import type { ReleaseSupport } from '@tolva/plugin';

/** The version in Cargo.toml: the `[package]` table's, else the `[workspace.package]` one's. */
export const rustRelease: ReleaseSupport = {
  bump: [{ file: 'Cargo.toml', version: cargoVersion, bump: withCargoVersion }],
};

/** The version the root manifest declares as text; undefined for `version.workspace = true`. */
export function cargoVersion(text: string): string | undefined {
  const lines = text.split('\n');
  const index = versionLine(lines);
  return index === undefined ? undefined : versionPattern.exec(lines[index] ?? '')?.[2];
}

/** The text with only that version line changed. */
export function withCargoVersion(text: string, version: string): string | undefined {
  const lines = text.split('\n');
  const index = versionLine(lines);
  if (index === undefined) return undefined;
  const edited = (lines[index] ?? '').replace(versionPattern, `$1${version}$3`);
  return lines.map((line, at) => (at === index ? edited : line)).join('\n');
}

/** The line of the version in the first package table that declares one. */
function versionLine(lines: readonly string[]): number | undefined {
  const tables = ['[package]', '[workspace.package]'];
  return tables
    .map((header) =>
      versionIn(
        lines,
        lines.findIndex((line) => line.trim() === header),
      ),
    )
    .find((index) => index !== undefined);
}

function versionIn(lines: readonly string[], header: number): number | undefined {
  if (header < 0) return undefined;
  const end = lines.findIndex((line, at) => at > header && line.trim().startsWith('['));
  const index = lines
    .slice(header + 1, end < 0 ? undefined : end)
    .findIndex((line) => versionPattern.test(line));
  return index < 0 ? undefined : header + 1 + index;
}

const versionPattern = /^(\s*version\s*=\s*")([^"]+)(")/;
