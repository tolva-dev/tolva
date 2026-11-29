import type { DiffFile } from './transition.ts';

export interface DependencyUpdate {
  ecosystem: 'npm' | 'github-actions';
  name: string;
  from: string;
  to: string;
  path: string;
}

const npmEntry = /^\s*"(@?[\w.-]+(?:\/[\w.-]+)?)":\s*"([^"]+)",?\s*$/;
const manifestFields = new Set([
  'name',
  'version',
  'description',
  'main',
  'module',
  'types',
  'license',
  'homepage',
  'packageManager',
  'node',
  'npm',
  'pnpm',
  'yarn',
]);
const actionUse = /^\s*-?\s*uses:\s*['"]?([\w.-]+\/[\w./-]+)@([^\s'"#]+)['"]?\s*(?:#\s*(\S+))?/;

export function dependencyUpdates(files: DiffFile[]): DependencyUpdate[] {
  return files.flatMap((file) => {
    if (/(^|\/)package\.json$/.test(file.path)) return paired(file, npmEntry, 'npm');
    if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file.path))
      return paired(file, actionUse, 'github-actions');
    return [];
  });
}

function paired(
  file: DiffFile,
  pattern: RegExp,
  ecosystem: DependencyUpdate['ecosystem'],
): DependencyUpdate[] {
  const versions = (lines: string[]) =>
    new Map(
      lines.flatMap((line) => {
        const match = pattern.exec(line);
        return match?.[1] && match[2] ? [[match[1], match[3] ?? match[2]] as const] : [];
      }),
    );
  const before = versions(file.removed);
  const after = versions(file.added);
  return [...after.entries()].flatMap(([name, to]) => {
    const from = before.get(name);
    if (ecosystem === 'npm' && manifestFields.has(name)) return [];
    return from && from !== to
      ? [{ ecosystem, name, from: clean(from), to: clean(to), path: file.path }]
      : [];
  });
}

const rangePrefix = new Set(['^', '~', '>', '<', '=', ' ']);

function clean(version: string): string {
  const start = [...version].findIndex((char) => !rangePrefix.has(char));
  return start === -1 ? '' : version.slice(start);
}
