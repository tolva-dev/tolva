import type { FileSystem, Provider, ToolRequirement } from '@tolva/plugin';
import { safeKnipConfig, unsafeWorkspace } from './knip-config.ts';

export type UnusedKind = 'file' | 'export' | 'type' | 'dependency' | 'devDependency';

/** One thing knip found unused; `path` is the file, or the package.json of a dependency. */
export interface UnusedItem {
  kind: UnusedKind;
  path: string;
  name: string;
  line?: number;
}

const knipArgs = [
  '--directory',
  '{root}',
  '--reporter',
  'json',
  '--include',
  'files,dependencies,exports,types',
  '--no-config-hints',
  '--no-progress',
  '--no-exit-code',
];

/**
 * knip at a pinned version over the checkout with the repository's own configuration. It loads the
 * config files of the tools it knows (vite, vitest, eslint, ...), running them as JavaScript, so it
 * runs only when the repository opts in.
 */
export const knipTool: ToolRequirement = {
  name: 'knip',
  version: '6.49.0',
  launcher: 'npx',
  run: knipArgs,
};

/** The same knip with the config of the safe mode, which runs nothing from the repository. */
export const knipSafeTool: ToolRequirement = {
  ...knipTool,
  run: [...knipArgs, '--config', '{input}/knip.json'],
  files: { 'knip.json': JSON.stringify(safeKnipConfig, null, 2) },
};

/**
 * knip in the safe mode, or with the repository's configuration when it sets
 * `modules.unused.runRepositoryConfigs: true`.
 */
export const knip: Provider<UnusedItem[]> = {
  id: 'knip',
  appliesTo: (facts) => ['javascript', 'typescript'].some((l) => facts.languages.includes(l)),
  requires: { tools: [knipSafeTool] },
  run: async ({ tools, fs, config }) =>
    parseKnipJson((await tools.run(await knipFor(fs, config))).stdout),
};

async function knipFor(fs: FileSystem, config: unknown): Promise<ToolRequirement> {
  if (runsRepositoryConfigs(config)) return knipTool;
  const unsafe = await unsafeWorkspace(fs);
  if (unsafe) throw new Error(unsafe);
  return knipSafeTool;
}

function runsRepositoryConfigs(config: unknown): boolean {
  return (config as { runRepositoryConfigs?: unknown } | undefined)?.runRepositoryConfigs === true;
}

const issueKinds: Record<string, UnusedKind> = {
  files: 'file',
  exports: 'export',
  types: 'type',
  dependencies: 'dependency',
  devDependencies: 'devDependency',
};

interface KnipIssue {
  name?: unknown;
  line?: unknown;
}

/** The issues of `knip --reporter json`: per file, lists of issues by type. */
export function parseKnipJson(text: string): UnusedItem[] {
  const parsed = JSON.parse(text) as { issues?: Record<string, unknown>[] };
  return (parsed.issues ?? []).flatMap((entry) =>
    Object.entries(issueKinds).flatMap(([key, kind]) =>
      issuesOf(entry[key]).map((issue) => itemOf(kind, String(entry.file ?? ''), issue)),
    ),
  );
}

function issuesOf(value: unknown): KnipIssue[] {
  return Array.isArray(value)
    ? (value as KnipIssue[]).filter((i) => typeof i.name === 'string')
    : [];
}

function itemOf(kind: UnusedKind, path: string, issue: KnipIssue): UnusedItem {
  const name = String(issue.name);
  const line = typeof issue.line === 'number' ? { line: issue.line } : {};
  return { kind, path, name, ...line };
}
