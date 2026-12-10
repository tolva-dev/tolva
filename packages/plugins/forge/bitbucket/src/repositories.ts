import type { CompareFile, ReleaseInput } from '@tolva/forge';
import {
  apiClient,
  downloader,
  repositoryPath,
  type BitbucketOptions,
  type Request,
} from './client.ts';
import { missing } from './pages.ts';

/** Reads of other repositories on Bitbucket, named by their `workspace/name` slug. */
export function repositories(options: BitbucketOptions) {
  const other = (slug: string) => apiClient(options, repositoryPath(slug));
  return {
    resolveRef: async (slug: string, ref: string) =>
      (
        await other(slug)<{ hash?: string }>('GET', `/commit/${encodeURIComponent(ref)}`).catch(
          () => ({ hash: undefined }),
        )
      ).hash,
    latestRelease: async (slug: string) =>
      (
        await other(slug)<{ values: { name: string }[] }>(
          'GET',
          '/refs/tags?sort=-target.date&pagelen=1',
        ).catch(() => ({ values: [] }))
      ).values[0]?.name,
    compare: async (slug: string, base: string, head: string): Promise<CompareFile[]> => {
      const spec = `${encodeURIComponent(head)}..${encodeURIComponent(base)}`;
      const diff = await downloader(options, repositoryPath(slug))(`/diff/${spec}`);
      return filesOf(new TextDecoder().decode(diff));
    },
  };
}

/** Bitbucket has no releases: tags the commit with the notes as its message; an existing tag is kept. */
export async function createTag(
  request: Request,
  release: ReleaseInput,
  repositoryWeb: string,
): Promise<string> {
  const path = `/refs/tags/${encodeURIComponent(release.tag)}`;
  const existing = await request('GET', path).then(
    () => true,
    (error: unknown) => (missing(error) ? false : Promise.reject(error)),
  );
  if (!existing)
    await request('POST', '/refs/tags', {
      name: release.tag,
      target: { hash: release.sha },
      message: `${release.title}\n\n${release.body}`,
    });
  return `${repositoryWeb}/src/${encodeURIComponent(release.tag)}`;
}

/** A unified diff split per file: the path it ends at and its hunks. */
export function filesOf(diff: string): CompareFile[] {
  return diff
    .split(/^diff --git /m)
    .filter((part) => part.trim())
    .map((part) => {
      const target = /^\+\+\+ (?:b\/)?(.+)$/m.exec(part)?.[1];
      const named = /^a\/.+? b\/(.+)$/m.exec(part)?.[1] ?? '';
      const hunks = part.indexOf('\n@@');
      const filename = target && target !== '/dev/null' ? target : named;
      return { filename, patch: hunks < 0 ? '' : part.slice(hunks + 1).trimEnd() };
    });
}
