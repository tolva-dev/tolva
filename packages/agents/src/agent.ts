import { runProcess, type ProcessOutput, type RunProcess } from './process.ts';

export type AgentName = 'claude' | 'codex';

export interface AgentTask {
  cwd: string;
  prompt: string;
  timeoutMs?: number;
}

export interface AgentResult {
  agent: AgentName;
  ok: boolean;
  message: string;
  error?: string;
}

export interface Agent {
  name: AgentName;
  run(task: AgentTask): Promise<AgentResult>;
}

const defaultTimeout = 10 * 60 * 1000;
const readTools = ['Read', 'Glob', 'Grep'];

export function claudeAgent(run: RunProcess = runProcess): Agent {
  const args = [
    '-p',
    '--output-format',
    'json',
    '--permission-mode',
    'default',
    '--tools',
    readTools.join(','),
    '--allowedTools',
    ...readTools,
    '--disallowedTools',
    'Bash',
    'Edit',
    'Write',
    '--disable-slash-commands',
    '--setting-sources',
    '',
    '--settings',
    JSON.stringify({ disableAllHooks: true }),
  ];
  return {
    name: 'claude',
    run: async (task) => parseClaude(await run(processInput('claude', args, task))),
  };
}

export function codexAgent(run: RunProcess = runProcess): Agent {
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
        'read-only',
        '-',
      ];
      return parseCodex(await run(processInput('codex', args, task)));
    },
  };
}

function processInput(command: string, args: string[], task: AgentTask) {
  return {
    command,
    args,
    cwd: task.cwd,
    stdin: task.prompt,
    timeoutMs: task.timeoutMs ?? defaultTimeout,
  };
}

function failure(output: ProcessOutput): string | undefined {
  if (output.timedOut) return 'timed out';
  if (output.exitCode !== 0)
    return `exited with ${output.exitCode}: ${output.stderr.trim().slice(0, 500)}`;
  return undefined;
}

export function parseClaude(output: ProcessOutput): AgentResult {
  const error = failure(output);
  if (error) return { agent: 'claude', ok: false, message: '', error };
  try {
    const result = JSON.parse(output.stdout) as {
      subtype?: string;
      is_error?: boolean;
      result?: string;
    };
    const ok = result.subtype === 'success' && result.is_error !== true;
    return {
      agent: 'claude',
      ok,
      message: result.result ?? '',
      ...(!ok && { error: 'agent reported an error' }),
    };
  } catch {
    return { agent: 'claude', ok: false, message: '', error: 'unreadable output' };
  }
}

export function parseCodex(output: ProcessOutput): AgentResult {
  const error = failure(output);
  if (error) return { agent: 'codex', ok: false, message: '', error };
  const events = output.stdout.split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line) as { type?: string; item?: { type?: string; text?: string } }];
    } catch {
      return [];
    }
  });
  const messages = events.filter(
    (e) => e.type === 'item.completed' && e.item?.type === 'agent_message',
  );
  const completed = events.some((e) => e.type === 'turn.completed');
  const message = messages.at(-1)?.item?.text ?? '';
  return {
    agent: 'codex',
    ok: completed,
    message,
    ...(!completed && { error: 'turn did not complete' }),
  };
}
