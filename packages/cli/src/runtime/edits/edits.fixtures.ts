import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Agent, AgentPrompt, AgentReply } from '@tolva/agents';

const results = {
  'fix-signals': { resolved: [], remaining: [] },
  'repair-tests': { cause: 'a bug' },
  'resolve-conflicts': { files: [] },
} as const;

type EditKind = keyof typeof results;

/** An edit reply in the agent-report shape, as a fake agent sends it. */
export function editReply(
  kind: EditKind,
  status: AgentReply['status'] = 'done',
  fields: Partial<AgentReply> = {},
): string {
  return JSON.stringify({
    status,
    summary: `${kind} ${status}`,
    result: results[kind],
    changes: [],
    blockers: [],
    intents: [],
    ...fields,
  });
}

export interface EditStep {
  files?: Record<string, string>;
  reply: string;
}

/** A fake agent that writes each step's files into its worktree and replies with its report. */
export function editingAgent(
  steps: EditStep[],
  session: string | null = 's-1',
): Agent & { prompts: AgentPrompt[] } {
  const prompts: AgentPrompt[] = [];
  return {
    name: 'claude',
    capabilities: { structuredOutput: true },
    prompts,
    run: async (prompt) => {
      prompts.push(prompt);
      const step = steps[Math.min(prompts.length, steps.length) - 1] ?? { reply: '' };
      const files = Object.entries(step.files ?? {});
      await Promise.all(files.map(([path, text]) => writeFile(join(prompt.cwd, path), text)));
      return { agent: 'claude', ok: true, message: step.reply, ...(session && { session }) };
    },
  };
}
