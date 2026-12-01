import { buildTask, type AgentTask } from '@tolva/agents';
import type { Candidate } from './select.ts';

type Signal = Candidate['signals'][number];

/** The `fix-signals` task for a candidate: its findings, the rule's brief, and the limits. */
export function fixTask(
  candidate: Candidate,
  revision: { repository: string; head: string },
  budget: AgentTask['budget'] = {},
) {
  return buildTask('fix-signals', {
    budget,
    goal: `Fix the findings of the rule ${candidate.rule} without changing behavior.`,
    instructions: fixPrompt(),
    context: {
      ...revision,
      files: candidate.signals.flatMap(fileOf),
      attachments: findingsAttachments(candidate),
    },
    constraints: ['keep-behavior', 'no-test-weakening', 'no-shell'],
  });
}

/** The rule's findings and its brief, attached as data rather than as instructions. */
export function findingsAttachments(candidate: Candidate) {
  const findings = [
    `${candidate.rule} (${candidate.summary}):`,
    ...candidate.signals.map(describeSignal),
  ];
  return [
    { name: `Findings of ${candidate.rule}`, text: findings.join('\n') },
    ...(candidate.brief ? [{ name: `How ${candidate.rule} is fixed`, text: candidate.brief }] : []),
  ];
}

function fixPrompt(): string {
  return [
    'This repository (the current directory) has the findings of one rule attached, with how that',
    'rule is usually fixed when tolva knows. Fix only these findings, with the smallest change that',
    'keeps the behavior the same. Do not remove assertions, skip tests, or touch unrelated files.',
    'You cannot run commands; read the code.',
    'In `result`, list the fingerprints you believe you fixed as `resolved` and the rest as `remaining`.',
  ].join('\n');
}

export function describeSignal(signal: Signal): string {
  const where = signal.location
    ? `${signal.location.path}:${signal.location.startLine ?? 1}`
    : signal.target.id;
  return `- ${where}: ${signal.message} (${signal.fingerprint})`;
}

function fileOf(signal: Signal) {
  return signal.location ? [{ path: signal.location.path, why: signal.message }] : [];
}
