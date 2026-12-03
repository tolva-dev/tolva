import { readFingerprint, reportOnlyRules, type CheckReport, type Module } from '@tolva/core';
import type { ForgeView, Issue } from '@tolva/forge';
import { planIssues, type IssueStep } from '../../../runtime/issues/issues.ts';
import { pendingPlans, type PendingPlan } from '../../stage/build/plan-pending.ts';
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

/** Planned work that has not been opened yet: Build plans whose items wait for their issues. */
export async function plannedWork(forge: ForgeView): Promise<PlannedWork[]> {
  return (await pendingPlans(forge)).map(pendingWork);
}

/** Pure: one ledger entry per Build plan, listing the items not opened as issues yet. */
export function pendingWork({ idea, items }: PendingPlan): PlannedWork {
  const lines = items.map((item) => `- \`${item.key}\`: ${item.title}`);
  return {
    id: `build/${idea.number}`,
    title: `${idea.title} (#${idea.number})`,
    summary: [
      `The plan of #${idea.number} has items not opened as issues yet; \`stage:build\` opens ` +
        'them as the issue limit allows.',
      '',
      ...lines,
    ].join('\n'),
  };
}

function unmeasured(report: CheckReport, modules: readonly Module[]): Set<string> {
  const unknownRules = modules.flatMap((module) => {
    const status = report.modules.find((each) => each.id === module.id);
    if (status?.status === 'skipped') return module.rules;
    const providers = uncovered(module, status?.skippedProviders ?? []);
    return module.rules.filter((rule) => rule.uses.some((id) => providers.has(id)));
  });
  return new Set(unknownRules.map((rule) => ruleFingerprint(rule.id)));
}

/** Skipped providers whose rules went unmeasured: not those a fallback provider stood in for. */
function uncovered(module: Module, skipped: readonly { id: string }[]): Set<string> {
  const ids = new Set(skipped.map((each) => each.id));
  const covered = (id: string) =>
    module.providers.some((provider) => provider.fallbackFor === id && !ids.has(provider.id));
  return new Set([...ids].filter((id) => !covered(id)));
}
