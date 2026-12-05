import type { ThreadKind } from '@tolva/forge';
import type { Request } from './client.ts';
import { missing } from './pages.ts';

/** Bitbucket numbers issues and pull requests separately; the API path segment of each. */
export type Kind = 'pullrequests' | 'issues';

/**
 * Which of the two a number shared by the contract means: the kind the caller names, else the kind
 * this forge last read or wrote under it, else the pull request when one has it, else the issue.
 */
export interface Subjects {
  /** Notes what kind of subject the value's number names, and hands the value back. */
  seen<T extends { number: number } | undefined>(value: T, kind: Kind): T;
  kindOf(number: number, named?: ThreadKind): Promise<Kind>;
  /** The subject's API path, such as `/pullrequests/3`. */
  pathOf(number: number, named?: ThreadKind): Promise<string>;
}

const named: Record<ThreadKind, Kind> = { pull: 'pullrequests', issue: 'issues' };

export function subjects(request: Request): Subjects {
  const kinds = new Map<number, Promise<Kind>>();
  const kindOf = (number: number, kind?: ThreadKind) => {
    const known = kind ? Promise.resolve(named[kind]) : kinds.get(number);
    const found = known ?? probe(request, number);
    kinds.set(number, found);
    return found;
  };
  return {
    seen: (value, kind) => {
      if (value) kinds.set(value.number, Promise.resolve(kind));
      return value;
    },
    kindOf,
    pathOf: async (number, kind) => `/${await kindOf(number, kind)}/${number}`,
  };
}

/** The pull request when Bitbucket has one with the number; any other failure is passed on. */
async function probe(request: Request, number: number): Promise<Kind> {
  try {
    await request('GET', `/pullrequests/${number}`);
    return 'pullrequests';
  } catch (error) {
    if (missing(error)) return 'issues';
    throw error;
  }
}
