import type { Request } from './client.ts';
import { literal, paged, query } from './pages.ts';

interface Permission {
  permission: 'read' | 'write' | 'admin';
  user?: { nickname?: string } | null;
}

/**
 * Whether the person may write to the repository: from the workspace's repository permissions,
 * which need workspace admin, else from the token's own permission when the person is its user.
 * False when neither can tell.
 */
export async function canWrite(api: Request, slug: string, login: string): Promise<boolean> {
  const [workspace, name] = slug.split('/');
  const path = `/workspaces/${workspace}/permissions/repositories/${name}?pagelen=100`;
  const listed = await paged<Permission>(api, path, 500).catch(() => undefined);
  if (listed) return listed.some((each) => each.user?.nickname === login && writes(each));
  return ownPermission(api, slug, login).catch(() => false);
}

/** The commit's date: the earliest time it could have been pushed as the head. */
export async function commitDate(request: Request, sha: string): Promise<string | undefined> {
  const commit = await request<{ date?: string }>('GET', `/commit/${sha}`).catch(() => ({
    date: undefined,
  }));
  return commit.date && new Date(commit.date).toISOString();
}

async function ownPermission(api: Request, slug: string, login: string): Promise<boolean> {
  const user = await api<{ nickname?: string }>('GET', '/user');
  if (user.nickname !== login) return false;
  const path = `/user/permissions/repositories?${query(`repository.full_name=${literal(slug)}`)}`;
  return (await paged<Permission>(api, path, 1)).some(writes);
}

function writes(permission: Permission): boolean {
  return permission.permission !== 'read';
}
