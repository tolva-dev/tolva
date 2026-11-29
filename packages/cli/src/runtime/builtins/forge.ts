import type { ForgeProvider, Plugin } from '@tolva/core';
import { githubForge, parseRemote, type Credential, type Forge, type RepoRef } from '@tolva/forge';

const github: ForgeProvider<RepoRef, Credential, Forge> = {
  id: 'github',
  matches: parseRemote,
  open: (repo, credential) => githubForge({ repo, ...credential }),
};

export const forgePlugin: Plugin = { name: '@tolva/forge', forges: [github] };
