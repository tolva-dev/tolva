import type { Answers, DiffReport, ExternalCheck, Override, VerifyOutcome } from '@tolva/core';
import type { RepoRef } from '@tolva/forge';
import type { ChangeSummary } from '../change-summary.ts';

export interface ReportInput {
  outcome: VerifyOutcome;
  quality: DiffReport;
  /** Where links point: blobs and commits of this repository at the head. */
  repo: RepoRef;
  head: string;
  base: string;
  origin: string;
  checks: readonly ExternalCheck[];
  change: ChangeSummary;
  /** The base branch the policy was read from, and its commit when known. */
  policy: { ref: string; sha?: string };
  number?: number;
  overrides?: readonly Override[];
  /** `/tolva` commands that did not count, with why. */
  ignoredAnswers?: Answers['ignored'];
}

export type SectionStatus = 'pass' | 'fail' | 'pending' | 'info' | 'none';

/** One check, rendered collapsed with its result in the summary line. */
export interface Section {
  status: SectionStatus;
  title: string;
  result: string;
  body: string[];
}
