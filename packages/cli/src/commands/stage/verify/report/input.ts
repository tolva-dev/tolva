import type {
  Answers,
  DiffReport,
  ExternalCheck,
  Override,
  RecipeResult,
  VerifyOutcome,
} from '@tolva/core';
import type { ForgeSite } from '@tolva/forge';
import type { TypedPull } from '../../../../runtime/report/work-type.ts';
import type { Baseline } from '../base-bundle.ts';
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
  /** The work type the pull request was classified as; none when nothing typed it. */
  typed?: TypedPull | undefined;
  /** The recipe tolva opened the pull request with, from the run log. */
  recipe?: RecipeEvidence | undefined;
  /** Where the base's artifact indicators came from. */
  baseline?: Baseline | undefined;
}

/** A recorded `recipe/result`, and the commit it is for: the one tolva opened, or a later head. */
export interface RecipeEvidence {
  result: RecipeResult;
  commit: string;
  /** Why the gates were not run again on a head past `commit`. */
  notRerun?: string;
}

export type { Section, SectionStatus } from '../../../../runtime/report/markdown.ts';
