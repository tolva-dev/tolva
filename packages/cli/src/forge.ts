import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import type { Forge, RepoRef } from '@tolva/forge';
import { loadOwnerConfig } from './config.ts';
import { CliError } from './errors.ts';
import { git } from './git.ts';
import { repoCredential } from './identity.ts';
import { builtins } from './runtime/builtins/index.ts';
import type { Registry } from './runtime/registry.ts';

export async function originForge(
  root: string,
  env: Record<string, string | undefined>,
): Promise<Forge> {
  const { provider, repo } = await originProvider(root);
  const sources = { cwd: root, home: homedir(), env, readFile: readUtf8 };
  const owner = await loadOwnerConfig(sources);
  return provider.open(repo, await repoCredential(repo, { ...sources, owner }));
}

export async function originRepo(root: string): Promise<RepoRef> {
  return (await originProvider(root)).repo;
}

export function readUtf8(path: string): Promise<string> {
  return readFile(path, 'utf8');
}

/** The first registered forge that recognizes origin, with the repository it names. */
async function originProvider(root: string, forges: Registry['forges'] = builtins.forges) {
  const url = (await git(root, ['remote', 'get-url', 'origin'])).trim();
  const matched = forges
    .map((provider) => ({ provider, repo: provider.matches(url) }))
    .find((match): match is { provider: (typeof forges)[number]; repo: RepoRef } => !!match.repo);
  if (!matched) throw new CliError(`origin (${url}) matches no registered forge`);
  return matched;
}
