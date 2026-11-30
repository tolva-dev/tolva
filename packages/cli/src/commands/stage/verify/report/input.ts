import type { Answers, DiffReport, ExternalCheck, Override, VerifyOutcome } from '@tolva/core';
import type { ForgeSite } from '@tolva/forge';
import type { ChangeSummary } from '../change-summary.ts';

export interface ReportInput {
  outcome: VerifyOutcome;
  quality: DiffReport;
  /** The forge links point into (blobs and commits at the head) and whose comment limit applies. */
  forge: ForgeSite;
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

export type { Section, SectionStatus } from '../../../../runtime/report/markdown.ts';
