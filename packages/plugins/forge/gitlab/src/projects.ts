import type { CompareFile, ReleaseInput } from '@tolva/forge';
import { client, repoOf, type GitLabOptions, type Request } from './client.ts';

/** Reads of other projects on the instance, named by their `group/name` slug. */
export function projects(options: GitLabOptions) {
  const other = (slug: string) => client({ ...options, repo: repoOf(slug) });
  return {
    resolveRef: async (slug: string, ref: string) =>
      (
        await other(slug)<{ id?: string }>(
          'GET',
          `/repository/commits/${encodeURIComponent(ref)}`,
        ).catch(() => ({ id: undefined }))
      ).id,
    latestRelease: async (slug: string) =>
      (
        await other(slug)<{ tag_name?: string }>('GET', '/releases/permalink/latest').catch(() => ({
          tag_name: undefined,
        }))
      ).tag_name,
    compare: async (slug: string, base: string, head: string): Promise<CompareFile[]> => {
      const query = `from=${encodeURIComponent(base)}&to=${encodeURIComponent(head)}`;
      const { diffs = [] } = await other(slug)<{ diffs?: { new_path: string; diff: string }[] }>(
        'GET',
        `/repository/compare?${query}`,
      );
      return diffs.map((diff) => ({ filename: diff.new_path, patch: diff.diff }));
    },
  };
}

interface ReleaseResponse {
  _links?: { self?: string };
}

/** Creates the tag and its release in one call; a tag that already has a release is kept. */
export async function createRelease(
  request: Request,
  release: ReleaseInput,
  fallbackUrl: string,
): Promise<string> {
  const path = `/releases/${encodeURIComponent(release.tag)}`;
  const existing = await request<ReleaseResponse>('GET', path).catch((error: unknown) => {
    if (!String(error).includes(' 404 ')) throw error;
    return undefined;
  });
  const saved =
    existing ??
    (await request<ReleaseResponse>('POST', '/releases', {
      tag_name: release.tag,
      ref: release.sha,
      name: release.title,
      description: release.body,
    }));
  return saved._links?.self ?? fallbackUrl;
}
