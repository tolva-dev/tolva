import type { Request } from './client.ts';

/** GitLab numbers issues and merge requests separately; the API path segment of each. */
export type Kind = 'merge_requests' | 'issues';

/**
 * Which of the two a number shared by the contract means: the kind this forge last read or wrote
 * under it, else the merge request when one has the number, else the issue.
 */
export interface Subjects {
  remember(number: number, kind: Kind): void;
  kindOf(number: number): Promise<Kind>;
  /** The subject's API path, such as `/merge_requests/3`. */
  pathOf(number: number): Promise<string>;
}

export function subjects(request: Request): Subjects {
  const known = new Map<number, Kind>();
  const remember = (number: number, kind: Kind) => void known.set(number, kind);
  const kindOf = async (number: number) => {
    const kind = known.get(number) ?? (await probe(request, number));
    remember(number, kind);
    return kind;
  };
  return { remember, kindOf, pathOf: async (number) => `/${await kindOf(number)}/${number}` };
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
