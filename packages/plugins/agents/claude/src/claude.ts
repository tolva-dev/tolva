import { agentEnv, agentProcess, runProcess, type Agent, type RunProcess } from '@tolva/agents';
import { parseClaude } from './parse.ts';

/** Claude Code's own login and configuration, such as ANTHROPIC_API_KEY or CLAUDE_CONFIG_DIR. */
export const claudeEnvPrefixes = ['ANTHROPIC_', 'CLAUDE_'];

const readTools = ['Read', 'Glob', 'Grep'];

const writeTools = ['Edit', 'Write', 'MultiEdit'];

export function claudeAgent(
  run: RunProcess = runProcess,
  env = agentEnv(process.env, [], claudeEnvPrefixes),
): Agent {
  return {
    name: 'claude',
    capabilities: { structuredOutput: true },
    run: async (prompt) => {
      const schema = prompt.schema ? ['--json-schema', JSON.stringify(prompt.schema)] : [];
      const resume = prompt.session ? ['--resume', prompt.session] : [];
      const args = [...claudeArgs(prompt.mode ?? 'read'), ...schema, ...resume];
      return parseClaude(await run(agentProcess('claude', args, prompt, env)));
    },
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
