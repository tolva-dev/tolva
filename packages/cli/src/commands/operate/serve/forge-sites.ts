import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { slugOf, type ForgeSite } from '@tolva/forge';
import { repositorySource } from '@tolva/runtime/forge/repositories.ts';
import { gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { ownerRegistry } from '@tolva/runtime/plugins.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import { cloneRoot } from '../daemon/clone.ts';
import type { Reader } from './ui/read.ts';

type Forges = Registry['forges'];

/** `owner/name`, or a nested group path, that is safe to join under the clone root. */
const slug = /^[\w.-]+(?:\/[\w.-]+)+$/;

/**
 * Each repository's forge site, built from its remote alone (its clone's origin, the working
 * directory's, or the owner config's entry): no forge is asked and no credential is read.
 */
export async function forgeSites(
  ctx: Reader,
  repos: readonly string[],
): Promise<Map<string, ForgeSite>> {
  const forges = (await ownerRegistry(ctx)).forges;
  const named = [...new Set(repos)].filter((repo) => slug.test(repo) && !repo.includes('..'));
  const remotes = await remotesOf(ctx, forges, named);
  return new Map(
    named.flatMap((repo) => {
      const site = siteOf(forges, remotes.get(repo));
      return site ? [[repo, site] as const] : [];
    }),
  );
}

/** The site of the first registered forge that recognizes the remote and links without a call. */
function siteOf(forges: Forges, remote: string | undefined): ForgeSite | undefined {
  if (!remote) return undefined;
  const matched = forges
    .map((provider) => ({ provider, repo: provider.matches(remote) }))
    .find(({ repo }) => repo !== undefined);
  return matched?.repo && matched.provider.site?.(matched.repo);
}

/** Each repository's remote; a clone's origin wins over the working directory and the config. */
async function remotesOf(ctx: Reader, forges: Forges, repos: readonly string[]) {
  const root = cloneRoot(ctx.env, ctx.home);
  const [here, clones] = await Promise.all([
    originUrl(ctx.cwd),
    Promise.all(repos.map(async (repo) => [repo, await cloneOrigin(join(root, repo))] as const)),
  ]);
  return new Map<string, string>([
    ...configured(ctx, forges),
    ...matchedSlug(forges, here),
    ...clones.flatMap(([repo, url]) => (url ? [[repo, url] as const] : [])),
  ]);
}

function configured(ctx: Reader, forges: Forges): (readonly [string, string])[] {
  return (ctx.config.owner?.repositories ?? []).flatMap((entry) => {
    try {
      const { slug: named, url } = repositorySource(entry, forges);
      return [[named, url] as const];
    } catch {
      return [];
    }
  });
}

function matchedSlug(forges: Forges, url: string | undefined): (readonly [string, string])[] {
  const repo = url ? forges.map((provider) => provider.matches(url)).find(Boolean) : undefined;
  return repo && url ? [[slugOf(repo), url]] : [];
}

async function originUrl(root: string): Promise<string | undefined> {
  return (await gitOrUndefined(root, ['remote', 'get-url', 'origin']))?.trim() || undefined;
}

/** A clone's origin; a directory that is not a clone itself is never read up its parents. */
async function cloneOrigin(path: string): Promise<string | undefined> {
  const clone = await stat(join(path, '.git')).then(
    () => true,
    () => false,
  );
  return clone ? originUrl(path) : undefined;
}
