import type { AgentReport, Intent } from '@tolva/agents';
import { changesVsDiff, screenIntents } from '@tolva/core';
import { finalReport, type AnyEdit } from './outcome.ts';

/**
 * What people read about an edit call: the agent's summary, its changes, where they differ from
 * the actual diff, its blockers, and the follow-ups it proposed, which are recorded, not performed.
 */
export function editNotes(edit: AnyEdit, changed: readonly string[]): string {
  const report = finalReport(edit);
  if (!report) return '';
  const { kept } = screenIntents(report.task.kind, report.intents);
  return [
    `**Agent** (\`${report.task.kind}\`, ${report.status}): ${report.summary}`,
    list(
      'Changes',
      report.changes.map(({ path, why }) => `\`${path}\`: ${why}`),
    ),
    ...mismatchLines(report.changes, changed),
    list(
      'Blockers',
      report.blockers.map(({ kind, detail }) => `${kind}: ${detail}`),
    ),
    list('Follow-ups proposed (recorded, not performed)', kept.flatMap(followUp)),
  ]
    .filter((section) => section !== '')
    .join('\n\n');
}

/** One line for a blocked report: its summary and what it is blocked on. */
export function blockedDetail(report: Pick<AgentReport, 'summary' | 'blockers'>): string {
  const blockers = report.blockers.map(({ kind, detail }) => `${kind}: ${detail}`);
  const on = blockers.length > 0 ? ` (blocked on ${blockers.join('; ')})` : '';
  return `the agent is blocked: ${report.summary}${on}`;
}

function mismatchLines(changes: readonly { path: string }[], changed: readonly string[]) {
  const { unlisted, unchanged } = changesVsDiff(changes, changed);
  return [
    unlisted.length > 0 ? `Changed but not listed by the agent: ${paths(unlisted)}` : '',
    unchanged.length > 0 ? `Listed by the agent but unchanged: ${paths(unchanged)}` : '',
  ];
}

function followUp(intent: Intent): string[] {
  if (intent.kind === 'decision')
    return [`decision: ${intent.question} (${intent.options.join(' / ')})`];
  if (intent.kind === 'suppress') return [`suppress \`${intent.fingerprint}\`: ${intent.reason}`];
  if (intent.kind === 'followup') return [`follow-up: ${intent.title}`];
  return [];
}

function list(title: string, items: readonly string[]): string {
  return items.length === 0 ? '' : [`${title}:`, ...items.map((item) => `- ${item}`)].join('\n');
}

function paths(items: readonly string[]): string {
  return items.map((path) => `\`${path}\``).join(', ');
}
