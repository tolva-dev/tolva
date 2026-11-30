import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import type { Forge, RepoRef } from '@tolva/forge';
import { loadOwnerConfig } from '../config/config.ts';
import { CliError } from '../cli/errors.ts';
import { git } from '../git/git.ts';
import { personCredential, repoCredential, type ForgeEntry } from './identity.ts';
import { builtins } from '../builtins/index.ts';
import { ownerRegistry } from '../plugins.ts';
import type { Registry } from '../registry.ts';

export interface Origin {
  provider: ForgeEntry;
  repo: RepoRef;
}

export async function originForge(
  root: string,
  env: Record<string, string | undefined>,
): Promise<Forge> {
  const { provider, repo, sources } = await originSources(root, env);
  return provider.open(repo, await repoCredential(provider, repo, sources));
}

/** The origin forge acting as the person running tolva, never as an app. */
export async function personForge(
  root: string,
  env: Record<string, string | undefined>,
): Promise<Forge> {
  const { provider, repo, sources } = await originSources(root, env);
  return provider.open(repo, await personCredential(provider, repo, sources));
}

export function readUtf8(path: string): Promise<string> {
  return readFile(path, 'utf8');
}

/** The origin and what its credential is read from; the owner's forge plugins count as well. */
async function originSources(root: string, env: Record<string, string | undefined>) {
  const sources = { cwd: root, home: homedir(), env, readFile: readUtf8 };
  const owner = await loadOwnerConfig(sources);
  const config = { owner, repo: undefined, issues: [] };
  const origin = await originOf(root, (await ownerRegistry({ cwd: root, config })).forges);
  return { ...origin, sources: { ...sources, owner } };
}

/** The first registered forge that recognizes origin, with the repository it names. */
export async function originOf(
  root: string,
  forges: Registry['forges'] = builtins.forges,
): Promise<Origin> {
  const url = (await git(root, ['remote', 'get-url', 'origin'])).trim();
  const matched = forges
    .map((provider) => ({ provider, repo: provider.matches(url) }))
    .find((match): match is Origin => !!match.repo);
  if (!matched) throw new CliError(`origin (${url}) matches no registered forge`);
  return matched;
}

/** Where to clone an `owner/name` repository from: the first registered forge that clones. */
export function cloneUrlOf(slug: string, forges: Registry['forges'] = builtins.forges): string {
  const provider = forges.find((forge) => forge.cloneUrl);
  if (!provider?.cloneUrl) throw new CliError(`no registered forge can clone ${slug}`);
  return provider.cloneUrl(slug);
}
