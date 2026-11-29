/** A registered agent runner's id, such as claude or codex. */
export type AgentName = string;

export interface AgentTask {
  cwd: string;
  prompt: string;
  timeoutMs?: number;
  /** `write` lets the agent edit files in `cwd`; it never gets a shell. */
  mode?: 'read' | 'write';
  /** Continue this session, so a follow-up prompt keeps the earlier context. */
  session?: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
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
}

export interface Agent {
  name: AgentName;
  run(task: AgentTask): Promise<AgentResult>;
}
