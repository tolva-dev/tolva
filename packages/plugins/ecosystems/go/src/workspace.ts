import { posix } from 'node:path';
import type { FileSystem, WorkspacePackage } from '@tolva/plugin';
import { goDirectives } from './go-mod.ts';

/** The modules a `go.work` uses, named by their `go.mod` module path. */
export async function goWorkspace(fs: FileSystem): Promise<WorkspacePackage[]> {
  const work = await fs.read('go.work');
  if (work === undefined) return [];
  const paths = [...new Set(goDirectives(work, 'use').map(cleanPath))].filter(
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
  const name = goDirectives(text, 'module')[0]?.split(/\s+/)[0];
  const required = goDirectives(text, 'require').flatMap((line) => line.split(/\s+/)[0] ?? []);
  return { name: name || path, path, dependsOn: [...new Set(required)].filter(Boolean).toSorted() };
}

function cleanPath(directive: string): string {
  const path = directive.split(/\s+/)[0]?.replaceAll('"', '') ?? '';
  return posix.normalize(path).replace(/\/+$/, '');
}
