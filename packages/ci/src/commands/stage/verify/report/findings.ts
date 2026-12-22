import type { FindingEffect, Judged } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { blobUrl, type Links } from '@tolva/runtime/report/links.ts';
import { capped, plural, severityBadges } from '@tolva/runtime/report/markdown.ts';

const maxAttention = 25;
const maxInformation = 50;
const titles = {
  reject: 'Closes the pull request',
  block: 'Blocks the merge',
  decide: 'Needs a decision',
} as const;

/** What rejects, what blocks, and what needs a decision, never collapsed, each with the command that accepts it. */
export function attention(input: ReportInput): string[] {
  return (['reject', 'block', 'decide'] as const).flatMap((effect) => {
    const findings = ofEffect(input, effect);
    if (findings.length === 0) return [];
    const lines = capped(findings, maxAttention, (each) => line(input, each, true), 'findings');
    return [`### ${titles[effect]}`, '', ...lines, ''];
  });
}

/** Informational findings, except new signals the signals section already lists by rule. */
export function information(input: ReportInput): Section | undefined {
  const findings = ofEffect(input, 'inform').filter(
    (finding) => finding.kind !== 'signals/new' || finding.because !== undefined,
  );
  if (findings.length === 0) return undefined;
  return {
    status: 'info',
    title: 'For information',
    result: plural(findings.length, 'finding'),
    body: capped(findings, maxInformation, (each) => line(input, each, false), 'findings'),
  };
}

function line(links: Links, finding: Judged, answerable: boolean): string {
  return [
    `- ${severityBadges[finding.severity]} · ${finding.message}`,
    finding.because ? ` (${finding.because})` : '',
    evidence(links, finding),
    answerable ? ` · \`/tolva accept ${finding.fingerprint}\`` : '',
  ].join('');
}

function evidence(links: Links, { evidence, message }: Judged): string {
  if (evidence?.url) return message.includes(evidence.url) ? '' : ` · [evidence](${evidence.url})`;
  if (!evidence?.path) return '';
  const range = evidence.line === undefined ? undefined : ([evidence.line, evidence.line] as const);
  return ` · [view](${blobUrl(links, evidence.path, range)})`;
}

function ofEffect({ outcome }: ReportInput, effect: FindingEffect): Judged[] {
  return outcome.findings.filter((finding) => finding.effect === effect);
}
