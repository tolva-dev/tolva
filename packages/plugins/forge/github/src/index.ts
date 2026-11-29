import type { Plugin } from '@tolva/plugin';
import { githubProvider } from './provider.ts';

export const githubPlugin: Plugin = {
  name: '@tolva/plugin-forge-github',
  forges: [githubProvider()],
};

export default githubPlugin;
