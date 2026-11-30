/** Inclusive line ranges, such as `[[2, 3], [7, 7]]` for lines 2, 3, and 7. */
export type LineRange = [start: number, end: number];

const shownRanges = 8;

/** Sorted, de-duplicated lines folded into inclusive ranges of consecutive lines. */
export function rangesOf(lines: readonly number[]): LineRange[] {
  return [...new Set(lines)]
    .toSorted((a, b) => a - b)
    .reduce<LineRange[]>((ranges, line) => {
      const last = ranges.at(-1);
      if (last && line === last[1] + 1) return [...ranges.slice(0, -1), [last[0], line]];
      return [...ranges, [line, line]];
    }, []);
}

/** The first ranges as `2-3, 7`, with how many more there are. */
export function describeRanges(ranges: readonly LineRange[]): string {
  const shown = ranges
    .slice(0, shownRanges)
    .map(([start, end]) => (start === end ? `${start}` : `${start}-${end}`));
  const more = ranges.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${more} more` : shown.join(', ');
}
