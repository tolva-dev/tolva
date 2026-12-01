import { runTask, stopReason, type Agent, type AgentReport, type TaskOutcome } from '@tolva/agents';
import { casesPath, checkDraftedCases, type DraftedCase } from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { casesContent, type UncoveredFeature } from './coverage.ts';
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
  error?: string;
  stopped?: string;
  outcome: TaskOutcome<'draft-claim-cases'>;
}

/** One call for every feature's uncovered claims; what it returns is checked and kept per feature. */
export async function draftCases(
  agent: Agent,
  cwd: string,
  features: readonly UncoveredFeature[],
  scope: CasesScope,
): Promise<CasesDraft> {
  const task = casesTask(
    features.map(({ feature }) => feature),
    scope,
  );
  const outcome = await runTask(agent, task, { cwd });
  if (!outcome.ok) return { files: [], features: [], error: outcome.reason, outcome };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { files: [], features: [], stopped: stoppedReason(report), outcome };
  return { ...casesFiles(features, report.result.cases), outcome };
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
