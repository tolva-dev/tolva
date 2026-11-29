import type { Origin } from '../flow/change.ts';
import type { DiffFile } from './transition.ts';

export interface ReviewDecision {
  run: boolean;
  reason?: string;
}

export interface SelectionInput {
  origin: Origin;
  files: DiffFile[];
  failedBefore: string[];
}

const documentation = /(^|\/)docs?\/|\.(md|mdx|txt|rst)$|(^|\/)(LICENSE|CHANGELOG|README)[^/]*$/i;

export function selectReview({ files, failedBefore }: SelectionInput): ReviewDecision {
  if (failedBefore.length > 0)
    return { run: false, reason: `${failedBefore.join(' and ')} already failed` };
  if (files.length === 0) return { run: false, reason: 'no changes' };
  if (files.every((file) => documentation.test(file.path)))
    return { run: false, reason: 'documentation only' };
  return { run: true };
}
