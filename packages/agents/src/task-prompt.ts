import type { AgentTask, JsonSchema } from '@tolva/plugin';

/**
 * The prompt a task is sent as. `schema` is given only to runners without native structured
 * output, which then have to reply with the JSON in their message.
 */
export function taskPrompt(task: AgentTask, schema?: JsonSchema): string {
  return [
    `Goal: ${task.goal}`,
    task.instructions,
    contextSection(task.context),
    listSection('Constraints', task.constraints),
    replySection(schema),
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

function replySection(schema: JsonSchema | undefined): string {
  if (!schema) return '';
  return [
    'Reply with only a JSON object that matches this JSON Schema, with no other text:',
    JSON.stringify(schema),
  ].join('\n');
}
