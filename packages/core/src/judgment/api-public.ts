import type { ApiFile } from '@tolva/plugin';
import { z } from 'zod';

/** `api:` on the base branch: where the public API starts, in place of what the ecosystems find. */
export const apiPolicySchema = z.strictObject({
  entries: z
    .array(z.string())
    .optional()
    .describe(
      "Entry files of the public API (a directory ends in `/`); replace the ecosystems' (package exports, `lib.rs`, `__init__.py`, non-internal Go and Java packages).",
    ),
});

export type ApiPolicy = z.infer<typeof apiPolicySchema>;

/**
 * The files whose exports are public: the entries, the files under an entry directory, and every
 * file they re-export, transitively.
 */
export function publicPaths(files: readonly ApiFile[], entries: readonly string[]): Set<string> {
  const reexports = new Map(files.map((file) => [file.path, file.reexports ?? []]));
  const directories = entries.filter((entry) => entry.endsWith('/'));
  const seeds = [
    ...entries.filter((entry) => !entry.endsWith('/')),
    ...files.map((file) => file.path).filter((path) => directories.some((d) => path.startsWith(d))),
  ];
  return closure(seeds, (path) => reexports.get(path) ?? []);
}

function closure(seeds: readonly string[], next: (path: string) => readonly string[]): Set<string> {
  const reached = new Set<string>();
  const visit = (path: string): void => {
    if (reached.has(path)) return;
    reached.add(path);
    next(path).forEach(visit);
  };
  seeds.forEach(visit);
  return reached;
}
