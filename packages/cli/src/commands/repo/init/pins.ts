import type { ForgeView } from '@tolva/forge';

/**
 * `ref@sha # tag` for each reference, from the known pins or its latest release; unresolvable ones
 * are left out. An action in a subdirectory (`owner/repo/path`) is pinned to its repository's.
 */
export async function pinActions(
  forge: ForgeView,
  actions: string[],
  known: Record<string, string> = {},
): Promise<Map<string, string>> {
  const releases = new Map<string, Promise<string | undefined>>();
  const release = (repo: string) => {
    if (!releases.has(repo)) releases.set(repo, latestPin(forge, repo));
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

function repositoryOf(action: string): string {
  return action.split('/').slice(0, 2).join('/');
}
