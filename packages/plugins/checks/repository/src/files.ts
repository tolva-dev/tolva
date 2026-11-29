import type { Provider, UpdateCoverage } from '@tolva/core';

export interface RepositoryFiles {
  root: string[];
  updates: UpdateConfigs;
}

/** What the registered update bots' configurations watch. */
export interface UpdateConfigs {
  /** Names of the bots that have a configuration contract, in load order. */
  bots: string[];
  /** Whether one of them can add an ecosystem to its configuration. */
  addable: boolean;
  /** The configurations present in the repository. */
  present: UpdateCoverage[];
}

export const repositoryFiles: Provider<RepositoryFiles> = {
  id: 'repository-files',
  async run({ fs, bots }) {
    const configs = bots.flatMap((bot) => (bot.config ? [bot.config] : []));
    const coverage = await Promise.all(configs.map((config) => config.covers(fs)));
    return {
      root: await fs.glob('*'),
      updates: {
        bots: configs.map((config) => config.name),
        addable: configs.some((config) => config.add),
        present: coverage.filter((covered) => covered !== undefined),
      },
    };
  },
};
