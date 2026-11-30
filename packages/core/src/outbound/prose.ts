import { backtickRuns } from './backtick-runs.ts';
import { readers } from './prose-readers.ts';
import { plain, type Scan, type Segment } from './prose-scan.ts';

/**
 * One block of prose as it may leave the machine, in one linear pass: HTML comments removed (an
 * opener a removal leaves is escaped), inline code spans kept as they are, and @mentions wrapped.
 * Once a backtick run is left unpaired, or HTML or a link destination holding a backtick could
 * change how GitHub pairs them, no more spans are trusted until the next blank line.
 */
export function proseSegments(text: string): Segment[] {
  const runs = backtickRuns(text);
  const scan: Scan = {
    text,
    index: 0,
    lineStart: 0,
    parts: [],
    next: new Map(),
    ...runs,
    literal: false,
    html: false,
  };
  while (scan.index < text.length) {
    if (!readers.some((read) => read(scan))) plain(scan, text.charAt(scan.index), 1);
  }
  return scan.parts.map((part) =>
    part.whole ? part : { ...part, text: escapedOpeners(part.text) },
  );
}

function escapedOpeners(text: string): string {
  return text.replaceAll('<!--', '&lt;!--');
}
