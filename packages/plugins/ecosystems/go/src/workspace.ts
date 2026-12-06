import { posix } from 'node:path';
import type { FileSystem, WorkspacePackage } from '@tolva/plugin';

/** The modules a `go.work` uses, named by their `go.mod` module path. */
export async function goWorkspace(fs: FileSystem): Promise<WorkspacePackage[]> {
  const work = await fs.read('go.work');
  if (work === undefined) return [];
  const paths = [...new Set(directives(work, 'use').map(cleanPath))].filter(
    (path) => path !== '.' && path !== '' && !path.startsWith('..'),
  );
  const modules = await Promise.all(
    paths.map(async (path) => ({ path, text: await fs.read(posix.join(path, 'go.mod')) })),
  );
  return modules
    .flatMap(({ path, text }) => (text === undefined ? [] : [moduleOf(path, text)]))
    .toSorted((a, b) => a.path.localeCompare(b.path));
}

function moduleOf(path: string, text: string): WorkspacePackage {
  const name = directives(text, 'module')[0]?.split(/\s+/)[0];
  const required = directives(text, 'require').flatMap((line) => line.split(/\s+/)[0] ?? []);
  return { name: name || path, path, dependsOn: [...new Set(required)].filter(Boolean).toSorted() };
}

function cleanPath(directive: string): string {
  const path = directive.split(/\s+/)[0]?.replaceAll('"', '') ?? '';
  return posix.normalize(path).replace(/\/+$/, '');
}

/** The lines of one directive, as `use ./a` or each line of `use ( … )`, without the verb. */
function directives(text: string, verb: string): string[] {
  const lines = text.split('\n').map((line) => line.replace(/\/\/.*$/, '').trim());
  return lines.reduce<{ inBlock: boolean; found: string[] }>(
    ({ inBlock, found }, line) => {
      if (inBlock) {
        if (line === ')') return { inBlock: false, found };
        return { inBlock, found: line ? [...found, line] : found };
      }
      if (line === `${verb} (`) return { inBlock: true, found };
      const single = line.startsWith(`${verb} `) ? [line.slice(verb.length + 1).trim()] : [];
      return { inBlock: false, found: [...found, ...single] };
    },
    { inBlock: false, found: [] },
  ).found;
}
