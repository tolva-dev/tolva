import { matchesGlob } from 'node:path';
import type { DiffFile, IsTestFile } from '@tolva/core';

export interface ChangedFile {
  path: string;
  added: number;
  removed: number;
  generated: boolean;
  /** Counts toward the diff budget: product code, not tests, documentation, or generated files. */
  counted: boolean;
  test: boolean;
  deleted: boolean;
  /** The first configured area whose patterns match, or `other`; absent without `areas:`. */
  area?: string;
}

/** What the report shows about the diff itself; the diff stays on the forge. */
export interface ChangeSummary {
  files: ChangedFile[];
  /** Changed lines allowed for the origin; `null` when the origin has no budget. */
  budget: number | null;
}

type Areas = Readonly<Record<string, readonly string[]>>;

export interface PathKinds {
  generated: (path: string) => boolean;
  outside: (path: string) => boolean;
  test: IsTestFile;
}

export function summarizeChange(
  files: readonly DiffFile[],
  kinds: PathKinds,
  budget: number | null,
  areas?: Areas,
): ChangeSummary {
  return { files: files.map((file) => changedFile(file, kinds, areas)), budget };
}

function changedFile(file: DiffFile, kinds: PathKinds, areas?: Areas): ChangedFile {
  const area = areas && areaOf(file.path, areas);
  return {
    path: file.path,
    added: file.added.length,
    removed: file.removed.length,
    generated: kinds.generated(file.path),
    counted: !kinds.outside(file.path),
    test: kinds.test(file.path),
    deleted: file.deleted === true,
    ...(area && { area }),
  };
}

function areaOf(path: string, areas: Areas): string {
  const match = Object.entries(areas).find(([, patterns]) =>
    patterns.some((pattern) => matchesGlob(path, pattern)),
  );
  return match?.[0] ?? 'other';
}
