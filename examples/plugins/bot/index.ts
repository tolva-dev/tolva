// An update bot: which pull requests it owns (they get the dependency origin and its budget), how
// to ask it to rebase one, and what its configuration file watches.
import { definePlugin, type UpdateBot, type UpdateBotConfig } from '@tolva/plugin';

const configPath = '.depfu.yml';

const config: UpdateBotConfig = {
  name: 'Depfu',
  covers: async (fs) => ((await fs.read(configPath)) === undefined ? undefined : 'all'),
};

export const depfu: UpdateBot = {
  id: 'depfu',
  owns: (pull) => pull.author === 'depfu[bot]',
  rebase: () => ({
    kind: 'comment',
    body: '@depfu rebase',
    reason: 'conflicts with its base; asked Depfu to rebase',
  }),
  config,
};

export default definePlugin({ name: 'tolva-plugin-depfu', bots: [depfu] });
