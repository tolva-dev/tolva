/** A backtick fence longer than any backtick run in `lines`, so their text cannot close it. */
export function fenceFor(lines: readonly string[]): string {
  const longest = Math.max(
    0,
    ...lines.flatMap((line) => line.match(/`+/g) ?? []).map((run) => run.length),
  );
  return '`'.repeat(Math.max(3, longest + 1));
}
