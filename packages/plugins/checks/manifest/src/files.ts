import type { Ecosystem, FileSystem, LinterSpec, Provider } from '@tolva/core';

export interface ManifestFiles {
  /** Base names of linter configuration files anywhere in the repository. */
  linterFiles: string[];
  /** Languages whose linter settings live inside another file, as `[tool.ruff]` in pyproject.toml. */
  inlineLinters: string[];
}

export const manifestFiles: Provider<ManifestFiles> = {
  id: 'manifest-files',
  async run({ fs, ecosystems }) {
    return {
      linterFiles: await linterFiles(fs, lintersOf(ecosystems)),
      inlineLinters: await inlineLinters(fs, lintersOf(ecosystems)),
    };
  },
};

/** Every linter the ecosystems declare, in load order. */
export function lintersOf(ecosystems: readonly Ecosystem[]): LinterSpec[] {
  return ecosystems.flatMap((ecosystem) => ecosystem.linters ?? []);
}

async function linterFiles(fs: FileSystem, linters: LinterSpec[]): Promise<string[]> {
  const configs = linters.flatMap((linter) => linter.configs);
  if (configs.length === 0) return [];
  const paths = await fs.glob(`**/{${configs.join(',')}}`);
  return paths.map((path) => path.split('/').at(-1) ?? path);
}

async function inlineLinters(fs: FileSystem, linters: LinterSpec[]): Promise<string[]> {
  const inline = await Promise.all(linters.map((linter) => linter.inline?.(fs) ?? false));
  return linters.filter((_, index) => inline[index]).map((linter) => linter.language);
}
