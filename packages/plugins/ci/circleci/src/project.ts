import type { CiArtifactContext } from '@tolva/core';

/** CircleCI's VCS prefix of a project slug, by the forge host of the origin. */
const vcsOfHost: Record<string, string> = { 'github.com': 'gh', 'bitbucket.org': 'bb' };

const remotePattern = /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^/:]+)[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/;

/** The project slug: `ci.circleci.project` when set, else `gh/owner/name` from the origin. */
export function projectOf({ settings, remote }: CiArtifactContext): string | undefined {
  const configured = settingOf(settings, 'project');
  return configured ?? (remote ? slugOfRemote(remote) : undefined);
}

/** The API token: `ci.circleci.token`, else `CIRCLE_TOKEN`; public projects need none. */
export function tokenOf({ settings, env }: CiArtifactContext): string | undefined {
  return settingOf(settings, 'token') ?? (env.CIRCLE_TOKEN || undefined);
}

export function slugOfRemote(remote: string): string | undefined {
  const [, host = '', owner, name] = remotePattern.exec(remote.trim()) ?? [];
  const vcs = vcsOfHost[host];
  return vcs && owner && name ? `${vcs}/${owner}/${name}` : undefined;
}

function settingOf(settings: unknown, key: string): string | undefined {
  const value = (settings as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'string' && value !== '' ? value : undefined;
}
