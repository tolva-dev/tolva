import type { ApiFile, ApiReexport } from '@tolva/plugin';
import type { ApiChange } from './api-diff.ts';

const glob = '*';

/**
 * A `removed` change per named re-export (`export { x } from`, `pub use a::X`, an `__init__.py`'s
 * imports) a file dropped: not re-exported again and not declared as an exported function at the
 * head. A file that re-exports a glob at the head may still carry the name, so it drops nothing.
 * Public where `publicAt` (the base's public files) has the file; everywhere when not given.
 */
export function reexportChanges(
  base: readonly ApiFile[],
  head: readonly ApiFile[],
  publicAt?: ReadonlySet<string>,
): ApiChange[] {
  const after = new Map(head.map((file) => [file.path, file]));
  return base.flatMap((file) =>
    named(file)
      .filter((each) => !carries(after.get(file.path), each.name))
      .map(({ name, line }) => ({
        ...{ kind: 'removed' as const, path: file.path, name, line },
        detail: 're-export removed',
        public: publicAt?.has(file.path) ?? true,
      })),
  );
}

function named(file: ApiFile): ApiReexport[] {
  return (file.reexported ?? []).filter((each) => each.name !== glob);
}

function carries(file: ApiFile | undefined, name: string): boolean {
  if (!file) return false;
  const again = (file.reexported ?? []).some((each) => each.name === name || each.name === glob);
  return again || file.signatures.some((each) => each.exported && each.name === name);
}
