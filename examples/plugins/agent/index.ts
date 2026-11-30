// An agent runner: a coding agent CLI tolva hands prompts to. `create` returns the host's `Agent`
// (`@tolva/agents`, not published yet); the shapes below mirror it, and tolva checks them
// structurally. tolva builds the task and the reply schema, and performs every write itself.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { definePlugin, type AgentRunner, type JsonSchema } from '@tolva/plugin';

interface AgentPrompt {
  cwd: string;
  prompt: string;
  timeoutMs?: number;
  /** `write` lets the agent edit files in `cwd`. */
  mode?: 'read' | 'write';
  session?: string;
  schema?: JsonSchema;
}

interface AgentResult {
  agent: string;
  ok: boolean;
  /** The agent's final reply: the report JSON the prompt asked for. */
  message: string;
  error?: string;
}

interface Agent {
  name: string;
  capabilities?: { structuredOutput?: boolean };
  run(prompt: AgentPrompt): Promise<AgentResult>;
}

const run = promisify(execFile);

function exampleAgent(env: Record<string, string>): Agent {
  return {
    name: 'example-agent',
    run: async ({ cwd, prompt, timeoutMs, mode }) => {
      const args = ['--print', ...(mode === 'write' ? ['--allow-edits'] : []), prompt];
      return run('example-agent', args, { cwd, env, timeout: timeoutMs })
        .then(({ stdout }) => ({ agent: 'example-agent', ok: true, message: stdout }))
        .catch((error: Error) => ({
          agent: 'example-agent',
          ok: false,
          message: '',
          error: error.message,
        }));
    },
  };
}

export const exampleRunner: AgentRunner<Agent> = {
  id: 'example-agent',
  command: 'example-agent',
  envPrefixes: ['EXAMPLE_AGENT_'],
  create: exampleAgent,
};

export default definePlugin({ name: 'tolva-plugin-example-agent', agents: [exampleRunner] });
