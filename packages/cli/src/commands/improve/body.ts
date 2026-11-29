import type { Candidate } from './select.ts';

export function improveTitle(candidate: Candidate): string {
  return `fix(${candidate.module}): ${candidate.summary.charAt(0).toLowerCase()}${candidate.summary.slice(1)}`;
}

export function improveBody(candidate: Candidate, after: number): string {
  const signals = candidate.signals.map((signal) => {
    const where = signal.location
      ? `${signal.location.path}:${signal.location.startLine ?? 1}`
      : signal.target.id;
    return `- \`${where}\` ${signal.message} (\`${signal.fingerprint}\`)`;
  });
  return [
    `Improves \`${candidate.rule}\`: ${candidate.summary}.`,
    '',
    `| Indicator | Before | After | Status before |`,
    '| --- | --- | --- | --- |',
    `| \`${candidate.rule}\` | ${candidate.value} | ${after} | ${candidate.status} |`,
    '',
    '### Signals fixed',
    '',
    ...signals,
    '',
    'Made by `tolva stage:improve` with deterministic fixes, then checked with `tolva check`: these',
    'signals are gone and no test file changed. Closing this pull request without merging keeps tolva',
    'from proposing the same improvement during the cool-down.',
  ].join('\n');
}
