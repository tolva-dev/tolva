import { processFailure, type AgentResult, type ProcessOutput, type Usage } from '@tolva/agents';

interface ClaudeResult {
  subtype?: string;
  is_error?: boolean;
  result?: string;
  session_id?: string;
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
    const result = JSON.parse(output.stdout) as ClaudeResult;
    const ok = result.subtype === 'success' && result.is_error !== true;
    const usage = claudeUsage(result);
    return {
      agent: 'claude',
      ok,
      message: result.result ?? '',
      ...(!ok && { error: 'agent reported an error' }),
      ...(usage && { usage }),
      ...(result.session_id && { session: result.session_id }),
    };
  } catch {
    return { agent: 'claude', ok: false, message: '', error: 'unreadable output' };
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
    ...(costUsd !== undefined && { costUsd }),
  };
}
