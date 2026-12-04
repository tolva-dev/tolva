import type { Request } from './client.ts';

/** Developers and above may push to the project's branches. */
const developer = 30;

/** Whether the person may push to the project, directly or through a group; false when unknown. */
export async function canWrite(
  request: Request,
  instance: Request,
  login: string,
): Promise<boolean> {
  const users = await instance<{ id: number }[]>(
    'GET',
    `/users?username=${encodeURIComponent(login)}`,
  ).catch(() => []);
  const user = users[0];
  if (!user) return false;
  const member = await request<{ access_level?: number }>('GET', `/members/all/${user.id}`).catch(
    () => ({ access_level: undefined }),
  );
  return (member.access_level ?? 0) >= developer;
}

/** The commit's committer date: the earliest time it could have been pushed as the head. */
export async function commitDate(request: Request, sha: string): Promise<string | undefined> {
  const commit = await request<{ committed_date?: string }>(
    'GET',
    `/repository/commits/${sha}`,
  ).catch(() => ({ committed_date: undefined }));
  return commit.committed_date;
}
