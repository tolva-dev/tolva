import type { ForgeSite } from '@tolva/forge';

/** Room for the marker the forge prepends and for characters the forge counts wider. */
const reserve = 1_024;

/** What a comment has to fit: the forge's limit, and its name for the note when sections drop. */
export type CommentLimit = Pick<ForgeSite, 'name' | 'limits'>;

interface Kept {
  blocks: string[][];
  left: number;
  dropped: number;
}

/**
 * The required lines, then as many optional blocks as fit in order, then the footer. Blocks that do
 * not fit are left out with a line saying so, so the comment is always accepted.
 */
export function fitted(
  required: readonly string[],
  optional: readonly string[][],
  footer: readonly string[],
  { name, limits }: CommentLimit,
): string {
  const size = limits.commentChars - reserve;
  const kept = optional.reduce<Kept>(keep, {
    blocks: [],
    left: size - sizeOf(required) - sizeOf(footer),
    dropped: 0,
  });
  const note =
    kept.dropped > 0
      ? [`_${kept.dropped} section(s) left out to stay within ${name}'s comment limit._`, '']
      : [];
  return [...required, ...kept.blocks.flat(), ...note, ...footer].join('\n').slice(0, size);
}

function keep(kept: Kept, block: string[]): Kept {
  const size = sizeOf(block);
  return size <= kept.left
    ? { ...kept, blocks: [...kept.blocks, block], left: kept.left - size }
    : { ...kept, dropped: kept.dropped + 1 };
}

function sizeOf(lines: readonly string[]): number {
  return lines.reduce((sum, line) => sum + line.length + 1, 0);
}
