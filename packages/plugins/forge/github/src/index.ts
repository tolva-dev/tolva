import type { Plugin } from '@tolva/plugin';
import { githubProvider } from './provider.ts';
import { githubReleases } from './releases.ts';

export const githubPlugin: Plugin = {
  name: '@tolva/plugin-forge-github',
  forges: [githubProvider()],
  releaseRegistries: [githubReleases],
};

export default githubPlugin;
