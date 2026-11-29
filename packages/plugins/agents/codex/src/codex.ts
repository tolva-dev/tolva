import { agentEnv, agentProcess, runProcess, type Agent, type RunProcess } from '@tolva/agents';
import { parseCodex } from './parse.ts';

/** Codex's own login and configuration, such as OPENAI_API_KEY or CODEX_HOME. */
export const codexEnvPrefixes = ['OPENAI_', 'CODEX_'];

export function codexAgent(
  run: RunProcess = runProcess,
  env = agentEnv(process.env, [], codexEnvPrefixes),
): Agent {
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
      return parseCodex(await run(agentProcess('codex', args, task, env)));
    },
  };
}
