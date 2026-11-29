import type { UpdateBotConfig } from '@tolva/plugin';

const configPaths = [
  'renovate.json',
  'renovate.json5',
  '.renovaterc',
  '.renovaterc.json',
  '.github/renovate.json',
];

/** Any Renovate configuration file: Renovate finds every package ecosystem by itself. */
export const renovateConfig: UpdateBotConfig = {
  name: 'Renovate',
  covers: async (fs) => {
    const contents = await Promise.all(configPaths.map((path) => fs.read(path)));
    return contents.some((content) => content !== undefined) ? 'all' : undefined;
  },
};
