import { improveMarker } from './marker.ts';
import type { Candidate } from './select.ts';

const made = {
  deterministic: [
    'Made by `tolva stage:improve` with deterministic fixes, then checked with `tolva check`: these',
    'signals are gone and no test file changed.',
  ],
  agent: [
    'Made by `tolva stage:improve` with an agent following the rule’s brief, then checked with',
    '`tolva check`: these signals are gone and no test was weakened. Review the change as you would',
    'a contributor’s.',
  ],
};

export function improveTitle(candidate: Candidate): string {
  return `fix(${candidate.module}): ${candidate.summary.charAt(0).toLowerCase()}${candidate.summary.slice(1)}`;
}

export function improveBody(candidate: Candidate, after: number, notes = ''): string {
  const signals = candidate.signals.map((signal) => {
    const where = signal.location
      ? `${signal.location.path}:${signal.location.startLine ?? 1}`
      : signal.target.id;
    return `- \`${where}\` ${signal.message} (\`${signal.fingerprint}\`)`;
  });
  const fingerprints = candidate.signals.map((signal) => signal.fingerprint);
  return [
    improveMarker({ rule: candidate.rule, fingerprints }),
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
    ...made[candidate.fixer],
    'Closing this pull request without merging keeps tolva from proposing the same improvement',
    'during the cool-down.',
    ...(notes ? ['', notes] : []),
  ].join('\n');
}
