import { agentEnv } from './env.ts';
import { runProcess, type ProcessInput, type ProcessOutput, type RunProcess } from './process.ts';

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

const defaultTimeout = 10 * 60 * 1000;
const readTools = ['Read', 'Glob', 'Grep'];

const writeTools = ['Edit', 'Write', 'MultiEdit'];

export function claudeAgent(run: RunProcess = runProcess, env = agentEnv(process.env)): Agent {
  return {
    name: 'claude',
    run: async (task) =>
      parseClaude(
        await run(
          processInput(
            'claude',
            [
              ...claudeArgs(task.mode ?? 'read'),
              ...(task.session ? ['--resume', task.session] : []),
            ],
            task,
            env,
          ),
        ),
      ),
  };
}

export function claudeArgs(mode: 'read' | 'write'): string[] {
  const tools = mode === 'write' ? [...readTools, ...writeTools] : readTools;
  const denied = mode === 'write' ? ['Bash'] : ['Bash', ...writeTools];
  return [
    '-p',
    '--output-format',
    'json',
    '--permission-mode',
    mode === 'write' ? 'acceptEdits' : 'default',
    '--tools',
    tools.join(','),
    '--allowedTools',
    ...tools,
    '--disallowedTools',
    ...denied,
    '--disable-slash-commands',
    '--setting-sources',
    '',
    '--settings',
    JSON.stringify({ disableAllHooks: true }),
  ];
}

export function codexAgent(run: RunProcess = runProcess, env = agentEnv(process.env)): Agent {
  return {
    name: 'codex',
    run: async (task) => {
      const args = [
        'exec',
        '--json',
        '--skip-git-repo-check',
        '--cd',
        task.cwd,
        '--sandbox',
        task.mode === 'write' ? 'workspace-write' : 'read-only',
        ...(task.session ? ['resume', task.session] : []),
        '-',
      ];
      return parseCodex(await run(processInput('codex', args, task, env)));
    },
  };
}

function processInput(
  command: string,
  args: string[],
  task: AgentTask,
  env: Record<string, string>,
): ProcessInput {
  return {
    command,
    args,
    cwd: task.cwd,
    stdin: task.prompt,
    timeoutMs: task.timeoutMs ?? defaultTimeout,
    env,
  };
}

function failure(output: ProcessOutput): string | undefined {
  if (output.timedOut) return 'timed out';
  if (output.exitCode !== 0)
    return `exited with ${output.exitCode}: ${output.stderr.trim().slice(0, 500)}`;
  return undefined;
}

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

export function parseClaude(output: ProcessOutput): AgentResult {
  const error = failure(output);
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

interface CodexEvent {
  type?: string;
  thread_id?: string;
  item?: { type?: string; text?: string };
  usage?: { input_tokens?: number; output_tokens?: number };
}

export function parseCodex(output: ProcessOutput): AgentResult {
  const error = failure(output);
  if (error) return { agent: 'codex', ok: false, message: '', error };
  const events = output.stdout.split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line) as CodexEvent];
    } catch {
      return [];
    }
  });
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
