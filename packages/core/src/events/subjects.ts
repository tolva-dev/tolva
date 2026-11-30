import { z } from 'zod';
import type { DecisionSubject } from '../decisions/decisions.ts';

/** What an event is about: a pull request, an issue, a spec, or the repository. */
export type Subject = DecisionSubject;

export const subjectKinds = ['pull', 'issue', 'spec', 'repository'] as const;

export const subject = z.object({
  kind: z.enum(subjectKinds),
  number: z.int().positive().optional(),
});

export const repositorySubject: Subject = { kind: 'repository' };

/** The inverse of `subjectText`: `pull/154` is `{ kind: 'pull', number: 154 }`. */
export function parseSubject(text: string): Subject | undefined {
  const [kind, number, ...rest] = text.split('/');
  const parsed = subject.safeParse({
    kind,
    ...(number !== undefined && { number: /^\d+$/.test(number) ? Number(number) : number }),
  });
  if (rest.length > 0 || !parsed.success) return undefined;
  return subjectOf(parsed.data);
}

function subjectOf({ kind, number }: z.infer<typeof subject>): Subject {
  return number === undefined ? { kind } : { kind, number };
}
