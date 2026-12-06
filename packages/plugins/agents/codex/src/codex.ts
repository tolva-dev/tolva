import {
  agentEnv,
  agentProcess,
  runProcess,
  withTempFile,
  type Agent,
  type AgentPrompt,
  type AgentResult,
  type Billing,
  type RunProcess,
} from '@tolva/agents';
import type { JsonSchema } from '@tolva/plugin';
import { parseCodex } from './parse.ts';
import { codexHome, rolloutBilling } from './rollout.ts';

/** Codex's own login and configuration, such as OPENAI_API_KEY or CODEX_HOME. */
export const codexEnvPrefixes = ['OPENAI_', 'CODEX_'];

export function codexAgent(
  run: RunProcess = runProcess,
  env = agentEnv(process.env, [], codexEnvPrefixes),
  model?: string,
  billing: (thread: string) => Promise<Billing | undefined> = (thread) =>
    rolloutBilling(codexHome(env), thread),
): Agent {
  return {
    name: 'codex',
    capabilities: { structuredOutput: true, systemPrompt: true },
    run: (prompt) =>
      withTempFile('schema.json', schemaText(prompt.schema), async (schemaFile) => {
        const sent = withSystem(prompt);
        const args = codexArgs(sent, schemaFile, model);
        const result = parseCodex(await run(agentProcess('codex', args, sent, env)));
        return withBilling(model && result.ok ? { ...result, model } : result, billing);
      }),
  };
}

async function withBilling(
  result: AgentResult,
  billing: (thread: string) => Promise<Billing | undefined>,
): Promise<AgentResult> {
  const found = result.session ? await billing(result.session).catch(() => undefined) : undefined;
  return found ? { ...result, billing: found } : result;
}

/** The largest system prompt passed as an argument; a longer one is prepended to the prompt. */
export const maxDeveloperInstructions = 64 * 1024;

/**
 * Both sandboxes let Codex read every file, so `readDirs` needs no flag; `--add-dir` would make a
 * directory writable, which a readable one must not be.
 */
export function codexArgs(prompt: AgentPrompt, schemaFile?: string, model?: string): string[] {
  return [
    'exec',
    '--json',
    '--skip-git-repo-check',
    ...(model ? ['--model', model] : []),
    '--cd',
    prompt.cwd,
    '--sandbox',
    prompt.mode === 'write' ? 'workspace-write' : 'read-only',
    ...(schemaFile ? ['--output-schema', schemaFile] : []),
    ...(prompt.system ? ['-c', `developer_instructions=${tomlString(prompt.system)}`] : []),
    ...(prompt.session ? ['resume', prompt.session] : []),
    '-',
  ];
}

/**
 * The system prompt goes to Codex as developer instructions, a TOML string in a `-c` override; one
 * too long for an argument is prepended to the prompt on stdin instead.
 */
function withSystem({ system, ...prompt }: AgentPrompt): AgentPrompt {
  if (!system) return prompt;
  if (Buffer.byteLength(system) <= maxDeveloperInstructions) return { ...prompt, system };
  return { ...prompt, prompt: `${system}\n\n${prompt.prompt}` };
}

/** A TOML basic string: JSON's escapes are TOML's, except that TOML also escapes DEL. */
export function tomlString(text: string): string {
  return JSON.stringify(text).replaceAll('\x7f', '\\u007f');
}

/** `codex exec --output-schema` reads the schema from a file, kept only for the call. */
function schemaText(schema: JsonSchema | undefined): string | undefined {
  return schema && JSON.stringify(withoutDialect(schema));
}

/** The API behind Codex takes a bare schema; the `$schema` dialect line is left out. */
function withoutDialect(schema: JsonSchema): JsonSchema {
  return Object.fromEntries(Object.entries(schema).filter(([key]) => key !== '$schema'));
}
