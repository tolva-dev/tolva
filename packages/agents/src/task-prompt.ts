import type { AgentTask } from '@tolva/plugin';

/**
 * The user prompt a task is sent as: its goal, context, attachments, and constraints. The
 * instructions and the reply schema are layers of the system prompt (`promptLayers`).
 */
export function taskPrompt(task: AgentTask): string {
  return [
    `Goal: ${task.goal}`,
    contextSection(task.context),
    listSection('Readable outside the repository', task.readDirs ?? []),
    listSection('Constraints', task.constraints),
  ]
    .filter((section) => section !== '')
    .join('\n\n');
}

/** The follow-up sent to the same session when a reply breaks the schema. */
export function correctionPrompt(violations: string): string {
  return [
    'Your reply did not match the required JSON schema:',
    violations,
    'Reply again with only the corrected JSON object.',
  ].join('\n');
}

function contextSection(context: AgentTask['context']): string {
  const revisions = [
    `Repository: ${context.repository}`,
    `Head: ${context.head}`,
    ...(context.base ? [`Base: ${context.base}`] : []),
  ];
  return [
    revisions.join('\n'),
    listSection(
      'Files',
      context.files.map((file) => `${file.path}: ${file.why}`),
    ),
    ...context.attachments.map((attachment) => `${attachment.name}:\n${attachment.text}`),
  ]
    .filter((section) => section !== '')
    .join('\n\n');
}

function listSection(title: string, items: readonly string[]): string {
  return items.length === 0 ? '' : [`${title}:`, ...items.map((item) => `- ${item}`)].join('\n');
}
