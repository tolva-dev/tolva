import type { CloneGroup, ComparedFile } from './engine.ts';

/** A clone group of two files at the given lines, with defaults for what is not given. */
export function group(
  first: [string, number, number],
  second: [string, number, number],
  spec: Partial<CloneGroup> = {},
): CloneGroup {
  const location = ([path, start, end]: [string, number, number]) => ({ path, start, end });
  return {
    language: 'typescript',
    tokens: 80,
    lines: first[2] - first[1] + 1,
    fragment: `${first[0]}:${first[1]}`,
    locations: [location(first), location(second)],
    ...spec,
  };
}

/** A compared file of `lines` lines. */
export function compared(path: string, lines: number): ComparedFile {
  return { path, language: 'typescript', lines, tokens: lines * 8, duplicated: 0 };
}

/** A tolva-metrics duplicates report of these groups and files. */
export function engineReport(groups: CloneGroup[], files: ComparedFile[] = []): string {
  return JSON.stringify({ schema: 1, minTokens: 25, minLines: 3, groups, files, totals: {} });
}
