import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  agentEnv,
  agentProcess,
  runProcess,
  type Agent,
  type AgentPrompt,
  type RunProcess,
} from '@tolva/agents';
import type { JsonSchema } from '@tolva/plugin';
import { parseCodex } from './parse.ts';

/** Codex's own login and configuration, such as OPENAI_API_KEY or CODEX_HOME. */
export const codexEnvPrefixes = ['OPENAI_', 'CODEX_'];

export function codexAgent(
  run: RunProcess = runProcess,
  env = agentEnv(process.env, [], codexEnvPrefixes),
): Agent {
  return {
    name: 'codex',
    capabilities: { structuredOutput: true },
    run: (prompt) =>
      withSchemaFile(prompt.schema, async (schemaFile) =>
        parseCodex(await run(agentProcess('codex', codexArgs(prompt, schemaFile), prompt, env))),
      ),
  };
}

export function codexArgs(prompt: AgentPrompt, schemaFile?: string): string[] {
  return [
    'exec',
    '--json',
    '--skip-git-repo-check',
    '--cd',
    prompt.cwd,
    '--sandbox',
    prompt.mode === 'write' ? 'workspace-write' : 'read-only',
    ...(schemaFile ? ['--output-schema', schemaFile] : []),
    ...(prompt.session ? ['resume', prompt.session] : []),
    '-',
  ];
}

/** `codex exec --output-schema` reads the schema from a file, kept only for the call. */
async function withSchemaFile<T>(
  schema: JsonSchema | undefined,
  use: (path?: string) => Promise<T>,
): Promise<T> {
  if (!schema) return use();
  const dir = await mkdtemp(join(tmpdir(), 'tolva-codex-'));
  try {
    const path = join(dir, 'schema.json');
    await writeFile(path, JSON.stringify(withoutDialect(schema)));
    return await use(path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** The API behind Codex takes a bare schema; the `$schema` dialect line is left out. */
function withoutDialect(schema: JsonSchema): JsonSchema {
  return Object.fromEntries(Object.entries(schema).filter(([key]) => key !== '$schema'));
}
