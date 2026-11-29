import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { githubForge, parseRemote, type Forge, type RepoRef } from '@tolva/forge';
import { loadOwnerConfig } from './config.ts';
import { CliError } from './errors.ts';
import { git } from './git.ts';
import { repoCredential } from './identity.ts';

export async function originForge(
  root: string,
  env: Record<string, string | undefined>,
): Promise<Forge> {
  const repo = await originRepo(root);
  const sources = { cwd: root, home: homedir(), env, readFile: readUtf8 };
  const owner = await loadOwnerConfig(sources);
  const { token, identity } = await repoCredential(repo, { ...sources, owner });
  return githubForge({ repo, token, identity });
}

export async function originRepo(root: string): Promise<RepoRef> {
  const url = (await git(root, ['remote', 'get-url', 'origin'])).trim();
  const repo = parseRemote(url);
  if (!repo) throw new CliError(`origin (${url}) is not a GitHub repository`);
  return repo;
}

export function readUtf8(path: string): Promise<string> {
  return readFile(path, 'utf8');
}
