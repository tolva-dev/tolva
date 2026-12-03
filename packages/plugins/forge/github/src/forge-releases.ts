import type { ReleaseInput } from '@tolva/forge';
import type { Request } from './client.ts';

interface ReleaseResponse {
  html_url: string;
}

/** Creates the tag and its release in one call; a tag that already has a release is kept. */
export async function createRelease(request: Request, release: ReleaseInput): Promise<string> {
  const existing = await releaseOf(request, release.tag);
  if (existing) return existing.html_url;
  const created = await request<ReleaseResponse>('POST', '/releases', {
    tag_name: release.tag,
    target_commitish: release.sha,
    name: release.title,
    body: release.body,
  });
  return created.html_url;
}

async function releaseOf(request: Request, tag: string): Promise<ReleaseResponse | undefined> {
  return request<ReleaseResponse>('GET', `/releases/tags/${encodeURIComponent(tag)}`).catch(
    (error: unknown) => {
      if (!String(error).includes(' 404 ')) throw error;
      return undefined;
    },
  );
}
