import type { Plugin } from '@tolva/plugin';
import { gitlabProvider } from './provider.ts';

export const gitlabPlugin: Plugin = {
  name: '@tolva/plugin-forge-gitlab',
  forges: [gitlabProvider()],
};

export default gitlabPlugin;
export { gitlabProvider } from './provider.ts';
export { gitlabForge } from './gitlab.ts';
