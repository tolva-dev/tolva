import type { ForgeView } from '@tolva/forge';

/** The latest version a registry publishes a reference as; undefined when it has none. */
export type PublishedVersion = (reference: string) => Promise<string | undefined>;

/**
 * `ref@sha # tag` for each reference, from the known pins or its latest release, else
 * `ref@vX # vX` from the version its package was last published as; unresolvable ones are left
 * out. An action in a subdirectory (`owner/repo/path`) is pinned to its repository's.
 */
export async function pinActions(
  forge: ForgeView,
  actions: string[],
  known: Record<string, string> = {},
  published: PublishedVersion = async () => undefined,
): Promise<Map<string, string>> {
  const releases = new Map<string, Promise<string | undefined>>();
  const pinOf = async (repo: string) =>
    (await latestPin(forge, repo)) ?? versionPin(await published(repo).catch(() => undefined));
  const release = (repo: string) => {
    if (!releases.has(repo)) releases.set(repo, pinOf(repo));
    return releases.get(repo) as Promise<string | undefined>;
  };
  const pins = await Promise.all(
    actions.map(async (action) => {
      if (known[action]) return [action, `${action}@${known[action]}`] as const;
      const pinned = await release(repositoryOf(action));
      return pinned ? ([action, `${action}@${pinned}`] as const) : undefined;
    }),
  );
  return new Map(pins.filter((pin) => pin !== undefined));
}

/** `sha # tag` of the repository's latest release, if it resolves. */
async function latestPin(forge: ForgeView, repo: string): Promise<string | undefined> {
  const tag = await forge.latestRelease(repo).catch(() => undefined);
  const sha = tag && (await forge.resolveRef(repo, tag).catch(() => undefined));
  return sha ? `${sha} # ${tag}` : undefined;
}

function versionPin(version: string | undefined): string | undefined {
  return version ? `v${version} # v${version}` : undefined;
}

function repositoryOf(action: string): string {
  return action.split('/').slice(0, 2).join('/');
}
