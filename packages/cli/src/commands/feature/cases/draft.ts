import { runTask, stopReason, type Agent, type AgentReport, type TaskOutcome } from '@tolva/agents';
import { casesPath, checkDraftedCases, checkProposedClaims, type DraftedCase } from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { casesContent, type UncoveredFeature } from './coverage.ts';
import { proposedOf, withProposals, type ProposedFeature, type Proposing } from './proposing.ts';
import { casesTask, type CasesScope } from './task.ts';

export interface FeatureCases {
  feature: string;
  path: string;
  cases: number;
  rejected: string[];
}

export interface CasesDraft {
  files: FileChange[];
  features: FeatureCases[];
  /** The features claims are proposed for, with `--pr` and the repository's opt-in. */
  proposed: ProposedFeature[];
  /** Each proposed claim left out, with why. */
  dropped: string[];
  error?: string;
  stopped?: string;
  outcome: TaskOutcome<'draft-claim-cases'>;
}

/**
 * One call for every feature's uncovered claims, and with `proposing` for claims no feature states;
 * what it returns is checked and kept per feature.
 */
export async function draftCases(
  agent: Agent,
  cwd: string,
  features: readonly UncoveredFeature[],
  scope: CasesScope,
  proposing?: Proposing,
): Promise<CasesDraft> {
  const task = casesTask(
    features.map(({ feature }) => feature),
    { ...scope, ...(proposing && { known: proposing.known }) },
  );
  const outcome = await runTask(agent, task, { cwd });
  const none = { files: [], features: [], proposed: [], dropped: [], outcome };
  if (!outcome.ok) return { ...none, error: outcome.reason };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { ...none, stopped: stoppedReason(report) };
  const drafted = { ...none, ...casesFiles(features, report.result.cases) };
  return proposing ? withProposed(drafted, report.result.proposed, proposing) : drafted;
}

async function withProposed(
  drafted: CasesDraft,
  claims: Parameters<typeof checkProposedClaims>[1],
  proposing: Proposing,
): Promise<CasesDraft> {
  const { proposals, rejected } = checkProposedClaims(proposing.known, claims, proposing.covered);
  const files = await withProposals(drafted.files, proposals, proposing);
  return { ...drafted, files, proposed: proposedOf(proposals, proposing.known), dropped: rejected };
}

function casesFiles(features: readonly UncoveredFeature[], drafted: readonly DraftedCase[]) {
  const checked = features.map(({ feature, existing }) => ({
    feature,
    existing,
    path: casesPath(feature.path),
    ...checkDraftedCases(feature, drafted),
  }));
  return {
    files: checked
      .filter(({ cases }) => cases.length > 0)
      .map(({ path, existing, cases }): FileChange => ({
        path,
        content: casesContent(existing, cases),
      })),
    features: checked.map(({ feature, path, cases, rejected }) => ({
      feature: feature.id,
      path,
      cases: cases.length,
      rejected,
    })),
  };
}

function stoppedReason(report: AgentReport): string {
  return `${report.status === 'declined' ? 'declined' : 'was blocked'}: ${stopReason(report)}`;
}
