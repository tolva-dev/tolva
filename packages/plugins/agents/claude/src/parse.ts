import { processFailure, type AgentResult, type ProcessOutput, type Usage } from '@tolva/agents';
import { claudeBilling, type ClaudeEvent } from './billing.ts';

interface ClaudeResult extends ClaudeEvent {
  subtype?: string;
  is_error?: boolean;
  result?: string;
  /** The reply as an object, when the call passed `--json-schema`. */
  structured_output?: unknown;
  session_id?: string;
  modelUsage?: Record<string, { outputTokens?: number; provider?: string }>;
  total_cost_usd?: number;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation_input_tokens?: number;
  };
}

export function parseClaude(output: ProcessOutput): AgentResult {
  const error = processFailure(output);
  if (error) return { agent: 'claude', ok: false, message: '', error };
  try {
    const events = eventsOf(output.stdout);
    const result = events.findLast((event) => event.type === 'result') ?? events.at(-1) ?? {};
    const billing = claudeBilling(events);
    const ok = result.subtype === 'success' && result.is_error !== true;
    const usage = claudeUsage(result);
    const model = mainModel(result);
    return {
      agent: 'claude',
      ok,
      message: messageOf(result),
      ...(!ok && { error: 'agent reported an error' }),
      ...(usage && { usage }),
      ...(result.session_id && { session: result.session_id }),
      ...(model && { model }),
      ...(billing && { billing }),
    };
  } catch {
    return { agent: 'claude', ok: false, message: '', error: 'unreadable output' };
  }
}

/** The events of `--output-format stream-json`, one per line, or the one `json` result. */
function eventsOf(stdout: string): ClaudeResult[] {
  try {
    return [JSON.parse(stdout) as ClaudeResult];
  } catch {
    const lines = stdout.split('\n').filter((line) => line.trim() !== '');
    if (lines.length < 2) throw new Error('unreadable output');
    return lines.map((line) => JSON.parse(line) as ClaudeResult);
  }
}

function claudeUsage({ usage, total_cost_usd: costUsd }: ClaudeResult): Usage | undefined {
  if (!usage) return undefined;
  const input =
    (usage.input_tokens ?? 0) +
    (usage.cache_read_input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0);
  return {
    inputTokens: input,
    outputTokens: usage.output_tokens ?? 0,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    ...(costUsd !== undefined && { costUsd }),
  };
}

function messageOf(result: ClaudeResult): string {
  if (result.structured_output !== undefined) return JSON.stringify(result.structured_output);
  return result.result ?? '';
}

/** The model that wrote most of the output; helpers such as a small model for titles also show up. */
function mainModel({ modelUsage = {} }: ClaudeResult): string | undefined {
  const output = (name: string) => modelUsage[name]?.outputTokens ?? 0;
  return Object.keys(modelUsage).reduce<string | undefined>(
    (best, name) => (best === undefined || output(name) > output(best) ? name : best),
    undefined,
  );
}
