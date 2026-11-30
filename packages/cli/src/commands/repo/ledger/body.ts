import type { RuleLedger, Signal } from '@tolva/core';
import type { IssueDraft } from '../../../runtime/issues/issues.ts';

export const ledgerLabel = 'tolva:report';

/** Work tolva has planned but not opened yet: a Build plan's items waiting for their issues. */
export interface PlannedWork {
  id: string;
  title: string;
  summary: string;
}

/** One ledger issue per report-only rule, fingerprinted by the rule id. */
export function ruleDraft(entry: RuleLedger): IssueDraft {
  return {
    fingerprint: ruleFingerprint(entry.rule),
    title: `Report: ${entry.rule}`,
    body: [ruleIntro(entry), '', ...signalLines(entry.signals), '', footer].join('\n'),
    labels: [ledgerLabel],
  };
}

/** One ledger issue per planned piece of work, fingerprinted by the plan id. */
export function planDraft(work: PlannedWork): IssueDraft {
  return {
    fingerprint: `ledger/plan/${work.id}`,
    title: `Planned: ${work.title}`,
    body: [work.summary, '', planFooter].join('\n'),
    labels: [ledgerLabel],
  };
}

export function ruleFingerprint(rule: string): string {
  return `ledger/rule/${rule}`;
}

const shownSignals = 100;

const footer =
  'tolva keeps this issue in step with `quality:check` on the default branch and closes it once ' +
  'the signals are gone. It is a view: closing or deleting it loses nothing.';

const planFooter =
  'tolva closes this issue once every planned item is open as its own issue. It is a view: ' +
  'closing or deleting it loses nothing.';

function ruleIntro({ rule, module, signals }: RuleLedger): string {
  const count = signals.length === 1 ? '1 signal' : `${signals.length} signals`;
  return `\`${rule}\` (module \`${module}\`) has ${count} that tolva cannot fix. They need a person.`;
}

function signalLines(signals: readonly Signal[]): string[] {
  const lines = signals.map((signal) => `- ${where(signal)}: ${signal.message}`).sort();
  const hidden = lines.length - shownSignals;
  return hidden > 0 ? [...lines.slice(0, shownSignals), `- and ${hidden} more`] : lines;
}

function where({ location, target }: Signal): string {
  if (!location) return `\`${target.kind}:${target.id}\``;
  const line = location.startLine === undefined ? '' : `:${location.startLine}`;
  return `\`${location.path}${line}\``;
}
