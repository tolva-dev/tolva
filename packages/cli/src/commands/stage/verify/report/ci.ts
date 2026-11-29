import type { CheckConclusion, ExternalCheck, VerifyOutcome } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { more, plural, table } from '../../../../runtime/report/markdown.ts';

const maxChecks = 50;
const order: Record<CheckConclusion, number> = {
  failure: 0,
  pending: 1,
  success: 2,
  neutral: 3,
  skipped: 4,
};
const icons: Record<CheckConclusion, string> = {
  failure: '❌',
  pending: '⏳',
  success: '✅',
  neutral: '➖',
  skipped: '⏭️',
};

export function ciSection({ outcome, checks }: ReportInput): Section {
  if (outcome.ci.status === 'skipped')
    return {
      status: 'none',
      title: 'CI',
      result: 'judged by the CI checks themselves',
      body: [
        'In CI, tolva is one of the checks; the others gate the merge with their own statuses.',
      ],
    };
  const sorted = [...checks].sort((a, b) => order[a.conclusion] - order[b.conclusion]);
  const rows = sorted.slice(0, maxChecks).map(checkRow);
  return {
    status: outcome.ci.status,
    title: 'CI',
    result: ciResult(outcome, checks.length),
    body:
      rows.length === 0
        ? ['No checks reported on the head.']
        : [
            ...table(['', 'Check', 'Conclusion'], rows),
            ...more(checks.length - maxChecks, 'checks'),
          ],
  };
}

function checkRow(check: ExternalCheck): string[] {
  const name = check.url ? `[${check.name}](${check.url})` : check.name;
  return [icons[check.conclusion], name, check.conclusion];
}

function ciResult({ ci }: VerifyOutcome, total: number): string {
  if (ci.failing.length > 0) return `${ci.failing.length} of ${plural(total, 'check')} failing`;
  if (ci.pending.length > 0) return `${ci.pending.length} of ${plural(total, 'check')} pending`;
  return total === 0 ? 'no checks' : `pass (${plural(total, 'check')})`;
}
