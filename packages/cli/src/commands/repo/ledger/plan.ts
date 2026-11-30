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
 * skipped are left alone, since a skipped module says nothing about its signals.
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
  const skipped = new Set(
    report.modules.filter((status) => status.status === 'skipped').map((status) => status.id),
  );
  return new Set(
    modules
      .filter((module) => skipped.has(module.id))
      .flatMap((module) => module.rules.map((rule) => ruleFingerprint(rule.id))),
  );
}
