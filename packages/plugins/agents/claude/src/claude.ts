import {
  agentEnv,
  agentProcess,
  runProcess,
  withTempFile,
  type Agent,
  type RunProcess,
} from '@tolva/agents';
import { parseClaude } from './parse.ts';
import { claudePlan, withPlan } from './plan.ts';

/** Claude Code's own login and configuration, such as ANTHROPIC_API_KEY or CLAUDE_CONFIG_DIR. */
export const claudeEnvPrefixes = ['ANTHROPIC_', 'CLAUDE_'];

const readTools = ['Read', 'Glob', 'Grep'];

const writeTools = ['Edit', 'Write', 'MultiEdit'];

export function claudeAgent(
  run: RunProcess = runProcess,
  env = agentEnv(process.env, [], claudeEnvPrefixes),
  model?: string,
): Agent {
  const plan = claudePlan(run, env);
  return {
    name: 'claude',
    capabilities: { structuredOutput: true, systemPrompt: true },
    run: (prompt) =>
      withTempFile('system.md', prompt.system, async (systemFile) => {
        const schema = prompt.schema ? ['--json-schema', schemaText(prompt.schema)] : [];
        const system = systemFile ? ['--append-system-prompt-file', systemFile] : [];
        const resume = prompt.session ? ['--resume', prompt.session] : [];
        const chosen = model ? ['--model', model] : [];
        const args = [
          ...claudeArgs(prompt.mode ?? 'read', prompt.readDirs),
          ...chosen,
          ...schema,
          ...system,
          ...resume,
        ];
        const result = parseClaude(await run(agentProcess('claude', args, prompt, env)));
        return withPlan(result, plan, prompt.cwd);
      }),
  };
}

/** Claude Code's flags for the mode; each readable directory outside `cwd` is added with `--add-dir`. */
export function claudeArgs(mode: 'read' | 'write', readDirs: readonly string[] = []): string[] {
  const tools = mode === 'write' ? [...readTools, ...writeTools] : readTools;
  const denied = mode === 'write' ? ['Bash'] : ['Bash', ...writeTools];
  const added = readDirs.flatMap((dir) => ['--add-dir', dir]);
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--permission-mode',
    mode === 'write' ? 'acceptEdits' : 'default',
    '--tools',
    tools.join(','),
    '--allowedTools',
    ...tools,
    '--disallowedTools',
    ...denied,
    ...added,
    '--disable-slash-commands',
    '--setting-sources',
    '',
    '--settings',
    JSON.stringify({ disableAllHooks: true }),
  ];
}

/**
 * The schema as `--json-schema` takes it: Claude Code does not load the 2020-12 meta-schema, so a
 * `$schema` dialect line makes it reject the schema; the line is left out.
 */
function schemaText(schema: object): string {
  return JSON.stringify(
    Object.fromEntries(Object.entries(schema).filter(([key]) => key !== '$schema')),
  );
}
