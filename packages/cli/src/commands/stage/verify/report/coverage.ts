import type { PatchCoverageOutcome } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { at, blobUrl, rangeLabel, ranges, type Links } from '../../../../runtime/report/links.ts';
import { more, table } from '../../../../runtime/report/markdown.ts';

const maxFiles = 30;
const maxRanges = 15;

/** Patch coverage, and per file the added lines no test ran, linked as ranges at the head. */
export function coverageSection(input: ReportInput): Section {
  const coverage = input.outcome.patchCoverage;
  if (!coverage)
    return {
      status: 'none',
      title: 'Patch coverage',
      result: 'no coverage artifact',
      body: ['The head has no coverage artifact, so the added lines were not measured.'],
    };
  return {
    status: coverage.status === 'fail' ? 'fail' : coverage.uncovered.length > 0 ? 'info' : 'pass',
    title: 'Patch coverage',
    result: coverageResult(coverage),
    body: coverage.uncovered.length > 0 ? uncoveredTable(input, coverage) : [coveredLine(coverage)],
  };
}

function uncoveredTable(links: Links, { uncovered }: PatchCoverageOutcome): string[] {
  const rows = uncovered
    .slice(0, maxFiles)
    .map((file) => [
      at(links, file.path),
      `${file.lines.length}`,
      rangeLinks(links, file.path, file.lines),
    ]);
  return [
    ...table(['File', 'Uncovered', 'Lines'], rows),
    ...more(uncovered.length - maxFiles, 'files'),
  ];
}

function rangeLinks(links: Links, path: string, lines: readonly number[]): string {
  const all = ranges(lines);
  const shown = all
    .slice(0, maxRanges)
    .map((range) => `[${rangeLabel(range)}](${blobUrl(links, path, range)})`);
  return [...shown, ...(all.length > maxRanges ? [`… ${all.length - maxRanges} more`] : [])].join(
    ', ',
  );
}

function coveredLine({ total }: PatchCoverageOutcome): string {
  return total === 0
    ? 'No executable lines added.'
    : `All ${total} added executable lines are covered.`;
}

function coverageResult({ percent, total, threshold }: PatchCoverageOutcome): string {
  if (percent === null) return 'no executable lines added';
  const limit = threshold === null ? '' : ` (threshold ${threshold}%)`;
  return `${percent}% of ${total} added lines${limit}`;
}
