import type { ModelFinding } from '@tolva/core';

const maxDiff = 150_000;

export interface PullContext {
  title: string;
  body: string;
  diff: string;
  /** The repository and head the refuter's task names; empty when unknown. */
  repository?: string;
  head?: string;
}

export function reviewPrompt({ title, body, diff }: PullContext): string {
  return [
    'You are reviewing a pull request as an independent reviewer. You did not write it.',
    'The current directory is the repository at the pull request head; read any file you need.',
    '',
    `Title: ${title}`,
    `Description:\n${body || '(none)'}`,
    '',
    'Diff against the merge base:',
    '```diff',
    truncate(diff),
    '```',
    '',
    'First summarize what the change does in two or three sentences, and assess its risk: low, medium,',
    'or high, with the riskiest places a person should look at first and why.',
    '',
    'Then report only defects you can justify from the code: bugs, security problems, broken edge',
    'cases, changes that do something the description does not say, and tests that do not assert the',
    'behavior that changed. No style preferences, no suggestions.',
    'Severity: high for wrong behavior or a security risk users will hit; medium for a likely bug in a',
    'less common path; low for a minor defect.',
    'For each finding give the file path, the line in the new version, the severity, a one-line title,',
    'the reasoning that shows it is wrong, and a reproduction when you can describe one.',
    'When the fix is a concrete replacement of that one line, also give `suggestion`: the exact new',
    'text for that line (it may span several lines), without a code fence.',
    'Reply with only a JSON object:',
    '{"summary":"...","risk":{"level":"low","riskiest":[{"path":"src/a.ts","why":"..."}]},',
    ' "findings":[{"path":"src/a.ts","line":1,"severity":"medium","title":"...","reasoning":"...","reproduction":"..."}]}',
    'Use an empty findings list when you find nothing.',
  ].join('\n');
}

export function refutePrompt(finding: ModelFinding, { diff }: PullContext): string {
  const where = `${finding.path}${finding.line ? `:${finding.line}` : ''}`;
  return [
    'Another reviewer reported this finding on a pull request. Try to prove it wrong by reading the',
    'code in the current directory, which is the repository at the pull request head.',
    '',
    `Finding (${finding.severity}) at ${where}: ${finding.title}`,
    `Reasoning: ${finding.reasoning}`,
    ...(finding.reproduction ? [`Reproduction: ${finding.reproduction}`] : []),
    '',
    'Diff against the merge base:',
    '```diff',
    truncate(diff),
    '```',
    '',
    'Answer "refuted" when the code does not behave as claimed, when the finding rests on assumptions',
    'the code does not support, or when it is a style preference. Otherwise answer "confirmed".',
    'Put the verdict and the reason for it in `result`; use status "blocked" only when you cannot',
    'read the code needed to decide.',
  ].join('\n');
}

function truncate(diff: string): string {
  return diff.length <= maxDiff ? diff : `${diff.slice(0, maxDiff)}\n... (diff truncated)`;
}
