import type { Plugin, UpdateBot } from '@tolva/plugin';
import { dependabotConfig } from './config.ts';

export const dependabot: UpdateBot = {
  id: 'dependabot',
  owns: (pull) => pull.author === 'dependabot[bot]',
  rebase: () => ({
    kind: 'comment',
    body: '@dependabot rebase',
    reason: 'conflicts with its base; asked Dependabot to rebase',
  }),
  config: dependabotConfig,
};

export const plugin: Plugin = { name: '@tolva/plugin-bots-dependabot', bots: [dependabot] };
export default plugin;
