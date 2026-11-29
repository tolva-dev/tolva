import { relativeTo, type DiffFile, type FileCoverage } from '@tolva/core';

export interface PatchCoverage {
  covered: number;
  total: number;
  percent: number | null;
  uncovered: { path: string; lines: number[] }[];
}

export function patchCoverage(
  files: DiffFile[],
  records: readonly FileCoverage[],
  repositoryFiles: ReadonlySet<string>,
): PatchCoverage {
  const coverage = coverageByPath(records, repositoryFiles);
  const perFile = files.flatMap((file) => {
    const measured = coverage.get(file.path);
    if (!measured) return [];
    const executable = new Set([...measured.covered, ...measured.uncovered]);
    const added = file.addedLines.filter((line) => executable.has(line));
    const missed = added.filter((line) => !measured.covered.includes(line));
    return [{ path: file.path, total: added.length, missed }];
  });
  const total = perFile.reduce((sum, file) => sum + file.total, 0);
  const uncovered = perFile
    .filter((file) => file.missed.length > 0)
    .map((f) => ({ path: f.path, lines: f.missed }));
  const covered = total - uncovered.reduce((sum, file) => sum + file.lines.length, 0);
  return {
    covered,
    total,
    percent: total === 0 ? null : Math.round((covered / total) * 1000) / 10,
    uncovered,
  };
}

function coverageByPath(records: readonly FileCoverage[], repositoryFiles: ReadonlySet<string>) {
  return new Map(
    records.flatMap((record): [string, FileCoverage][] => {
      const path = relativeTo(record.path, repositoryFiles);
      return path ? [[path, record]] : [];
    }),
  );
}
