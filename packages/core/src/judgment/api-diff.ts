import type { ApiFile, ApiSignature } from '@tolva/plugin';
import { reexportChanges } from './api-reexports.ts';
import { signatureChanges } from './api-signatures.ts';

/**
 * One change to the exported API between base and head: `removed`, `visibility` (no longer
 * exported), and `signature` break callers; `added` does not. A rename is a removal and an addition.
 */
export interface ApiChange {
  kind: 'removed' | 'visibility' | 'signature' | 'added';
  path: string;
  name: string;
  /** At the head, or at the base for a removal. */
  line: number;
  /** What changed, for people. */
  detail: string;
  /** Part of the public API: at the base for a breaking change, at the head for an addition. */
  public: boolean;
}

/** Which files' exports are public at the base and at the head; everything when not given. */
export interface ApiScope {
  base: ReadonlySet<string>;
  head: ReadonlySet<string>;
}

export function isBreaking(change: ApiChange): boolean {
  return change.kind !== 'added';
}

/**
 * The exported API of `head` against `base`, each change public where `scope` says its file is (at
 * the base for a breaking change, at the head for an addition). An export that left its file for
 * another file of the same language under the same name and kind moved: only its signature
 * changes count. A named re-export a file dropped is a removal. Files `unmeasured` at either tree
 * are not compared.
 */
export function diffApi(
  base: readonly ApiFile[],
  head: readonly ApiFile[],
  scope?: ApiScope,
  unmeasured: ReadonlySet<string> = new Set(),
): ApiChange[] {
  const measured = (files: readonly ApiFile[]) => files.filter((f) => !unmeasured.has(f.path));
  const [before, after] = [measured(base), measured(head)];
  return [
    ...exportChanges(before, after, scope),
    ...reexportChanges(before, after, scope?.base),
  ].sort(byPlace);
}

function exportChanges(
  base: readonly ApiFile[],
  head: readonly ApiFile[],
  scope: ApiScope | undefined,
): ApiChange[] {
  const [before, after] = [base.flatMap(entries), head.flatMap(entries)];
  const [baseAt, headAt] = [byKey(before), byKey(after)];
  const exported = before.filter((entry) => entry.signature.exported);
  const fresh = after.filter(
    (entry) => entry.signature.exported && !baseAt.get(entry.key)?.signature.exported,
  );
  const moves = movesOf(
    exported.filter((entry) => !headAt.has(entry.key)),
    fresh,
  );
  const targets = new Set([...moves.values()].map((entry) => entry.key));
  return [
    ...exported.flatMap((entry) =>
      changesOf(entry, headAt.get(entry.key) ?? moves.get(entry.key)).map((change) => ({
        ...change,
        public: isPublic(scope?.base, entry),
      })),
    ),
    ...fresh
      .filter((entry) => !targets.has(entry.key))
      .map((entry) => ({ ...addedChange(entry), public: isPublic(scope?.head, entry) })),
  ];
}

function isPublic(paths: ReadonlySet<string> | undefined, entry: Entry): boolean {
  return paths ? paths.has(entry.path) : true;
}

/** A signature where it is declared; `key` tells apart same-named ones in a file by their order. */
interface Entry {
  key: string;
  path: string;
  language: string;
  signature: ApiSignature;
}

function entries(file: ApiFile): Entry[] {
  return file.signatures.map((signature, index, all) => {
    const order = all.slice(0, index).filter((each) => each.name === signature.name).length;
    const key = `${file.path}#${signature.name}#${order}`;
    return { key, path: file.path, language: file.language, signature };
  });
}

function byKey(list: readonly Entry[]): Map<string, Entry> {
  return new Map(list.map((entry) => [entry.key, entry]));
}

/** Each export gone from its file, paired with a new export of its name in another file. */
function movesOf(gone: readonly Entry[], fresh: readonly Entry[]): Map<string, Entry> {
  const free = [...fresh];
  return new Map(
    gone.flatMap((entry) => {
      const index = free.findIndex((each) => sameExport(entry, each));
      return index < 0 ? [] : [[entry.key, ...free.splice(index, 1)] as [string, Entry]];
    }),
  );
}

function sameExport(a: Entry, b: Entry): boolean {
  const same = (key: 'name' | 'kind') => a.signature[key] === b.signature[key];
  return a.path !== b.path && a.language === b.language && same('name') && same('kind');
}

function changesOf(base: Entry, head: Entry | undefined): ApiChange[] {
  if (!head) return [change('removed', base, 'removed')];
  if (!head.signature.exported) return [change('visibility', head, unexported(base, head))];
  const details = signatureChanges(base.signature, head.signature);
  const moved = head.path === base.path ? '' : ` (moved from \`${base.path}\`)`;
  return details.length === 0 ? [] : [change('signature', head, `${details.join('; ')}${moved}`)];
}

function unexported(base: Entry, head: Entry): string {
  const [from, to] = [base.signature.visibility, head.signature.visibility];
  return from && to ? `no longer exported: \`${from}\` → \`${to}\`` : 'no longer exported';
}

function addedChange(entry: Entry): ApiChange {
  return change('added', entry, 'added');
}

function change(kind: ApiChange['kind'], entry: Entry, detail: string): ApiChange {
  const { name, line } = entry.signature;
  return { kind, path: entry.path, name, line, detail, public: true };
}

function byPlace(a: ApiChange, b: ApiChange): number {
  return a.path.localeCompare(b.path) || a.line - b.line || a.name.localeCompare(b.name);
}
