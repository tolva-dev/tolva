import type { Agent } from '@tolva/agents';
import type { AgentPicker } from '../../../../runtime/agents.ts';

/**
 * An agent that answers every `judge-case` call with `result`, and the prompts of those calls; a
 * `classify-work` call on the pull request gets no usable answer and is not listed.
 */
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
      if (request.prompt.includes('"classify-work" task'))
        return { agent: 'claude', ok: true, message: '{}' };
      prompts.push(request.prompt);
      return { agent: 'claude', ok: true, message };
    },
  };
  return { picker: () => ({ reviewer: agent, refuter: agent }), prompts };
}
