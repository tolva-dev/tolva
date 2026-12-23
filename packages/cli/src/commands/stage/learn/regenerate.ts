import { isDeepStrictEqual } from 'node:util';
import { parseDocument } from 'yaml';
import type { IgnoreEntry } from './compile.ts';
import { ignoresOf, withIgnores } from './config-edit.ts';

/** One conflicted file as the merge base, the pull request's head, and the new base have it. */
export interface ConfigSides {
  base: string | undefined;
  ours: string;
  theirs: string;
}

/**
 * Learn's change made again on the new base: the `improve.ignore` entries the head added, appended
 * to the new base's config. Undefined when the head changed anything else, which a person merges.
 */
export function regeneratedConfig({ base, ours, theirs }: ConfigSides): string | undefined {
  const [before, after, current] = [base ?? '', ours, theirs].map(parsed);
  if (before === invalid || after === invalid || current === invalid) return undefined;
  if (!isDeepStrictEqual(withoutIgnores(before), withoutIgnores(after))) return undefined;
  const kept = ignoresOf(before);
  const head = ignoresOf(after);
  if (!kept.every((entry) => includes(head, entry))) return undefined;
  const there = ignoresOf(current);
  const added = head.filter((entry) => !includes(kept, entry) && !includes(there, entry));
  return added.length === 0 ? theirs : withIgnores(theirs, added as IgnoreEntry[]);
}

const invalid = Symbol('invalid');

function parsed(text: string): unknown {
  const document = parseDocument(text);
  return document.errors.length > 0 ? invalid : (document.toJS() as unknown);
}

/** The config without `improve.ignore`, and without `improve` once nothing else is in it. */
function withoutIgnores(config: unknown): unknown {
  if (typeof config !== 'object' || config === null) return config ?? {};
  const { improve, ...rest } = config as { improve?: unknown };
  if (typeof improve !== 'object' || improve === null) return config;
  const settings = Object.entries(improve).filter(([key]) => key !== 'ignore');
  return settings.length === 0 ? rest : { ...rest, improve: Object.fromEntries(settings) };
}

function includes(entries: readonly unknown[], entry: unknown): boolean {
  return entries.some((each) => isDeepStrictEqual(each, entry));
}
