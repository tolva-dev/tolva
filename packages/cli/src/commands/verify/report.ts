import type { DiffReport, VerifyOutcome } from '@tolva/core';
import { newSignals } from '@tolva/core';

export interface ReportInput {
  outcome: VerifyOutcome;
  quality: DiffReport;
  head: string;
  base: string;
  origin: string;
}

const icons = { pass: '✅', fail: '❌', pending: '⏳' } as const;

export function verifyReport({ outcome, quality, head, base, origin }: ReportInput): string {
  return [
    `## tolva verify: ${icons[outcome.verdict]} ${outcome.verdict}`,
    '',
    `Head \`${head.slice(0, 7)}\` · base \`${base.slice(0, 7)}\` · origin \`${origin}\``,
    '',
    '| Check | Result |',
    '| --- | --- |',
    `| CI | ${ciSummary(outcome)} |`,
    `| Indicators | ${indicatorSummary(outcome)} |`,
    `| Transition | ${outcome.transition.findings.length === 0 ? 'pass' : `${outcome.transition.findings.length} finding(s)`} |`,
    `| Review | ${reviewSummary(outcome)} |`,
    '',
    ...lookHere(outcome, quality),
  ].join('\n');
}

function ciSummary({ ci }: VerifyOutcome): string {
  if (ci.failing.length > 0) return `${ci.failing.length} failing`;
  return ci.pending.length > 0 ? `${ci.pending.length} pending` : 'pass';
}

function reviewSummary({ review }: VerifyOutcome): string {
  if (!review) return 'not run';
  if (review.status === 'error') return `not available (${review.error})`;
  const agents =
    review.reviewer === review.refuter
      ? review.reviewer
      : `${review.reviewer}, refuted by ${review.refuter}`;
  return `${review.findings.length} confirmed, ${review.refuted} refuted (${agents})`;
}

function indicatorSummary({ indicators }: VerifyOutcome): string {
  if (indicators.status === 'pass') return 'pass';
  return `${indicators.newSignals} new signal(s), ${indicators.breaches.length} breach(es)`;
}

function lookHere(outcome: VerifyOutcome, quality: DiffReport): string[] {
  const items = [
    ...outcome.ci.failing.map(
      (check) => `- CI \`${check.name}\` failed${check.url ? ` ([log](${check.url}))` : ''}`,
    ),
    ...outcome.indicators.breaches.map(
      (b) => `- \`${b.id}\` went from ${b.from ?? 'unmeasured'} to ${b.to}`,
    ),
    ...newSignals(quality).map((signal) => {
      const where = signal.location
        ? `${signal.location.path}:${signal.location.startLine ?? 1}`
        : signal.target.id;
      return `- \`${where}\` ${signal.message} (\`${signal.rule}\`)`;
    }),
    ...outcome.transition.findings.map(
      (f) => `- ${f.path ? `\`${f.path}\` ` : ''}${f.message} (\`${f.check}\`)`,
    ),
    ...(outcome.review?.findings ?? []).map(
      (f) =>
        `- \`${f.path}${f.line ? `:${f.line}` : ''}\` **${f.title}** (${f.severity}): ${f.reasoning}`,
    ),
  ];
  return items.length === 0 ? ['Nothing needs a person.'] : ['### Look here first', '', ...items];
}
