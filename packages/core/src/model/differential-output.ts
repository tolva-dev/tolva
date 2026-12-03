import { createHash } from 'node:crypto';
import { normalized, type Normalizer } from './differential-checks.ts';
import { lineDiff } from './line-diff.ts';

/** What one side printed or wrote: its text when it is valid UTF-8, its bytes otherwise. */
export type RunOutput = string | Uint8Array;

const strict = new TextDecoder('utf-8', { fatal: true });

/** `bytes` as text when they decode as UTF-8, else the bytes themselves. */
export function decodedOutput(bytes: Uint8Array): RunOutput {
  try {
    return strict.decode(bytes);
  } catch {
    return bytes;
  }
}

/**
 * How `head` differs from `base`: a line diff after the normalizers when both are text, else their
 * bytes compared by hash, size, and first differing offset. Empty when they are the same.
 */
export function outputDiff(
  base: RunOutput,
  head: RunOutput,
  normalize: readonly Normalizer[],
): string[] {
  if (typeof base === 'string' && typeof head === 'string')
    return lineDiff(normalized(base, normalize), normalized(head, normalize));
  return byteDiff(bytesOf(base), bytesOf(head));
}

/** Whether either side is compared as bytes. */
export function isBinary(...outputs: readonly RunOutput[]): boolean {
  return outputs.some((output) => typeof output !== 'string');
}

/** One line describing bytes: their size and the start of their SHA-256. */
export function describeBytes(bytes: Uint8Array): string {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  return `${bytes.length} bytes, sha256 ${hash}`;
}

function bytesOf(output: RunOutput): Uint8Array {
  return typeof output === 'string' ? new TextEncoder().encode(output) : output;
}

function byteDiff(base: Uint8Array, head: Uint8Array): string[] {
  const at = firstDifference(base, head);
  if (at === undefined) return [];
  return [`@@ byte ${at} @@`, `- ${describeBytes(base)}`, `+ ${describeBytes(head)}`];
}

function firstDifference(base: Uint8Array, head: Uint8Array): number | undefined {
  const shorter = Math.min(base.length, head.length);
  const at = base.findIndex((byte, index) => index < shorter && byte !== head[index]);
  if (at >= 0) return at;
  return base.length === head.length ? undefined : shorter;
}
