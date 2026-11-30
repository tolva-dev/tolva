import { runTask, stopReason, type Agent, type AgentReport, type TaskOutcome } from '@tolva/agents';
import {
  casesPath,
  checkDraftedCases,
  readFeatures,
  type DraftedCase,
  type Feature,
  type FileSystem,
} from '@tolva/core';
import { stringify } from 'yaml';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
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

/** `goal` and `invariant` features with claims and no cases file, the ones cases are drafted for. */
export async function featuresWithoutCases(fs: FileSystem): Promise<Feature[]> {
  const features = (await readFeatures(fs)).filter(needsCases);
  const present = await Promise.all(features.map(async (f) => fs.read(casesPath(f.path))));
  return features.filter((_, index) => present[index] === undefined);
}

/** One call for every feature; what it returns is checked and kept per feature. */
export async function draftCases(
  agent: Agent,
  cwd: string,
  features: readonly Feature[],
  scope: CasesScope,
): Promise<CasesDraft> {
  const outcome = await runTask(agent, casesTask(features, scope), { cwd });
  if (!outcome.ok) return { files: [], features: [], error: outcome.reason, outcome };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { files: [], features: [], stopped: stoppedReason(report), outcome };
  return { ...casesFiles(features, report.result.cases), outcome };
}

function needsCases(feature: Feature): boolean {
  const checked = feature.status === 'goal' || feature.status === 'invariant';
  return checked && feature.claims.length > 0 && feature.issues.length === 0;
}

function casesFiles(features: readonly Feature[], drafted: readonly DraftedCase[]) {
  const checked = features.map((feature) => ({
    feature,
    path: casesPath(feature.path),
    ...checkDraftedCases(feature, drafted),
  }));
  return {
    files: checked
      .filter(({ cases }) => cases.length > 0)
      .map(({ path, cases }) => ({ path, content: header + stringify(cases) })),
    features: checked.map(({ feature, path, cases, rejected }) => ({
      feature: feature.id,
      path,
      cases: cases.length,
      rejected,
    })),
  };
}

const header = [
  '# Drafted by tolva from the claims in the feature file. Read every command before merging:',
  '# once on the default branch, stage:verify runs them against each pull request head.',
  '',
].join('\n');

function stoppedReason(report: AgentReport): string {
  return `${report.status === 'declined' ? 'declined' : 'was blocked'}: ${stopReason(report)}`;
}
