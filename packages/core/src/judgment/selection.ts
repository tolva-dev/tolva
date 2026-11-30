import type { DiffFile } from './transition.ts';

export interface ReviewDecision {
  run: boolean;
  reason?: string;
}

export interface SelectionInput {
  files: DiffFile[];
}

const documentation = /(^|\/)docs?\/|\.(md|mdx|txt|rst)$|(^|\/)(LICENSE|CHANGELOG|README)[^/]*$/i;

/** Whether a head the gate passed needs a review; failed checks never get here, the gate stops them. */
export function selectReview({ files }: SelectionInput): ReviewDecision {
  if (files.length === 0) return { run: false, reason: 'no changes' };
  if (files.every((file) => documentation.test(file.path)))
    return { run: false, reason: 'documentation only' };
  return { run: true };
}
