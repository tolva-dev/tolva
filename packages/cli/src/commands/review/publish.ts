import type { DiffFile, ModelFinding, ReviewOutcome } from '@tolva/core';
import type { ReviewComment } from '@tolva/forge';

export interface ReviewPost {
  body: string;
  comments: ReviewComment[];
}

export function reviewPost(outcome: ReviewOutcome, files: DiffFile[], verdict: string): ReviewPost {
  const added = new Map(files.map((file) => [file.path, new Set(file.addedLines)]));
  const inline = (f: ModelFinding) =>
    f.line !== undefined && (added.get(f.path)?.has(f.line) ?? false);
  const comments = outcome.findings
    .filter(inline)
    .map((f) => ({ path: f.path, line: f.line ?? 1, body: findingText(f) }));
  const elsewhere = outcome.findings.filter((f) => !inline(f));
  return { body: reviewBody(outcome, elsewhere, verdict), comments };
}

function reviewBody(outcome: ReviewOutcome, elsewhere: ModelFinding[], verdict: string): string {
  const agents =
    outcome.reviewer === outcome.refuter
      ? outcome.reviewer
      : `${outcome.reviewer}, refuted by ${outcome.refuter}`;
  return [
    `## tolva review: ${verdict === 'needs-decision' ? 'needs a decision' : verdict}`,
    '',
    ...(outcome.summary ? [outcome.summary, ''] : []),
    ...(outcome.risk
      ? [
          `Risk: **${outcome.risk.level}**`,
          ...outcome.risk.riskiest.map((r) => `- \`${r.path}\`: ${r.why}`),
          '',
        ]
      : []),
    ...(elsewhere.length > 0
      ? ['### Findings', '', ...elsewhere.map((f) => `- \`${where(f)}\` ${findingText(f)}`), '']
      : []),
    `${outcome.findings.length} confirmed, ${outcome.refuted} refuted, ${outcome.unverified ?? 0} unverified · ${agents}${usage(outcome)}`,
  ].join('\n');
}

function findingText(finding: ModelFinding): string {
  const reproduction = finding.reproduction ? `\n\nReproduction: ${finding.reproduction}` : '';
  return `**${finding.title}** (${finding.severity})\n\n${finding.reasoning}${reproduction}`;
}

function where(finding: ModelFinding): string {
  return finding.line ? `${finding.path}:${finding.line}` : finding.path;
}

function usage({ usage }: ReviewOutcome): string {
  if (!usage) return '';
  const cost = usage.costUsd > 0 ? `, $${usage.costUsd.toFixed(2)}` : '';
  return ` · ${usage.calls} call(s), ${Math.round((usage.inputTokens + usage.outputTokens) / 1000)}k tokens${cost}`;
}
