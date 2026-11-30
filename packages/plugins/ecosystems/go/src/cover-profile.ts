import { reportArtifacts, type FileCoverage, type ReportFormat } from '@tolva/plugin';

/** `go test -coverprofile` output, read as line coverage of the coverage artifact. */
export const goCoverProfile: ReportFormat<FileCoverage> = {
  id: 'go-coverprofile',
  artifact: reportArtifacts.coverage,
  sniff: (_path, text) => text.startsWith('mode: '),
  parse: parseCoverProfile,
};

/**
 * Per-line coverage from a Go cover profile: every line of a block takes the block's count, the
 * highest when blocks overlap. Paths stay import paths; readers match them to repository files.
 */
export function parseCoverProfile(text: string): FileCoverage[] {
  const byFile = new Map<string, Map<number, number>>();
  text
    .split('\n')
    .slice(1)
    .map(blockOf)
    .forEach((block) => {
      if (!block) return;
      const lines = byFile.get(block.file) ?? new Map<number, number>();
      linesOf(block).forEach((line) =>
        lines.set(line, Math.max(lines.get(line) ?? 0, block.count)),
      );
      byFile.set(block.file, lines);
    });
  return [...byFile.entries()].map(([path, lines]) => toCoverage(path, lines));
}

interface Block {
  file: string;
  start: number;
  end: number;
  count: number;
}

/** `name.go:startLine.startCol,endLine.endCol statements count` */
function blockOf(line: string): Block | undefined {
  const parts = line.trim().split(' ');
  const location = parts.slice(0, -2).join(' ');
  const colon = location.lastIndexOf(':');
  const [start, end] = location
    .slice(colon + 1)
    .split(',')
    .map((position) => Number(position.split('.')[0]));
  const count = Number(parts.at(-1));
  if (colon <= 0 || !Number.isInteger(start) || !Number.isInteger(end) || Number.isNaN(count))
    return undefined;
  return { file: location.slice(0, colon), start: start ?? 0, end: end ?? 0, count };
}

function linesOf({ start, end }: Block): number[] {
  return Array.from({ length: Math.max(end - start + 1, 0) }, (_, index) => start + index);
}

function toCoverage(path: string, lines: Map<number, number>): FileCoverage {
  const entries = [...lines.entries()].toSorted(([a], [b]) => a - b);
  const covered = entries.filter(([, hits]) => hits > 0).map(([line]) => line);
  const uncovered = entries.filter(([, hits]) => hits === 0).map(([line]) => line);
  return { path, found: entries.length, hit: covered.length, uncovered, covered };
}
