import { processFailure, type AgentResult, type ProcessOutput } from '@tolva/agents';

interface CodexEvent {
  type?: string;
  thread_id?: string;
  item?: { type?: string; text?: string };
  usage?: { input_tokens?: number; output_tokens?: number };
}

export function parseCodex(output: ProcessOutput): AgentResult {
  const error = processFailure(output);
  if (error) return { agent: 'codex', ok: false, message: '', error };
  const events = output.stdout.split('\n').flatMap(eventOf);
  const messages = events.filter(
    (e) => e.type === 'item.completed' && e.item?.type === 'agent_message',
  );
  const turn = events.find((e) => e.type === 'turn.completed');
  const message = messages.at(-1)?.item?.text ?? '';
  const session = events.find((e) => e.type === 'thread.started')?.thread_id;
  const usage = turn?.usage && {
    inputTokens: turn.usage.input_tokens ?? 0,
    outputTokens: turn.usage.output_tokens ?? 0,
  };
  return {
    agent: 'codex',
    ok: turn !== undefined,
    message,
    ...(!turn && { error: 'turn did not complete' }),
    ...(usage && { usage }),
    ...(session && { session }),
  };
}

function eventOf(line: string): CodexEvent[] {
  try {
    return [JSON.parse(line) as CodexEvent];
  } catch {
    return [];
  }
}
