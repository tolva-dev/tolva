import { realpath } from 'node:fs/promises';
import { dirname, sep } from 'node:path';
import { repositorySlug } from '@tolva/runtime/forge/repositories.ts';
import type { Exec } from './exec.ts';
import type { InstalledPackage } from './package.ts';

/** Where the daemon's code comes from: a checkout of a repository it manages, or an installed package. */
export type CodeSource =
  | { kind: 'checkout'; root: string }
  | ({ kind: 'package' } & InstalledPackage)
  | { kind: 'none'; reason: string };

export interface SourceSources {
  /** The script this process runs. */
  script: string;
  /** This build's own package, as its manifest names it. */
  installed: InstalledPackage;
  repositories: readonly string[];
  exec: Exec;
  realpath?(path: string): Promise<string>;
}

/**
 * Where the script this process runs lives: among installed packages, this build's package;
 * else the git checkout around it, when its `origin` is one of the configured repositories.
 */
export async function codeSource(sources: SourceSources): Promise<CodeSource> {
  const path = await (sources.realpath ?? realpath)(sources.script);
  if (path.split(sep).includes('node_modules')) return { kind: 'package', ...sources.installed };
  const git = (...args: string[]) =>
    sources.exec('git', args, dirname(path)).then((out) => out.trim());
  const root = await git('rev-parse', '--show-toplevel').catch(() => undefined);
  if (!root) return { kind: 'none', reason: `${path} is neither in a package nor in a checkout` };
  const origin = await git('remote', 'get-url', 'origin').catch(() => '');
  const managed = new Set(sources.repositories.map((entry) => repositorySlug(entry).toLowerCase()));
  if (managed.has(repositorySlug(origin).toLowerCase())) return { kind: 'checkout', root };
  return { kind: 'none', reason: `${root} is not a checkout of a configured repository` };
}
