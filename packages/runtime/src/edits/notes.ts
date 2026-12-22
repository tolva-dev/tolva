import { stopReason, type AgentReport, type Intent } from '@tolva/agents';
import { changesVsDiff, renderReport, type IntentRules } from '@tolva/core';
import { screenedIntents, shownReport, type AnyEdit } from './outcome.ts';

/**
 * What people read about an edit call, every model-written field rendered: the agent's summary,
 * its changes, where they differ from the actual diff, its blockers, and the intents the rules
 * record rather than perform.
 */
export function editNotes(edit: AnyEdit, changed: readonly string[], rules: IntentRules): string {
  const report = shownReport(edit);
  if (!report) return '';
  const { record } = screenedIntents(edit, rules);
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
    list('Follow-ups proposed (recorded, not performed)', record.flatMap(followUp)),
  ]
    .filter((section) => section !== '')
    .join('\n\n');
}

/** One line for a blocked report: its rendered summary and what it is blocked on. */
export function blockedDetail(report: AgentReport): string {
  return `the agent is blocked: ${stopReason(renderReport(report))}`;
}

/** One line for a declined report: its rendered summary. */
export function declinedDetail(report: AgentReport): string {
  return `the agent declined: ${renderReport(report).summary}`;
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
