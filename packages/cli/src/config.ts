import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

const repoConfig = z.strictObject({
  modules: z.record(z.string(), z.unknown()).optional(),
  commands: z.record(z.string(), z.string()).optional(),
  verify: z
    .strictObject({
      review: z.enum(['auto', 'always', 'never']).optional(),
      patchCoverage: z.number().min(0).max(100).optional(),
      budgetMinutes: z.number().positive().optional(),
    })
    .optional(),
  land: z
    .array(
      z.strictObject({
        match: z
          .strictObject({
            origin: z.union([z.string(), z.array(z.string())]),
            update: z.union([z.string(), z.array(z.string())]),
            author: z.union([z.string(), z.array(z.string())]),
            label: z.union([z.string(), z.array(z.string())]),
          })
          .partial(),
        action: z.enum(['merge', 'comment']),
      }),
    )
    .optional(),
});

const ownerConfig = z.strictObject({
  repositories: z.array(z.string()).optional(),
  agents: z
    .strictObject({ order: z.array(z.string()) })
    .partial()
    .optional(),
});

export interface Config {
  repo: z.infer<typeof repoConfig> | undefined;
  owner: z.infer<typeof ownerConfig> | undefined;
  issues: ConfigIssue[];
}

export interface ConfigIssue {
  path: string;
  message: string;
}

export interface ConfigSources {
  cwd: string;
  home: string;
  env: Record<string, string | undefined>;
  readFile(path: string): Promise<string>;
}

export async function loadConfig(sources: ConfigSources): Promise<Config> {
  const [repo, owner] = await Promise.all([
    readLayer(repoConfigPath(sources), repoConfig, sources.readFile),
    readLayer(ownerConfigPath(sources), ownerConfig, sources.readFile),
  ]);
  return { repo: repo.value, owner: owner.value, issues: [...repo.issues, ...owner.issues] };
}

export function repoConfigPath({ cwd }: ConfigSources): string {
  return join(cwd, '.tolva', 'config.yml');
}

export function ownerConfigPath({ home, env }: ConfigSources): string {
  return (
    env.TOLVA_CONFIG ?? join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'tolva', 'config.yml')
  );
}

async function readLayer<T>(path: string, schema: z.ZodType<T>, read: ConfigSources['readFile']) {
  const source = await read(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (source === undefined) return { value: undefined, issues: [] };
  const parsed = schema.safeParse(parseYaml(source) ?? {});
  if (parsed.success) return { value: parsed.data, issues: [] };
  return { value: undefined, issues: [{ path, message: z.prettifyError(parsed.error) }] };
}

function parseYaml(source: string): unknown {
  try {
    return parse(source);
  } catch (error) {
    return { __invalidYaml: error instanceof Error ? error.message : String(error) };
  }
}
