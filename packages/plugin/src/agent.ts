import type { Billing, JsonSchema } from './agent-contract.ts';

/** A registered agent runner's id, such as claude or codex. */
export type AgentName = string;

/** One prompt to an agent CLI: the process-level call a task is carried out with. */
export interface AgentPrompt {
  cwd: string;
  /** The user prompt: the task itself, its context and attachments. */
  prompt: string;
  /**
   * The stable instructions (contract, kind, guidance), sent as the system prompt so they cache;
   * only sent to agents with `systemPrompt`, prepended to `prompt` for the others.
   */
  system?: string;
  timeoutMs?: number;
  /** `write` lets the agent edit files in `cwd`; it never gets a shell. */
  mode?: 'read' | 'write';
  /** Directories outside `cwd` the agent may read, such as the failing CI jobs' logs. */
  readDirs?: readonly string[];
  /** Continue this session, so a follow-up prompt keeps the earlier context. */
  session?: string;
  /** Constrain the final reply to this JSON Schema; only sent to agents with `structuredOutput`. */
  schema?: JsonSchema;
}

export interface Usage {
  /** Every input token, the cached ones included. */
  inputTokens: number;
  outputTokens: number;
  /** Input tokens read from the provider's prompt cache, part of `inputTokens`. */
  cacheReadTokens?: number;
  /** Input tokens written to the provider's prompt cache, part of `inputTokens`. */
  cacheWriteTokens?: number;
  costUsd?: number;
}

export interface AgentResult {
  agent: AgentName;
  ok: boolean;
  message: string;
  error?: string;
  usage?: Usage;
  /** The session to continue with a follow-up prompt, when the agent reports one. */
  session?: string;
  /** The model that answered, when the agent reports it. */
  model?: string;
  /** How the call is billed, and the plan's rate-limit windows when it is a subscription. */
  billing?: Billing;
}

/** What a runner can do beyond plain prompts, declared by its plugin. */
export interface AgentCapabilities {
  /** The runner constrains its reply to `AgentPrompt.schema` natively. */
  structuredOutput?: boolean;
  /** The runner sends `AgentPrompt.system` as a system prompt rather than as part of the prompt. */
  systemPrompt?: boolean;
}

export interface Agent {
  name: AgentName;
  capabilities?: AgentCapabilities;
  run(prompt: AgentPrompt): Promise<AgentResult>;
}
