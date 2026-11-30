import { readFingerprint, reportOnlyRules, type CheckReport, type Module } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { planIssues, type IssueStep } from '../../../runtime/issues/issues.ts';
import { planDraft, ruleDraft, ruleFingerprint, type PlannedWork } from './body.ts';

export interface LedgerInputs {
  /** Open issues carrying the ledger label. */
  open: readonly Issue[];
  report: CheckReport;
  modules: readonly Module[];
  planned: readonly PlannedWork[];
}

/**
 * Decides the ledger writes without I/O: one issue per report-only rule and per planned piece of
 * work, at most one new issue per run, and closing the rest. Issues of rules whose module was
 * skipped, or that read a provider which was skipped, are left alone, since a skipped module or
 * provider says nothing about its signals.
 */
export function planLedger({ open, report, modules, planned }: LedgerInputs): IssueStep[] {
  const drafts = [...reportOnlyRules(report).map(ruleDraft), ...planned.map(planDraft)];
  const unknown = unmeasured(report, modules);
  const closable = open.filter((issue) => !unknown.has(readFingerprint(issue.body) ?? ''));
  return planIssues(closable, drafts, { maxNew: 1, closeMissing: true }, ledgerSource);
}

const ledgerSource = { command: 'repo:ledger', action: 'ledger' };

/** Planned work that has not been opened yet. No source exists yet, so the list is empty. */
export function plannedWork(): PlannedWork[] {
  return [];
}

function unmeasured(report: CheckReport, modules: readonly Module[]): Set<string> {
  const unknownRules = modules.flatMap((module) => {
    const status = report.modules.find((each) => each.id === module.id);
    if (status?.status === 'skipped') return module.rules;
    const providers = new Set(status?.skippedProviders?.map((each) => each.id));
    return module.rules.filter((rule) => rule.uses.some((id) => providers.has(id)));
  });
  return new Set(unknownRules.map((rule) => ruleFingerprint(rule.id)));
}
