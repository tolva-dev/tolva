import { CliError } from '../cli/errors.ts';
import type { Registry } from '../registry.ts';

/** A configured repository: the slug tolva keys it by and where the daemon clones it from. */
export interface RepositorySource {
  slug: string;
  url: string;
}

const remotePatterns = [
  /^[\w.-]+@[^:/]+:(?!\/)(.+?)(?:\.git)?\/?$/,
  /^(?:ssh|https?):\/\/[^/]+\/(.+?)(?:\.git)?\/?$/,
];

/**
 * The slug an entry of the owner's `repositories` names: an `owner/name` as it is, or the path of a
 * remote URL (groups included), so the daemon, storage, and status key a repository alike.
 */
export function repositorySlug(entry: string): string {
  const trimmed = entry.trim();
  const path = remotePatterns.map((pattern) => pattern.exec(trimmed)?.[1]).find(Boolean);
  return path ?? trimmed;
}

/**
 * Where the daemon clones an entry from: a remote URL from the forge that recognizes it, cloned as
 * written, or an `owner/name` from the first registered forge that clones by slug.
 */
export function repositorySource(entry: string, forges: Registry['forges']): RepositorySource {
  const slug = repositorySlug(entry);
  if (slug === entry.trim()) return { slug, url: cloneUrlOf(slug, forges) };
  const url = entry.trim();
  if (hasPassword(url)) throw new CliError(`${slug}: keep credentials out of repository URLs`);
  if (!forges.some((forge) => forge.matches(url)))
    throw new CliError(`${url} matches no registered forge`);
  return { slug, url };
}

/** Where to clone an `owner/name` repository from: the first registered forge that clones. */
function cloneUrlOf(slug: string, forges: Registry['forges']): string {
  const provider = forges.find((forge) => forge.cloneUrl);
  if (!provider?.cloneUrl) throw new CliError(`no registered forge can clone ${slug}`);
  return provider.cloneUrl(slug);
}

function hasPassword(url: string): boolean {
  return /^[a-z+]+:\/\/[^/@]*:[^/@]*@/i.test(url);
}
