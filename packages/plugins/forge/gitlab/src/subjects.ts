import type { ThreadKind } from '@tolva/forge';
import type { Request } from './client.ts';

/** GitLab numbers issues and merge requests separately; the API path segment of each. */
export type Kind = 'merge_requests' | 'issues';

/**
 * Which of the two a number shared by the contract means: the kind the caller names, else the kind
 * this forge last read or wrote under it, else the merge request when one has it, else the issue.
 */
export interface Subjects {
  remember(number: number, kind: Kind): void;
  kindOf(number: number, named?: ThreadKind): Promise<Kind>;
  /** The subject's API path, such as `/merge_requests/3`. */
  pathOf(number: number, named?: ThreadKind): Promise<string>;
}

const kinds: Record<ThreadKind, Kind> = { pull: 'merge_requests', issue: 'issues' };

export function subjects(request: Request): Subjects {
  const known = new Map<number, Kind>();
  const remember = (number: number, kind: Kind) => void known.set(number, kind);
  const kindOf = async (number: number, named?: ThreadKind) => {
    const kind = (named && kinds[named]) ?? known.get(number) ?? (await probe(request, number));
    remember(number, kind);
    return kind;
  };
  const pathOf = async (number: number, named?: ThreadKind) =>
    `/${await kindOf(number, named)}/${number}`;
  return { remember, kindOf, pathOf };
}

async function probe(request: Request, number: number): Promise<Kind> {
  return request('GET', `/merge_requests/${number}`).then(
    () => 'merge_requests' as const,
    (error: unknown) => {
      if (String(error).includes(' 404 ')) return 'issues' as const;
      throw error;
    },
  );
}
