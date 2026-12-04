import type { Provider } from '@tolva/core';

export interface CircleConfig {
  path: string;
  lines: string[];
}

export const configPath = '.circleci/config.yml';

/** tolva's own jobs, beside the repository's config, which init keeps as it is. */
export const workflowPath = '.circleci/tolva.yml';

export const circleciConfig: Provider<CircleConfig | undefined> = {
  id: 'circleci-config',
  async run({ fs }) {
    const text = await fs.read(configPath);
    return text === undefined ? undefined : { path: configPath, lines: text.split('\n') };
  },
};
