import type { DiffFile, Judged, Override, ReviewOutcome } from '@tolva/core';
import type { Links } from '../../../../runtime/report/links.ts';
import type { TypedPull } from '../../../../runtime/report/work-type.ts';

export type ReviewVerdict = 'pass' | 'fail' | 'skipped' | 'waiting' | 'needs-decision';

export interface ReviewReportInput extends Links {
  number: number;
  verdict: ReviewVerdict;
  /** tolva's own review, posted as the review body and its line comments. */
  outcome: ReviewOutcome;
  external: readonly ReviewOutcome[];
  /** Every reviewer's findings as the verdict judged them, for effects and fingerprints. */
  judged: readonly Judged[];
  files: readonly DiffFile[];
  overrides?: readonly Override[];
  /** The work type the review ran with; none when nothing typed the pull request. */
  typed?: TypedPull | undefined;
}
