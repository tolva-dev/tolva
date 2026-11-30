import { parse } from 'yaml';
import type { FileSystem } from '@tolva/plugin';
import { knipPlugins } from './knip-plugins.ts';

const sources = '{js,mjs,cjs,jsx,ts,tsx,mts,cts}';

/**
 * Entry files of every workspace, by convention: knip's defaults, then files the plugins would have
 * claimed (tool configs, tests, stories, scripts), which knip parses without running them. The
 * package.json `main`, `module`, `bin`, `exports`, and the files its scripts name are entries too.
 */
const workspace = {
  entry: [
    `{index,cli,main}.${sources}`,
    `src/{index,cli,main}.${sources}`,
    `**/*.config.${sources}`,
    `**/.*rc.${sources}`,
    `**/*.{test,spec,stories}.${sources}`,
    `**/__tests__/**/*.${sources}`,
    `{test,tests}/**/*.${sources}`,
    `scripts/**/*.${sources}`,
  ],
  project: [`**/*.${sources}`],
};

/**
 * The knip config of the safe mode, which tolva writes outside the checkout. Every plugin is off, so
 * no config file of the repository is loaded; it replaces the repository's knip config, and the keys
 * that name code or plugins in package.json `knip` are overridden.
 */
export const safeKnipConfig = {
  preprocessor: [],
  workspaces: { '.': workspace, '**': workspace },
  ...Object.fromEntries(knipPlugins.map((name) => [name, false])),
};

/**
 * Why the safe mode cannot run here, or undefined: knip loads the files named under `include` of
 * pnpm-workspace.yaml as code whatever its config, so a workspace file with one, or one that does
 * not parse, is refused.
 */
export async function unsafeWorkspace(fs: FileSystem): Promise<string | undefined> {
  const text = await fs.read('pnpm-workspace.yaml');
  if (text === undefined || !includes(text)) return undefined;
  return 'pnpm-workspace.yaml has an include, whose files knip runs; set modules.unused.runRepositoryConfigs: true to run knip anyway';
}

function includes(text: string): boolean {
  try {
    const parsed: unknown = parse(text, { logLevel: 'error' });
    return typeof parsed === 'object' && parsed !== null && 'include' in parsed;
  } catch {
    return true;
  }
}
