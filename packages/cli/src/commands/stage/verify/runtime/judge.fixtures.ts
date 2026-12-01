import type { Agent } from '@tolva/agents';
import type { AgentPicker } from '../../../../runtime/agents.ts';

/** An agent that answers every `judge-case` call with `result`, and the prompts it was given. */
export function judging(
  result: unknown,
  status = 'done',
): { picker: AgentPicker; prompts: string[] } {
  const prompts: string[] = [];
  const message = JSON.stringify({
    ...{ status, summary: 'Judged.', result, changes: [], intents: [] },
    blockers: status === 'done' ? [] : [{ kind: 'information', detail: 'too vague' }],
  });
  const agent: Agent = {
    name: 'claude',
    run: async (request) => {
      prompts.push(request.prompt);
      return { agent: 'claude', ok: true, message };
    },
  };
  return { picker: () => ({ reviewer: agent, refuter: agent }), prompts };
}
