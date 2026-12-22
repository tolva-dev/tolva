import type { Credential, Forge, RepoRef } from '@tolva/forge';
import type { ForgeProvider } from '@tolva/plugin';
import { bitbucketForge } from './bitbucket.ts';
import { bitbucketCredential, type BitbucketCredential } from './identity.ts';
import { parseRemote } from './remote.ts';
import { bitbucketSite } from './site.ts';

/** The `bitbucket` forge: Bitbucket Cloud remotes on bitbucket.org, a token, and the REST API 2.0. */
export function bitbucketProvider(): ForgeProvider<RepoRef, Credential, Forge> {
  return {
    id: 'bitbucket',
    matches: parseRemote,
    credential: bitbucketCredential,
    personCredential: bitbucketCredential,
    open: (repo, credential) => {
      const { username } = credential as Partial<BitbucketCredential>;
      return bitbucketForge({
        repo,
        identity: credential.identity,
        token: credential.token,
        ...(username !== undefined && { username }),
      });
    },
    site: bitbucketSite,
    credentialEnvPrefixes: ['BITBUCKET_'],
  };
}
