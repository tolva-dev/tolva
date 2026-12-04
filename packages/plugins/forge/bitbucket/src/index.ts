import type { Plugin } from '@tolva/plugin';
import { bitbucketProvider } from './provider.ts';

export const bitbucketPlugin: Plugin = {
  name: '@tolva/plugin-forge-bitbucket',
  forges: [bitbucketProvider()],
};

export default bitbucketPlugin;
export { bitbucketProvider } from './provider.ts';
export { bitbucketForge } from './bitbucket.ts';
