import type { Provider } from '@tolva/core';

export interface CircleConfig {
  path: string;
  lines: string[];
}

export const circleciConfig: Provider<CircleConfig | undefined> = {
  id: 'circleci-config',
  async run({ fs }) {
    const path = '.circleci/config.yml';
    const text = await fs.read(path);
    return text === undefined ? undefined : { path, lines: text.split('\n') };
  },
};
