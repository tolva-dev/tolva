import { tomlItems, tomlTables, type IgnoreFile } from '@tolva/plugin';

/** `.gitleaksignore`: one finding fingerprint per line. */
export const gitleaksIgnoreFile: IgnoreFile = {
  tool: 'gitleaks',
  paths: ['.gitleaksignore'],
  entries: (content) =>
    content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#')),
};

/** `.gitleaks.toml`: each item of its allow lists (paths, regexes, commits, stop words) and each disabled rule. */
export const gitleaksAllowlists: IgnoreFile = {
  tool: 'gitleaks',
  paths: ['.gitleaks.toml'],
  entries: (content) =>
    tomlTables(content).flatMap((table) =>
      [...table.values]
        .filter(([key]) => ignoring(table.header, key))
        .flatMap(([key, raw]) => tomlItems(raw).map((item) => `${table.header}.${key}: ${item}`)),
    ),
};

function ignoring(header: string, key: string): boolean {
  if (header === 'extend') return key === 'disabledRules';
  return header.includes('allowlist') && key !== 'description';
}
