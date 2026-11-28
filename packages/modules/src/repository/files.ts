import type { Provider } from '@tolva/core';
import { parse } from 'yaml';

export interface RepositoryFiles {
  root: string[];
  dependabotEcosystems: string[] | undefined;
  renovate: boolean;
}

const dependabotPaths = ['.github/dependabot.yml', '.github/dependabot.yaml'];
const renovatePaths = [
  'renovate.json',
  'renovate.json5',
  '.renovaterc',
  '.renovaterc.json',
  '.github/renovate.json',
];

export const repositoryFiles: Provider<RepositoryFiles> = {
  id: 'repository-files',
  async run({ fs }) {
    const root = await fs.glob('*');
    const dependabot = await firstExisting(dependabotPaths, (path) => fs.read(path));
    const renovate = (await firstExisting(renovatePaths, (path) => fs.read(path))) !== undefined;
    return {
      root,
      dependabotEcosystems: dependabot === undefined ? undefined : ecosystemsOf(dependabot),
      renovate,
    };
  },
};

async function firstExisting(paths: string[], read: (path: string) => Promise<string | undefined>) {
  const contents = await Promise.all(paths.map(read));
  return contents.find((content) => content !== undefined);
}

function ecosystemsOf(text: string): string[] {
  try {
    const updates =
      (parse(text) as { updates?: { 'package-ecosystem'?: unknown }[] } | null)?.updates ?? [];
    return updates.flatMap((update) => {
      const ecosystem = update['package-ecosystem'];
      return typeof ecosystem === 'string' ? [ecosystem] : [];
    });
  } catch {
    return [];
  }
}
