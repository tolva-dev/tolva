import { processFailure, type AgentResult, type ProcessOutput, type Usage } from '@tolva/agents';

interface CodexEvent {
  type?: string;
  thread_id?: string;
  item?: { type?: string; text?: string };
  usage?: {
    /** Every input token; `cached_input_tokens` are part of it. */
    input_tokens?: number;
    cached_input_tokens?: number;
    cache_write_input_tokens?: number;
    output_tokens?: number;
  };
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
  const usage = turn?.usage && usageOf(turn.usage);
  return {
    agent: 'codex',
    ok: turn !== undefined,
    message,
    ...(!turn && { error: 'turn did not complete' }),
    ...(usage && { usage }),
    ...(session && { session }),
  };
}

function usageOf(usage: NonNullable<CodexEvent['usage']>): Usage {
  return {
    inputTokens: usage.input_tokens ?? 0,
    outputTokens: usage.output_tokens ?? 0,
    cacheReadTokens: usage.cached_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_write_input_tokens ?? 0,
  };
}

function eventOf(line: string): CodexEvent[] {
  try {
    return [JSON.parse(line) as CodexEvent];
  } catch {
    return [];
  }
}
