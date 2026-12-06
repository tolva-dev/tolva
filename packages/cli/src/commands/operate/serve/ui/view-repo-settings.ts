import { configSections } from './config-tree.ts';
import { notice } from './parts.ts';
import { readRepoConfig } from './repo-config-read.ts';
import type { View } from './view.ts';

/** The chosen repository's `.tolva/config.yml` as the daemon reads it, read-only. */
export const repoSettingsView: View = {
  path: '/settings/repository',
  label: 'Settings',
  async render({ ctx, repo }) {
    const lede =
      "The repository's .tolva/config.yml on its default branch, the config the daemon works under. Read-only.";
    if (!repo)
      return {
        title: 'Repository settings',
        lede,
        body: notice('Choose a repository to see its settings.'),
      };
    const read = await readRepoConfig(ctx, repo);
    return {
      title: 'Repository settings',
      lede,
      body: configSections(
        read,
        'The repository has no .tolva/config.yml on its default branch; every setting is its default.',
      ),
    };
  },
};
