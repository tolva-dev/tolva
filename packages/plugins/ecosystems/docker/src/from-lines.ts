import type { ChangedLines, DependencyUpdate } from '@tolva/plugin';
import { parseImage, versionOf } from './image.ts';

interface StageImage {
  name: string;
  version: string;
}

/**
 * Base image bumps in a Dockerfile: `FROM` lines whose image keeps its name and stage but changes
 * its tag or digest. With hunks, a `FROM` that substitutes an `ARG` changed in the same hunks counts
 * too (best effort: only arguments the diff shows are known).
 */
export function baseImageUpdates(file: ChangedLines): DependencyUpdate[] {
  const views = viewsOf(file);
  const before = stageImages(views.before);
  return [...stageImages(views.after)].flatMap(([key, { name, version }]) => {
    const from = before.get(key)?.version;
    return from && from !== version
      ? [{ ecosystem: 'docker', name, from, to: version, path: file.path }]
      : [];
  });
}

function viewsOf({ hunks, removed, added }: ChangedLines) {
  if (!hunks?.length) return { before: removed, after: added };
  const lines = hunks.flat().filter((line) => !line.startsWith('\\'));
  const side = (skipped: string) =>
    lines.filter((line) => line[0] !== skipped).map((line) => line.slice(1));
  return { before: side('+'), after: side('-') };
}

const argLine = /^ARG\s+([A-Za-z_]\w*)=(?:"([^"]*)"|'([^']*)'|(\S*))/i;
const fromLine = /^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i;

/** The images of the `FROM` lines, by name and stage alias, with the `ARG` values seen before. */
function stageImages(lines: string[]): Map<string, StageImage> {
  const args = new Map<string, string>();
  return new Map(
    lines.flatMap((raw) => {
      const line = raw.trim();
      const arg = argLine.exec(line);
      if (arg?.[1]) args.set(arg[1], arg[2] ?? arg[3] ?? arg[4] ?? '');
      const from = fromLine.exec(line);
      const image = from?.[1] ? substituted(from[1], args) : '$';
      if (image.includes('$') || image === 'scratch') return [];
      const ref = parseImage(image);
      return [[`${ref.name} ${from?.[2] ?? ''}`, { name: ref.name, version: versionOf(ref) }]];
    }),
  );
}

const variable = /\$\{(\w+)(?::?-([^}]*))?\}|\$(\w+)/g;

function substituted(text: string, args: ReadonlyMap<string, string>): string {
  return text.replace(variable, (match, braced?: string, fallback?: string, bare?: string) => {
    const value = args.get(braced ?? bare ?? '');
    return value || fallback || (value ?? match);
  });
}
