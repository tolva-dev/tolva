import { tomlTables, type IgnoreFile, type TomlTable } from '@tolva/plugin';

/**
 * `osv-scanner.toml`, read next to each lockfile: `[[IgnoredVulns]]` and `[[PackageOverrides]]`
 * that ignore a package or its vulnerabilities. A changed scope or expiry reads as a new ignore;
 * a changed `reason` alone does not.
 */
export const osvScannerIgnores: IgnoreFile = {
  tool: 'osv-scanner',
  paths: ['**/osv-scanner.toml'],
  entries: (content) => tomlTables(content).filter(ignoring).map(entryOf),
};

const ignoreKeys = ['ignore', 'vulnerability.ignore', 'license.ignore'];

function ignoring(table: TomlTable): boolean {
  if (table.header === 'IgnoredVulns') return true;
  return (
    table.header === 'PackageOverrides' &&
    ignoreKeys.some((key) => table.values.get(key) === 'true')
  );
}

function entryOf(table: TomlTable): string {
  const scope = [...table.values]
    .filter(([key]) => key !== 'reason')
    .map(([key, value]) => `${key} = ${value}`)
    .toSorted();
  return `${table.header}: ${scope.join(', ')}`;
}
