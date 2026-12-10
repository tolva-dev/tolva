import { posix } from 'node:path';
import { parse } from 'yaml';
import { memberDirectories, type FileSystem, type WorkspacePackage } from '@tolva/plugin';

const sections = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

/** The members of a pnpm workspace (`pnpm-workspace.yaml`) or an npm or yarn one (`workspaces`). */
export async function javascriptWorkspace(fs: FileSystem): Promise<WorkspacePackage[]> {
  const globs = [
    ...pnpmGlobs(await fs.read('pnpm-workspace.yaml')),
    ...npmGlobs(await fs.read('package.json')),
  ];
  const directories = await memberDirectories(fs, globs, 'package.json');
  const manifests = await Promise.all(
    directories.map(async (path) => ({
      path,
      manifest: objectOf(await fs.read(posix.join(path, 'package.json'))),
    })),
  );
  return manifests.map(({ path, manifest }) => ({
    name: typeof manifest.name === 'string' ? manifest.name : path,
    path,
    dependsOn: dependencyNames(manifest),
  }));
}

function pnpmGlobs(text: string | undefined): string[] {
  if (text === undefined) return [];
  try {
    return stringsOf(objectOf(parse(text) as unknown).packages);
  } catch {
    return [];
  }
}

function npmGlobs(text: string | undefined): string[] {
  const workspaces = objectOf(text).workspaces;
  return Array.isArray(workspaces)
    ? stringsOf(workspaces)
    : stringsOf(objectOf(workspaces).packages);
}

function dependencyNames(manifest: Record<string, unknown>): string[] {
  const names = sections.flatMap((section) => Object.keys(objectOf(manifest[section])));
  return [...new Set(names)].toSorted();
}

function objectOf(value: unknown): Record<string, unknown> {
  const parsed = typeof value === 'string' ? safeJson(value) : value;
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}
