import { ownerConfigPath } from '@tolva/runtime/config/config.ts';
import { configSections } from './config-tree.ts';
import type { PageRequest, View } from './view.ts';
import { agentsView } from './view-agents.ts';
import { repoSettingsView } from './view-repo-settings.ts';
import { storageView } from './view-storage.ts';
import { daemonView, limitsView } from './view-scheduler-settings.ts';

/** The owner config this server loaded, read-only, secrets masked. */
const ownerConfigView: View = {
  path: '/settings',
  label: 'Owner config',
  scope: 'settings',
  async render({ ctx }: PageRequest) {
    const source = ownerConfigPath(ctx);
    const issues = ctx.config.issues.filter((issue) => issue.path === source);
    const value = ctx.config.owner as Record<string, unknown> | undefined;
    return {
      title: 'Owner config',
      lede: 'The owner config as this server loaded it when it started: what tolva may do on this machine, for every repository. Read-only.',
      body: configSections(
        { source, value, issues },
        'No owner config: every setting is its default. Create it at the path above.',
      ),
    };
  },
};

/** The pages under tolva settings, and the repository's own settings page. */
export const settingsViews: View[] = [
  ownerConfigView,
  agentsView,
  limitsView,
  storageView,
  daemonView,
  repoSettingsView,
];
