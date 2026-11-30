// An agent runner: a coding agent CLI tolva hands prompts to. `create` returns an `Agent`, the
// host's type published in `@tolva/plugin`. tolva builds the task and the reply schema, and
// performs every write itself.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { definePlugin, type Agent, type AgentResult, type AgentRunner } from '@tolva/plugin';

const run = promisify(execFile);

function exampleAgent(env: Record<string, string>): Agent {
  return {
    name: 'example-agent',
    run: async ({ cwd, prompt, timeoutMs, mode }): Promise<AgentResult> => {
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

export const exampleRunner: AgentRunner = {
  id: 'example-agent',
  command: 'example-agent',
  envPrefixes: ['EXAMPLE_AGENT_'],
  create: exampleAgent,
};

export default definePlugin({ name: 'tolva-plugin-example-agent', agents: [exampleRunner] });
