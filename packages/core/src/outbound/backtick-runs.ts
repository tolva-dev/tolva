/** Where code spans may close, and the longest backtick run, for one block of prose. */
export interface BacktickRuns {
  /** The start of each run that has a run of the same length later on its line, to its end. */
  spans: Map<number, number>;
  longest: number;
}

/**
 * The block's backtick runs paired the way a code span closes: with the next run of the same
 * length. Only a run on the same line counts, which is stricter than Markdown, so a span read here
 * is a span on GitHub too. Linear: one pass to find the runs, one back to pair them.
 */
export function backtickRuns(text: string): BacktickRuns {
  const runs = runsOf(text);
  const next = new Map<string, Run>();
  const spans = new Map<number, number>();
  [...runs].reverse().forEach((run) => {
    const key = `${run.line}:${run.length}`;
    const closer = next.get(key);
    if (closer) spans.set(run.start, closer.start + closer.length);
    next.set(key, run);
  });
  return { spans, longest: runs.reduce((most, run) => Math.max(most, run.length), 0) };
}

interface Run {
  start: number;
  length: number;
  line: number;
}

function runsOf(text: string): Run[] {
  const runs: Run[] = [];
  let line = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') line += 1;
    if (text[index] !== '`') continue;
    const start = index;
    while (text[index + 1] === '`') index += 1;
    runs.push({ start, length: index - start + 1, line });
  }
  return runs;
}
